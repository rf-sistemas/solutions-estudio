// D4 · Demanda nº 20 · 2ª missão — rota do canal Joana para a tela do Estúdio (proposta; NÃO implantada).
// Entra como rota nova de uma função do Estúdio (o D8 decide onde). Tudo vem INJETADO:
//   usuario = login conferido pelo chamador (auth.getUser do token do navegador) → { id, nome }. O solicitante SEMPRE vem daqui,
//             nunca do corpo: corpo com `solicitante`, `leitor`, `humano`, `ia`, `motor`, `uso`… é recusado (lista fechada).
//   rpc(op, p) = public.estudio_joana com a chave de serviço (que fica no servidor).
//   armazem   = Storage PRIVADO do Estúdio, bucket estudio-joana, caminho <projeto>/<pessoa>/<sha256> (B-1, 3ª missão: por DONO; reenviar o
//               mesmo arquivo não duplica, e citar o hash de outra pessoa não alcança o arquivo dela). Só a rota grava; o navegador nunca
//               recebe chave nem URL assinada de escrita.
//   cadastro  = B-1 (v4): conferência da PASSKEY do cadastro individual da pessoa (rota/conferir-cadastro.ts → criarConferenciaCadastro(rpc),
//               chave pública FIXADA do Renato). Chamada em TODO pedido, antes de qualquer operação; sem ela injetada = 503 (falha fechada).
//   assinadorC2 = v5 (etapa 8): chave do SERVIDOR que assina os recibos do C-2 (rota/aprovacoes.ts criarAssinadorDeJwk, segredo da função).
//             Sem ela, /estudio/v1/aprovacoes não grava nada (503); o histórico continua legível.
// Esta rota não importa, não chama e não conhece o estudio-motor: o canal Joana não tem como gastar Motor pago.
// Rotas:
//   POST /estudio/v1/anexos                       {projeto, nome, tipo, dados(base64), origem?, duracao_s?, transcricao?, hash_original?}
//   POST /estudio/v1/pedidos                      {pedido_id, projeto, texto, trabalho?, anexos?, demanda_visual?, revisao_visual?}  (v5: uma conversa por demanda)
//   GET  /estudio/v1/pedidos?projeto=             meus pedidos (só projetos de que a pessoa é membro)
//   GET  /estudio/v1/pedidos/{prot}?desde=N       conversa (desde inválido = 422)
//   POST /estudio/v1/pedidos/{prot}/mensagens     {idem, texto, anexos?, repetir?}
//   POST /estudio/v1/pedidos/{prot}/correcoes     {idem, texto, anexos?, repetir?}
//   POST /estudio/v1/pedidos/{prot}/trabalho      {trabalho}   (A-14: id do trabalho no núcleo do D8, ex.: AGD-20261221-0001)
//   GET  /estudio/v1/pedidos/{prot}/anexos/{sha}  o arquivo (base64) conferido pelo SHA-256
//   POST|GET /estudio/v1/aprovacoes, GET /estudio/v1/aprovacoes/chave   v5 · C-2 (rota/aprovacoes.ts)
//   POST /estudio/v1/sessoes                      {linha} ou {evento}   v5.4 · SESSAO-MANUAL/1 do D6 → D1 (sessoes/sessoes-canal.mjs)
// v5.4 · sessoes (injetado, opcional): com ele, a mensagem da conversa que começa com "SESSÃO:" NÃO vira fala para a Joana: passa pelo leitor
// do D6 e vai ao D1 (202 = enviada ou na fila do canal; 422 = erros do leitor, para a pessoa corrigir). Sem ele, tudo como antes.

import { rotaAprovacoes, ROTA_APROVACOES, type AssinadorC2 } from "./aprovacoes.ts";

export type Usuario = { id: string; nome: string };
export type Resposta = { status: number; corpo: Record<string, unknown> };
export type Rpc = (op: string, p: Record<string, unknown>) => Promise<any>;
export type Armazem = {
  gravar: (caminho: string, bytes: Uint8Array, tipo: string) => Promise<void>;
  info: (caminho: string) => Promise<{ tamanho: number } | null>;
  ler: (caminho: string) => Promise<Uint8Array>;
};
/** v5.4 · sessões manuais (sessoes/sessoes-canal.mjs → criarSessoesCanal) */
export type SessoesCanal = {
  registrarLinha: (linha: string, o: { por: string }) => Promise<Record<string, any>>;
  registrarEvento: (evento: Record<string, unknown>, o: { por: string }) => Promise<Record<string, any>>;
};
const SESSOES = "/estudio/v1/sessoes", RE_LINHA_SESSAO = /^\s*SESS[ÃA]O\s*:/i;
/** B-1 (v4): null = todas as linhas ativas de cadastro da pessoa têm a passkey do Renato conferida; senão a recusa */
export type ConferenciaCadastro = (pessoa: string) => Promise<{ status: number; erro: string } | null>;

const BASE = "/estudio/v1/pedidos", ANEXOS = "/estudio/v1/anexos";
const RE_PROT = /^DEM-\d{8}-[0-9A-Z]{8}$/, RE_SHA = /^[0-9a-f]{64}$/;
export const LIMITE_ANEXO = 25 * 1024 * 1024;
const so = (c: any, campos: string[]) => !!c && typeof c === "object" && !Array.isArray(c) && Object.keys(c).every((k) => campos.includes(k));
const resp = (status: number, corpo: Record<string, unknown>): Resposta => ({ status, corpo });
const daBanco = (r: any): Resposta => {
  if (!r || typeof r.status !== "number") return resp(502, { erro: "resposta ilegível do banco" });
  const { status, ...resto } = r; return resp(status, resto);
};
const hexa = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (b: Uint8Array) => hexa(new Uint8Array(await crypto.subtle.digest("SHA-256", b as BufferSource)));
const deBase64 = (s: string): Uint8Array | null => {
  if (typeof s !== "string" || s.length === 0 || s.length > Math.ceil(LIMITE_ANEXO / 3) * 4 + 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(s)) return null;
  try { const t = atob(s); const b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; } catch { return null; }
};
const asc = (b: Uint8Array, i: number, s: string) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));

/** o conteúdo é mesmo do tipo declarado? (assinatura dos primeiros bytes; texto = UTF-8 válido sem NUL) */
export function confereTipo(b: Uint8Array, tipo: string): boolean {
  switch (tipo) {
    case "image/png": return b[0] === 0x89 && asc(b, 1, "PNG");
    case "image/jpeg": return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case "image/gif": return asc(b, 0, "GIF8");
    case "image/webp": return asc(b, 0, "RIFF") && asc(b, 8, "WEBP");
    case "application/pdf": return asc(b, 0, "%PDF-");
    case "audio/webm": return b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
    case "audio/ogg": return asc(b, 0, "OggS");
    case "audio/mp4": return asc(b, 4, "ftyp");
    case "audio/mpeg": return asc(b, 0, "ID3") || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0);
    case "audio/wav": return asc(b, 0, "RIFF") && asc(b, 8, "WAVE");
    case "text/plain": if (b.includes(0)) return false; try { new TextDecoder("utf-8", { fatal: true }).decode(b); return true; } catch { return false; }
    default: return false;
  }
}

export async function rotaEstudioJoana(metodo: string, url: string, corpoTxt: string | null, usuario: Usuario | null, rpc: Rpc, armazem?: Armazem,
                                       cadastro?: ConferenciaCadastro, assinadorC2?: AssinadorC2, sessoes?: SessoesCanal): Promise<Resposta> {
  if (!usuario || !/^[0-9a-f-]{36}$/.test(usuario.id)) return resp(401, { erro: "faça o login no Estúdio" });
  const u = new URL(url, "http://local"); const cam = u.pathname.replace(/\/+$/, "");
  const c2 = cam === ROTA_APROVACOES || cam.startsWith(ROTA_APROVACOES + "/");
  if (cam !== ANEXOS && cam !== SESSOES && !c2 && !cam.startsWith(BASE)) return resp(404, { erro: "rota inexistente" });
  // B-1 (v4): o cadastro da pessoa só vale com a passkey do Renato conferida pela chave fixada (linha gravada por fora = acesso suspenso)
  if (!cadastro) return resp(503, { erro: "conferência do cadastro indisponível nesta instalação; nada foi feito" });
  try { const c = await cadastro(usuario.id); if (c) return resp(c.status, { erro: c.erro }); }
  catch { return resp(503, { erro: "não foi possível conferir o cadastro; nada foi feito" }); }
  if (c2) { try { return await rotaAprovacoes(metodo, url, corpoTxt, usuario, rpc, assinadorC2); } catch { return resp(503, { erro: "registro de aprovações indisponível; tente de novo (o mesmo idem não duplica)" }); } }
  let corpo: any = null;
  if (metodo === "POST") { try { corpo = JSON.parse(corpoTxt || ""); } catch { return resp(400, { erro: "JSON inválido" }); } }
  const eu = { solicitante: usuario.id };
  // os anexos citados num pedido/mensagem têm de estar no Storage DESTE projeto E DESTA pessoa, com o tamanho declarado (a rota gravou e conferiu)
  const anexosNoArmazem = async (projeto: string, anexos: unknown): Promise<string | null> => {
    if (anexos === undefined) return null;
    if (!Array.isArray(anexos)) return "anexos deve ser uma lista";
    if (anexos.length && !armazem) return "anexos indisponíveis nesta instalação";
    for (const a of anexos as any[]) {
      if (!a || typeof a !== "object" || !RE_SHA.test(String(a.sha256))) return "anexo sem SHA-256";
      const i = await armazem!.info(`${projeto}/${usuario.id}/${a.sha256}`);
      if (!i || i.tamanho !== Number(a.tamanho)) return "anexo " + String(a.nome || a.sha256).slice(0, 60) + " não foi enviado por /estudio/v1/anexos";
    }
    return null;
  };
  const porCanal = "canal-d4:" + usuario.id;   // SESSAO-MANUAL/1: "por = identificação do canal + pessoa"
  try {
    if (cam === SESSOES) {
      if (metodo !== "POST") return resp(404, { erro: "rota inexistente" });
      if (!sessoes) return resp(503, { erro: "sessões manuais indisponíveis nesta instalação" });
      if (!so(corpo, ["linha", "evento"]) || (corpo.linha === undefined) === (corpo.evento === undefined)) return resp(422, { erro: "envie linha ou evento" });
      const r = corpo.linha !== undefined ? await sessoes.registrarLinha(String(corpo.linha), { por: porCanal })
                                          : await sessoes.registrarEvento(corpo.evento, { por: porCanal });
      const { status, ...rr } = r; return resp(Number(status) || 503, rr);
    }
    if (cam === ANEXOS) {
      if (metodo !== "POST") return resp(404, { erro: "rota inexistente" });
      if (!armazem) return resp(503, { erro: "anexos indisponíveis nesta instalação" });
      if (!so(corpo, ["projeto", "nome", "tipo", "dados", "origem", "duracao_s", "transcricao", "hash_original"])) return resp(422, { erro: "campos aceitos: projeto, nome, tipo, dados, origem, duracao_s, transcricao, hash_original" });
      if (typeof corpo.projeto !== "string" || !/^[a-z0-9-]{1,40}$/.test(corpo.projeto)) return resp(422, { erro: "projeto inválido" });
      const pode = await rpc("pode_enviar", { ...eu, projeto: corpo.projeto });   // A-5/A-6: quem não é membro nem chega a gravar
      if (!pode || pode.status !== 200) return daBanco(pode);
      const b = deBase64(corpo.dados);
      if (!b) return resp(422, { erro: "dados deve ser base64 de até 25 MB" });
      if (b.length < 1 || b.length > LIMITE_ANEXO) return resp(413, { erro: "anexo de 1 byte a 25 MB" });
      if (!confereTipo(b, String(corpo.tipo))) return resp(415, { erro: "o conteúdo não é do tipo declarado (" + String(corpo.tipo).slice(0, 40) + ")" });
      const sha = await sha256(b);
      const desc: Record<string, unknown> = { sha256: sha, nome: String(corpo.nome || "").slice(0, 200) || "anexo", tipo: corpo.tipo, tamanho: b.length,
        origem: corpo.origem || (String(corpo.tipo).startsWith("audio/") ? "audio" : "anexo") };
      for (const k of ["duracao_s", "transcricao", "hash_original"]) if (corpo[k] !== undefined) desc[k] = corpo[k];
      const v = await rpc("validar_anexos", { anexos: [desc] });   // as MESMAS regras do banco (tipo × origem, duração, hash_original)
      if (!v || v.status !== 200) return daBanco(v);
      const caminho = `${corpo.projeto}/${usuario.id}/${sha}`;   // B-1: por dono
      if (!(await armazem.info(caminho))) await armazem.gravar(caminho, b, String(corpo.tipo));
      return resp(201, { anexo: desc });
    }
    const resto = cam.slice(BASE.length).split("/").filter(Boolean);
    if (resto.length === 0 && metodo === "POST") {
      if (!so(corpo, ["pedido_id", "projeto", "texto", "trabalho", "anexos", "demanda_visual", "revisao_visual", "nova_conversa"]))
        return resp(422, { erro: "campos aceitos: pedido_id, projeto, texto, trabalho, anexos, demanda_visual, revisao_visual, nova_conversa" });
      const e = await anexosNoArmazem(String(corpo.projeto), corpo.anexos); if (e) return resp(422, { erro: e });
      return daBanco(await rpc("registrar", { pedido_id: corpo.pedido_id, projeto: corpo.projeto, texto: corpo.texto, ...eu, solicitante_nome: String(usuario.nome || "").slice(0, 120),
        ...(corpo.trabalho !== undefined ? { trabalho: corpo.trabalho } : {}), ...(corpo.anexos !== undefined ? { anexos: corpo.anexos } : {}),
        ...(corpo.demanda_visual !== undefined ? { demanda_visual: corpo.demanda_visual } : {}), ...(corpo.revisao_visual !== undefined ? { revisao_visual: corpo.revisao_visual } : {}),
        ...(corpo.nova_conversa !== undefined ? { nova_conversa: corpo.nova_conversa } : {}) }));   // C-8 (consolidação D1)
    }
    if (resto.length === 0 && metodo === "GET") {
      const projeto = u.searchParams.get("projeto");
      return daBanco(await rpc("meus_pedidos", { ...eu, ...(projeto ? { projeto } : {}) }));
    }
    const prot = resto[0];
    if (!RE_PROT.test(prot)) return resp(422, { erro: "protocolo inválido" });
    if (resto.length === 1 && metodo === "GET") {
      const d = u.searchParams.get("desde");
      if (d !== null && d !== "" && !/^[0-9]{1,15}$/.test(d)) return resp(422, { erro: "desde deve ser um número inteiro" });   // A-10
      return daBanco(await rpc("conversa", { protocolo: prot, ...eu, desde: Number(d || 0) }));
    }
    if (resto.length === 2 && metodo === "POST" && (resto[1] === "mensagens" || resto[1] === "correcoes")) {
      if (!so(corpo, ["idem", "texto", "anexos", "repetir"])) return resp(422, { erro: "campos aceitos: idem, texto, anexos, repetir" });
      if (corpo.repetir !== undefined && typeof corpo.repetir !== "boolean") return resp(422, { erro: "repetir deve ser true ou false" });
      if (sessoes && resto[1] === "mensagens" && typeof corpo.texto === "string" && RE_LINHA_SESSAO.test(corpo.texto)) {
        // v5.4 · a linha SESSÃO: na conversa (só quem lê este pedido): não é fala para a Joana, é registro de sessão para o D1
        const c = await rpc("conversa", { protocolo: prot, ...eu, desde: 999999999999999 });
        if (!c || c.status !== 200) return daBanco(c);
        const { status, ...r } = await sessoes.registrarLinha(corpo.texto, { por: porCanal });
        return resp(Number(status) || 503, { ...r, sessao: true });
      }
      if (corpo.anexos !== undefined) {
        const c = await rpc("conversa", { protocolo: prot, ...eu, desde: 999999999999999 });   // confere dono/membro e descobre o projeto
        if (!c || c.status !== 200) return daBanco(c);
        const e = await anexosNoArmazem(String(c.projeto), corpo.anexos); if (e) return resp(422, { erro: e });
      }
      return daBanco(await rpc(resto[1] === "mensagens" ? "mensagem" : "pedir_correcao", { protocolo: prot, ...eu, idem: corpo.idem, texto: corpo.texto,
        ...(corpo.anexos !== undefined ? { anexos: corpo.anexos } : {}), ...(corpo.repetir ? { repetir: true } : {}) }));
    }
    if (resto.length === 2 && metodo === "POST" && resto[1] === "trabalho") {
      if (!so(corpo, ["trabalho"])) return resp(422, { erro: "campo aceito: trabalho" });
      return daBanco(await rpc("ligar_trabalho", { protocolo: prot, ...eu, trabalho: corpo.trabalho }));
    }
    if (resto.length === 3 && metodo === "GET" && resto[1] === "anexos") {
      if (!RE_SHA.test(resto[2])) return resp(422, { erro: "sha256 inválido" });
      if (!armazem) return resp(503, { erro: "anexos indisponíveis nesta instalação" });
      const m = await rpc("anexo", { protocolo: prot, ...eu, sha256: resto[2] });
      if (!m || m.status !== 200) return daBanco(m);
      const b = await armazem.ler(m.caminho);
      if (await sha256(b) !== m.sha256) return resp(502, { erro: "o arquivo guardado não confere com o SHA-256 registrado" });
      let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
      const { status: _s, caminho: _c, ...meta } = m;
      return resp(200, { ...meta, dados: btoa(s) });
    }
    return resp(404, { erro: "rota inexistente" });
  } catch (_) {
    return resp(503, { erro: "registro indisponível; tente de novo (o mesmo pedido não duplica)" });
  }
}

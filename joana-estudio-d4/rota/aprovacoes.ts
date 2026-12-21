// D4 · Demanda nº 20 · etapa 8 (v5) — C-2: histórico de aprovações VALIDADO PELO SERVIDOR (proposta; NÃO implantada).
// Contrato sol.aprovacoes-visuais/1 do D6 (39ef4ca, aprovacao-visual/demandas/c2/CONTRATO-C2-APROVACOES.md); a implementação de referência
// em memória do D6 (c2/servidor-aprovacoes-simulado.js) é a régua: o recibo daqui é conferido pelo C2Aprovacoes.conferirRecibo do D6.
//   POST /estudio/v1/aprovacoes                      {idem, tipo, projeto, revisao, demanda, protocolo?, hash_conteudo, versao{marcada, entregue?}, nota?}
//   GET  /estudio/v1/aprovacoes?projeto=&revisao=    histórico (recibos) + conferência da cadeia (no banco E aqui, pelo canônico)
//   GET  /estudio/v1/aprovacoes/chave                chave PÚBLICA (JWK) e kid, para o aparelho conferir os recibos
// Regras (INTEGRACAO-D4-D7 §3.1): lista FECHADA de campos (campo a mais, inclusive `por`, = 422); quem decide vem do LOGIN; só acesso
// dono/coordenacao E revisor visual (banco); idem repetido com o mesmo corpo = 200 com o MESMO recibo, com outro = 409; pedido de correção
// exige nota e versão entregue; tabela só de inserção com cadeia de hashes; publicacao_autorizada sempre falso; recibo assinado com a chave
// do SERVIDOR (ECDSA P-256), que vem do cofre (segredo da função) e nunca vai ao aparelho. Sem chave injetada = 503 (nada é gravado sem recibo).
// Não importa nada de fora, não conhece o Motor e não cria credencial: o assinador é INJETADO.

import type { Resposta, Rpc, Usuario } from "./estudio-joana.ts";

export const CONTRATO_C2 = "sol.aprovacoes-visuais/1";
export const CONTRATO_BANCO_C2 = "estudio_joana.aprovacoes/1";
export const ROTA_APROVACOES = "/estudio/v1/aprovacoes";
export const CAMPOS = ["idem", "tipo", "projeto", "revisao", "demanda", "protocolo", "hash_conteudo", "versao", "nota"];
export const TIPOS = ["aprovacao", "pedido_correcao", "aceite_entrega", "revogacao"];
const RE_IDEM = /^apv-[0-9a-f]{24}$/, RE_HASH = /^sha256:[0-9a-f]{64}$/, RE_PROT = /^DEM-\d{8}-[0-9A-Z]{8}$/, RE_DV = /^DV-\d{3}$/, RE_PROJ = /^[a-z0-9-]{1,40}$/;
const ALG = { name: "ECDSA", namedCurve: "P-256" } as const, ASS = { name: "ECDSA", hash: "SHA-256" } as const;

/** a chave do servidor: só assina; a privada nunca sai (no Deno, importada do segredo C2_CHAVE_PRIVADA_JWK como não exportável) */
export type AssinadorC2 = { kid: string; chavePublica: JsonWebKey; assinar: (dados: Uint8Array) => Promise<Uint8Array> };

const resp = (status: number, corpo: Record<string, unknown>): Resposta => ({ status, corpo });
const hexa = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (t: string) => hexa(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))));
const b64 = (u: Uint8Array) => { let s = ""; for (const x of u) s += String.fromCharCode(x); return btoa(s); };

/** JSON canônico — o MESMO de DemandasCore.canonico do D6 (chaves em ordem, undefined fora, null fica) */
export function canonico(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canonico).join(",") + "]";
  const o = v as Record<string, unknown>;
  return "{" + Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => JSON.stringify(k) + ":" + canonico(o[k])).join(",") + "}";
}
/** kid = "c2-" + SHA-256(canonico({x, y})) — o mesmo critério da referência do D6 */
export const kidDe = async (jwk: JsonWebKey) => "c2-" + (await sha256(canonico({ x: jwk.x, y: jwk.y }))).slice(0, 16);

/** produção: a chave privada (JWK P-256 com `d`) vem do cofre; é importada NÃO exportável e só assina */
export async function criarAssinadorDeJwk(jwkPrivada: JsonWebKey): Promise<AssinadorC2> {
  if (!jwkPrivada || jwkPrivada.kty !== "EC" || jwkPrivada.crv !== "P-256" || !jwkPrivada.d || !jwkPrivada.x || !jwkPrivada.y) throw new Error("chave do C-2 fora do formato (JWK EC P-256 com d)");
  const priv = await crypto.subtle.importKey("jwk", jwkPrivada, ALG, false, ["sign"]);
  const chavePublica: JsonWebKey = { kty: "EC", crv: "P-256", x: jwkPrivada.x, y: jwkPrivada.y };
  await crypto.subtle.importKey("jwk", chavePublica, ALG, false, ["verify"]);
  return { kid: await kidDe(chavePublica), chavePublica,
    assinar: async (dados) => new Uint8Array(await crypto.subtle.sign(ASS, priv, dados as BufferSource)) };
}

/** confere um recibo como o aparelho confere (mesmo algoritmo do C2Aprovacoes.conferirRecibo do D6) — usado pela rota e pelos testes */
export async function conferirReciboC2(recibo: any, chavePublica: JsonWebKey): Promise<string | null> {
  try {
    if (!recibo || !recibo.evento || typeof recibo.assinatura !== "string") return "recibo incompleto";
    const { hash, ...resto } = recibo.evento;
    if (hash !== "sha256:" + await sha256(canonico(resto))) return "evento alterado depois de assinado";
    const k = await crypto.subtle.importKey("jwk", chavePublica, ALG, false, ["verify"]);
    const sig = Uint8Array.from(atob(recibo.assinatura), (c) => c.charCodeAt(0));
    return await crypto.subtle.verify(ASS, k, sig as BufferSource, new TextEncoder().encode(hash)) ? null : "assinatura não confere com a chave do servidor";
  } catch (e) { return "recibo ilegível: " + String((e as Error)?.message || e); }
}

const daBanco = (r: any): Resposta => {
  if (!r || typeof r.status !== "number") return resp(502, { erro: "resposta ilegível do banco" });
  const { status, ...resto } = r; return resp(status, resto);
};

export async function rotaAprovacoes(metodo: string, url: string, corpoTxt: string | null, usuario: Usuario, rpc: Rpc, assinador?: AssinadorC2): Promise<Resposta> {
  const u = new URL(url, "http://local"); const cam = u.pathname.replace(/\/+$/, "");
  if (cam === ROTA_APROVACOES + "/chave" && metodo === "GET") {
    if (!assinador) return resp(503, { erro: "chave do C-2 indisponível nesta instalação" });
    return resp(200, { contrato: CONTRATO_C2, kid: assinador.kid, chave: assinador.chavePublica });
  }
  if (cam !== ROTA_APROVACOES) return resp(404, { erro: "rota inexistente" });

  if (metodo === "GET") {
    const projeto = u.searchParams.get("projeto") || "", revisao = u.searchParams.get("revisao"), demanda = u.searchParams.get("demanda");
    if (!RE_PROJ.test(projeto)) return resp(422, { erro: "projeto obrigatório" });
    if (revisao !== null && (revisao.length < 1 || revisao.length > 120)) return resp(422, { erro: "revisão inválida" });
    if (demanda !== null && !RE_DV.test(demanda)) return resp(422, { erro: "demanda inválida" });
    const r = await rpc("aprovacoes_historico", { pessoa: usuario.id, projeto, ...(revisao ? { revisao } : {}), ...(demanda ? { demanda } : {}) });
    if (!r || r.status !== 200) return daBanco(r);
    if (r.contrato !== CONTRATO_BANCO_C2 || !Array.isArray(r.recibos)) return resp(502, { erro: "banco fora do contrato " + CONTRATO_BANCO_C2 });
    // a cadeia é conferida no banco E aqui (o canônico de cada evento devolvido tem de dar o hash gravado)
    // v5.1 (I-2): nenhum recibo de outro projeto, revisão ou demanda sai daqui, mesmo que o banco devolva (falha fechada: 502)
    for (const x of r.recibos) { const e = x?.evento || {};
      if (e.projeto !== projeto || (revisao && e.revisao !== revisao) || (demanda && e.demanda !== demanda)) return resp(502, { erro: "o banco devolveu decisão fora do filtro; nada foi mostrado" }); }
    let ok = r.cadeia?.ok === true;
    for (const x of r.recibos) { const { hash, ...resto } = x?.evento || {}; if (hash !== "sha256:" + await sha256(canonico(resto))) { ok = false; break; } }
    return resp(200, { contrato: CONTRATO_C2, eventos: r.recibos.map((x: any) => x.evento), recibos: r.recibos, cadeia: { ...r.cadeia, ok }, kid: assinador?.kid ?? null });
  }
  if (metodo !== "POST") return resp(404, { erro: "rota inexistente" });

  let c: any;
  try { c = JSON.parse(corpoTxt || ""); } catch { return resp(400, { erro: "JSON inválido" }); }
  if (!c || typeof c !== "object" || Array.isArray(c)) return resp(422, { erro: "corpo ilegível" });
  const fora = Object.keys(c).filter((k) => !CAMPOS.includes(k));
  if (fora.length) return resp(422, { erro: "campo fora do contrato: " + fora.join(", ").slice(0, 120) });
  const { idem, tipo, projeto, revisao, demanda, hash_conteudo } = c;
  const protocolo = c.protocolo === undefined ? null : c.protocolo, versao = c.versao === undefined ? {} : c.versao, notaBruta = c.nota === undefined ? "" : c.nota;
  if (!RE_IDEM.test(String(idem ?? ""))) return resp(422, { erro: "idem inválido" });
  if (typeof tipo !== "string" || !TIPOS.includes(tipo)) return resp(422, { erro: "tipo inválido" });
  if (typeof projeto !== "string" || !RE_PROJ.test(projeto) || typeof revisao !== "string" || revisao.length < 1 || revisao.length > 120 || typeof demanda !== "string" || !RE_DV.test(demanda))
    return resp(422, { erro: "projeto, revisão e demanda obrigatórios" });
  if (typeof hash_conteudo !== "string" || !RE_HASH.test(hash_conteudo)) return resp(422, { erro: "hash do conteúdo inválido" });
  if (protocolo !== null && (typeof protocolo !== "string" || !RE_PROT.test(protocolo))) return resp(422, { erro: "protocolo inválido" });
  if (!versao || typeof versao !== "object" || Array.isArray(versao) || Object.keys(versao).some((k) => k !== "marcada" && k !== "entregue")
      || typeof versao.marcada !== "string" || !RE_HASH.test(versao.marcada) || (versao.entregue != null && (typeof versao.entregue !== "string" || !RE_HASH.test(versao.entregue))))
    return resp(422, { erro: "versão analisada inválida" });
  if (typeof notaBruta !== "string" || notaBruta.length > 2000) return resp(422, { erro: "nota longa demais ou não é texto" });
  const nota = notaBruta.trim();
  if (tipo === "pedido_correcao" && !nota) return resp(422, { erro: "diga o que falta corrigir" });
  if ((tipo === "pedido_correcao" || tipo === "aceite_entrega") && !versao.entregue) return resp(422, { erro: "decisão sobre entrega precisa da versão entregue" });

  const p = { pessoa: usuario.id, idem, tipo, projeto, revisao, demanda, protocolo, hash_conteudo, versao_marcada: versao.marcada,
    versao_entregue: versao.entregue ?? null, nota: nota || null };
  // preparar → montar e assinar → gravar (o banco confere TUDO de novo sob a trava; se outra decisão entrou no meio, prepara de novo)
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const pr = await rpc("aprovacao_preparar", p);
    if (!pr || pr.status !== 200 || pr.ja_existia) return daBanco(pr);   // erro, ou o mesmo idem com o mesmo corpo (200 + mesmo recibo)
    if (pr.contrato !== CONTRATO_BANCO_C2) return resp(502, { erro: "banco fora do contrato " + CONTRATO_BANCO_C2 });
    if (!assinador) return resp(503, { erro: "chave do C-2 indisponível nesta instalação; nada foi gravado" });
    const ev: Record<string, unknown> = { contrato: CONTRATO_C2, seq: pr.seq, tipo, por: usuario.id, papel: pr.papel, projeto, revisao, demanda, protocolo, hash_conteudo,
      versao: { marcada: versao.marcada, entregue: versao.entregue ?? null }, nota: nota || null, em: pr.em, anterior: pr.anterior, publicacao_autorizada: false };
    const can = canonico(ev);
    ev.hash = "sha256:" + await sha256(can);
    const assinatura = b64(await assinador.assinar(new TextEncoder().encode(ev.hash as string)));
    const g = await rpc("aprovacao_gravar", { ...p, evento: ev, canonico: can, hash: ev.hash, assinatura, kid: assinador.kid });
    if (g && g.status === 409 && g.repetir === true) continue;
    return daBanco(g);
  }
  return resp(503, { erro: "muitas decisões ao mesmo tempo; tente de novo (o mesmo idem não duplica)" });
}

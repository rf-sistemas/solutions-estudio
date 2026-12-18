// pts-hml v2.14 (TSK-20261218-K4K2A3 · F2, 18/12/2026) — POST /pts/v1/painel/pedido-sol (login do Renato; pedido vira tarefa PTS 1.2 no
//   projeto sol, selada pelo servidor, id determinístico por pedido_id: replay devolve a mesma tarefa) e GET /pts/v1/painel/sol/{tarefa}
//   (estado real, evidências, entrega reconferida no GitHub, publicação SEMPRE bloqueada). Núcleo: piloto-sol.mjs; rota: pedido_sol.ts.
//   PREPARADO, NÃO IMPLANTADO. Volta: reimplantar a v2.13 (0011b75).
// pts-hml v2.13 (TSK-20261217-G1EB1T, 17/12/2026) — janela personalizada JANELA/2 (1 a 24 h, quantidade por agente, teto das 24 h assinado,
//   escopo de tarefas); o banco confere saldo/orçamento/bloqueio ao abrir e antes de cada /fire (avaliar) e o gatilho acionamento_guarda
//   segura qualquer caminho. PREPARADO, NÃO IMPLANTADO. Volta: v2.12 (56ce71c) + procedimentos/g1eb1t_volta_janela2.sql.
// pts-hml v2.5 (OD 015, 13/12/2026) — A-01: 1ª instalação da cadeia só na janela do procedimento (503 com orientação fora dela); B-01: decisão
//   simultânea refeita com a prova seguinte (409 claro se persistir); B-02: anexo só por participante; B-10: sem chave/cadeia = 503, não 500.
// pts-hml v2.4 (OD 013, 13/12/2026) — chave de âncora INDEPENDENTE da chave de serviço (segredo próprio PTS_ANCORA_CHAVE; na falta
// dele, derivada da senha do banco, que a chave de serviço não dá); prova de uso único por decisão (cadeia de hashes conferida e
// consumida no banco — sem ela, pts_api('decidir') é recusado); 'publicada' só por decisão de publicação depois da aprovação
// encerrada e com a tarefa íntegra na conferência; leitura segura de arquivo (GET /pts/v1/arquivos?ref=); painel de homologação
// do Renato (rotas /pts/v1/painel/*, com o login dele) e CORS só para a origem do Estúdio.
// pts-hml v2.3 — API do REGISTRO CENTRAL PTS 1.2 · AMBIENTE DE HOMOLOGAÇÃO (Solutions Estúdio, OD 007; v2.2 na OD 009, 12/12/2026)
// v2.3 (OD 011): E-N9 — corpo com chave fora do ASCII é recusado (o canônico só é único com chaves ASCII);
// E-N10 — decisão humana só por POST /pts/v1/decisoes/{id} com o LOGIN do Renato (Supabase Auth): o servidor sela a decisão
// com a âncora (HMAC com chave derivada da chave de serviço, que NÃO está no banco) e GET /pts/v1/tarefas/{id}/conferir
// confere as âncoras — decisão forjada direto no banco fica sem âncora válida e aparece como violação.
// v2.2 (E-N5, SELO-PTS/1.1 comum com a IAP v0.1.4): o selo é conferido sobre o TEXTO recebido, preservando o literal de cada
// número (canonico.ts = cópia byte a byte do _shared/canonico.ts da IAP d57623f). Formas aceitas: decimal exato normalizado
// (o contrato; é o que a IAP e o banco do Estúdio assinam) e JSON.stringify (agentes JS, como o agente de teste e a suíte do D3).
// v2.1: o banco é acessado pelo pool do PostgREST (rpc public.pts_api, só service_role) — sem conexão direta por instância,
// que sob rajada prendia até ~85 s e virava 504/500 (E-M2).
// v2 corrige os achados do D3 (OD 006): limite de taxa atômico antes de qualquer processamento e sem 500 sob rajada (E-M2),
// entrada inválida responde 4xx e nunca 500 (E-B1 e afins), arquivo deduplicado só dentro da tarefa, chave HMAC com
// custódia fora do banco (segredo da função), papel conferido antes da ordem (R-OBS-1, no banco) e rota de batimento.
// Isolado: grava só no schema pts_hml. Contrato compatível com o cliente da IAP (cliente_estudio.ts).
//   POST /pts/v1/tarefas · GET /pts/v1/tarefas[?estado=&projeto=] · GET /pts/v1/tarefas/{id}
//   POST /pts/v1/tarefas/{id}/eventos · POST /pts/v1/eventos · GET /pts/v1/caixa · POST /pts/v1/caixa/{id}/recebido
//   POST /pts/v1/arquivos · POST /pts/v1/agentes/batimento · GET /pts/v1/agentes
import Ajv2020 from "npm:ajv@8.17.1/dist/2020.js";
import addFormats from "npm:ajv-formats@3.0.1";
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import schema from "./pts-1.2.schema.json" with { type: "json" };
import { canonicoForma, lerPreservando } from "./canonico.ts";
import { createHash, createHmac } from "node:crypto";
import { K, contexto, acionar, ligarJanela, arquivoChaves, CHAVES_URL, chaveAgente } from "./central.ts";
import { pedidoSol, situacaoSol, aprovarSol, type Dep as DepSol } from "./pedido_sol.ts";
import { SOL } from "./piloto-sol.mjs";
import { chaveFixada, conferirAssinatura, corpoDecisao, corpoPosse, corpoRotacao, impressaoDe, ligarRegistro, CHAVE_URL, type ChaveFixada } from "./custodia.ts";

const VERSAO = "pts-hml v2.14";
// ---- âncora das decisões humanas (E-N10 → OD 013) ----
// OD 013 (D5-02.6): a chave da âncora NÃO deriva mais da chave de serviço.
//  • "pak1": segredo próprio da função, PTS_ANCORA_CHAVE (o Renato digita no painel do Supabase; nunca passa pelo banco nem por agente);
//  • "dbk1": enquanto o segredo próprio não existe, derivada da senha do banco (SUPABASE_DB_URL), que quem tem a chave de serviço não obtém.
//  • "srk1": a chave antiga (derivada da chave de serviço) só é aceita na conferência para decisões gravadas ANTES da v5 (legado).
type Chave = { id: string; k: string; origem: string };
let _chaves: { atual: Chave; todas: Record<string, Chave> } | null = null;
function chaves() {
  if (_chaves) return _chaves;
  const todas: Record<string, Chave> = {};
  const mk = (prefixo: string, base: string, rotulo: string, origem: string): Chave => {
    const k = createHmac("sha256", base).update(rotulo).digest("hex");
    return { id: prefixo + "-" + createHash("sha256").update(k).digest("hex").slice(0, 8), k, origem };
  };
  const dedicada = Deno.env.get("PTS_ANCORA_CHAVE") || "";
  if (dedicada.length >= 32) { const c = mk("pak1", dedicada, "PTS-ANCORA/2", "segredo_dedicado"); todas[c.id] = c; }
  let senha = ""; try { senha = decodeURIComponent(new URL(Deno.env.get("SUPABASE_DB_URL") || "").password || ""); } catch { senha = ""; }
  if (senha.length >= 8) { const c = mk("dbk1", senha, "PTS-ANCORA/2:senha-do-banco", "derivada_da_senha_do_banco"); todas[c.id] = c; }
  const srk = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const legado = srk.length >= 20 ? mk("srk1", srk, "PTS-ANCORA/1", "legado_chave_de_servico") : null;
  if (legado) todas[legado.id] = legado;
  const atual = Object.values(todas).find((c) => c.origem === "segredo_dedicado") || Object.values(todas).find((c) => c.origem === "derivada_da_senha_do_banco");
  if (!atual) throw Object.assign(new Error("chave de âncora não configurada"), { code: "ANCORA" });
  _chaves = { atual, todas };
  return _chaves;
}
// cadeia de provas: x0 = HMAC(k, "PTS-CADEIA/1:<época>"), x(i+1) = sha256(x(i)); o banco guarda a cabeça x(N); a j-ésima decisão revela x(N−j)
const N_CADEIA = 20000;
function elemento(k: string, epoca: number, n: number, j: number) {
  let x = createHmac("sha256", k).update("PTS-CADEIA/1:" + epoca).digest("hex");
  for (let i = 0; i < n - j; i++) x = createHash("sha256").update(x).digest("hex");
  return x;
}
const hSync = (s: string) => createHash("sha256").update(s).digest("hex");
/** devolve a próxima prova válida; instala a cadeia na 1ª vez e troca de época quando a chave muda ou a cadeia acaba */
async function proximaProva(): Promise<string> {
  const { atual, todas } = chaves();
  let st = (await api("ancora_estado", {}))?.estado;
  if (!st) {
    const r = await api("ancora_instalar", { epoca: 1, cabeca: elemento(atual.k, 1, N_CADEIA, 0), n: N_CADEIA, chave: atual.id, autorizacao: null });
    if (r?.status !== 201) throw Object.assign(new Error("a cadeia de provas ainda não foi instalada: o administrador abre a janela (procedimentos/od015_abrir_janela_ancora.sql) e o Renato repete a decisão"), { code: "ANCORA" });
    st = (await api("ancora_estado", {}))?.estado;
  } else if (st.chave !== atual.id || st.usos >= st.n - 2) {
    const velha = todas[st.chave];
    if (velha) {
      const aut = elemento(velha.k, st.epoca, st.n, st.usos + 1);
      const r = await api("ancora_instalar", { epoca: st.epoca + 1, cabeca: elemento(atual.k, st.epoca + 1, N_CADEIA, 0), n: N_CADEIA, chave: atual.id, autorizacao: aut });
      if (r?.status === 201) st = (await api("ancora_estado", {}))?.estado;
    }
  }
  const c = todas[st.chave];
  if (!c) throw Object.assign(new Error("a cadeia instalada usa uma chave que esta função não tem"), { code: "ANCORA" });
  const prova = elemento(c.k, st.epoca, st.n, st.usos + 1);
  if (hSync(prova) !== st.cabeca) throw Object.assign(new Error("cadeia de provas dessincronizada"), { code: "ANCORA" });
  return prova;
}
const corpoAncora = (x: { decisao: number; tarefa: string; resultado: string; por: string; motivo: string; em: string; prova?: string }) =>
  x.prova === undefined
    ? canonicoForma({ v: "PTS-ANCORA/1", decisao: x.decisao, tarefa: x.tarefa, resultado: x.resultado, por: x.por, motivo: x.motivo ?? "", em: x.em }, "normalizado")
    : canonicoForma({ v: "PTS-ANCORA/2", decisao: x.decisao, tarefa: x.tarefa, resultado: x.resultado, por: x.por, motivo: x.motivo ?? "", em: x.em, prova: x.prova }, "normalizado");
const corpoMensagem = (x: { tarefa: string; por: string; para: string; texto: string; em: string }) =>
  canonicoForma({ v: "PTS-MSG/1", tarefa: x.tarefa, por: x.por, para: x.para, texto: x.texto, em: x.em }, "normalizado");
async function conferirAncoras(tarefa: string) {
  const { atual, todas } = chaves();
  const est = await api("ancora_estado", {});
  const v5 = Date.parse(String(est?.v5_desde ?? "")) || Infinity;
  const evs: any[] = await api("eventos_humanos", { tarefa });
  const falhas: any[] = []; let decisoes = 0, legado = 0, mensagens = 0;
  for (const e of evs) {
    const d = e.dados || {};
    if (e.tipo === "nota" && d.canal === "painel") {               // mensagem do Renato pelo painel: assinada com a chave de âncora
      mensagens++;
      const a = d.assinatura, c = a && todas[a.chave];
      if (!c || c.origem.startsWith("legado") || typeof a.assinatura !== "string"
          || !iguais(await hmac(c.k, corpoMensagem({ tarefa, por: e.por, para: d.para, texto: d.texto, em: a.em })), a.assinatura))
        falhas.push({ seq: e.seq, motivo: "mensagem do painel sem assinatura válida" });
      continue;
    }
    const decisao = e.tipo === "estado" ? ["aprovada", "rejeitada", "publicada", "cancelada"].includes(d.estado) : d.decisao !== undefined;
    if (!decisao) continue;
    decisoes++;
    const a = d.ancora;
    const c = a && typeof a.chave === "string" ? todas[a.chave] : undefined;
    if (!a || !c || typeof a.assinatura !== "string") { falhas.push({ seq: e.seq, motivo: "sem âncora válida" }); continue; }
    if (c.origem.startsWith("legado")) {
      // srk1 é derivável da chave de serviço: só vale para o que foi gravado antes da v5
      if (!(Date.parse(e.gravado_em) < v5)) { falhas.push({ seq: e.seq, motivo: "chave srk1 (derivada da chave de serviço) não vale depois da v5" }); continue; }
      legado++;
    } else if (typeof a.prova !== "string") { falhas.push({ seq: e.seq, motivo: "âncora sem prova de uso único" }); continue; }
    const txt = corpoAncora({ decisao: Number(d.decisao), tarefa, resultado: d.resultado ?? d.estado, por: e.por, motivo: d.motivo ?? "", em: a.em, prova: c.origem.startsWith("legado") ? undefined : a.prova });
    if (!iguais(await hmac(c.k, txt), a.assinatura)) falhas.push({ seq: e.seq, motivo: "assinatura da âncora não confere" });
  }
  return { decisoes_humanas: decisoes, mensagens_painel: mensagens, legado_srk1: legado, ancoras_ok: falhas.length === 0, falhas, chave: atual.id, origem_da_chave: atual.origem };
}
async function conferir(tarefa: string) {
  const cadeia = await api("cadeia", { tarefa });
  const ancoras = await conferirAncoras(tarefa);
  const integra = !!(cadeia?.cadeia_ok && cadeia?.seq_continua && cadeia?.materializado_ok && cadeia?.transicoes_ok
    && Number(cadeia?.decisoes_sem_prova ?? 0) === 0 && !cadeia?.publicada_sem_aprovacao && ancoras.ancoras_ok);
  return { integra, cadeia, ancoras };
}
/** login do Supabase Auth → humano que decide (só o Renato); Response pronta em caso de recusa */
async function loginHumano(req: Request): Promise<{ humano: string; email: string } | { recusa: Response; erro: string; emissor?: string }> {
  const ini = await api("inicio", { token_sha256: "-", ip: (req.headers.get("x-forwarded-for") || "?").split(",")[0].trim().slice(0, 64) });
  if (ini.n < 0) return { recusa: J({ erro: "limite de chamadas por minuto" }, 429, { "Retry-After": "30" }), erro: "limite" };
  const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!jwt || jwt.length > 4000) return { recusa: J({ erro: "faça o login de operador" }, 401), erro: "sem login" };
  const ru = await fetch(Deno.env.get("SUPABASE_URL") + "/auth/v1/user", { headers: { apikey: Deno.env.get("SUPABASE_ANON_KEY")!, Authorization: "Bearer " + jwt } });
  const usuario = ru.ok ? await ru.json().catch(() => null) : null;
  const email = typeof usuario?.email === "string" ? usuario.email : "";
  if (!email) return { recusa: J({ erro: "login inválido ou vencido" }, 401), erro: "login inválido" };
  const humano = await api("humano_por_email", { email });
  if (!humano) return { recusa: J({ erro: "este login não decide (só o Renato)" }, 403), erro: "não decide", emissor: "humano:" + email.slice(0, 40) };
  return { humano, email };
}
const b64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const REF = /^pts-hml\/([A-Za-z0-9_-][A-Za-z0-9._-]{0,39})\/([A-Za-z0-9_-][A-Za-z0-9._-]{0,119})$/;   // sem segmento que comece por "." (nada de ".." )
// E-N9: o selo só é inequívoco com chaves ASCII (canonico.ts ordena por UTF-16, o banco por ponto de código)
function chaveForaDoAscii(v: unknown): boolean {
  if (v === null || typeof v !== "object") return false;
  if (Array.isArray(v)) return v.some(chaveForaDoAscii);
  return Object.entries(v as Record<string, unknown>).some(([k, x]) => /[^\x01-\x7f]/.test(k) || chaveForaDoAscii(x));
}
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const storage = sb.storage;
// chamada única ao banco: erro do banco vira exceção com o código do Postgres (mapeado em erroBanco)
async function api(op: string, p: Record<string, unknown>): Promise<any> {
  const { data, error } = await sb.rpc("pts_api", { op, p });
  if (error) { const e: any = new Error(error.message); e.code = error.code; throw e; }
  return data;
}
// OD 016 (M-01): a última chave aceita fica no registro; troca só com a assinatura da anterior (custodia.ts)
ligarRegistro(async () => { const { data, error } = await sb.rpc("pts_custodia_chave", { op: "ler", p: {} }); if (error) throw new Error(error.message); return data?.impressao ? data : null; },
  async (c) => { const { data, error } = await sb.rpc("pts_custodia_chave", { op: "aceitar", p: { impressao: c.impressao, anterior: c.anterior?.impressao ?? null,
    chave: { credencial: c.credencial, spki: c.spki, humano: c.humano, desde: c.desde ?? null } } });
    if (error || (data?.status ?? 200) >= 400) throw new Error("CUSTÓDIA: " + (error?.message || data.erro)); });
// OD 016: central de acionamento (ordens autenticadas → agentes)
async function central57(op: string, p: Record<string, unknown>): Promise<any> {
  const { data, error } = await sb.rpc("pts_central_v57", { op, p });
  if (error) { const e: any = new Error(error.message); e.code = error.code; throw e; }
  return data;
}
async function centralJanela(op: string, p: Record<string, unknown>): Promise<any> {
  const { data, error } = await sb.rpc("pts_central_janela", { op, p });
  if (error) { const e: any = new Error(error.message); e.code = error.code; throw e; }
  return data;
}
ligarJanela(centralJanela);   // TSK-20261217-G1EB1T: saldo/escopo/bloqueio conferidos antes de cada /fire
async function central(op: string, p: Record<string, unknown>): Promise<any> {
  const { data, error } = await sb.rpc("pts_central", { op, p });
  if (error) { const e: any = new Error(error.message); e.code = error.code; throw e; }
  return data;
}
const comStatus = (r: any, padrao = 200) => J(r, typeof r?.status === "number" ? r.status : padrao);
const ajv = new (Ajv2020 as any)({ allErrors: true, strict: false });
(addFormats as any)(ajv);
const validarEnvelope = ajv.compile(schema);
const J = (o: unknown, st = 200, h: Record<string, string> = {}) => new Response(JSON.stringify(o), { status: st, headers: { "Content-Type": "application/json", ...h } });
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (s: string | Uint8Array) => hex(await crypto.subtle.digest("SHA-256", typeof s === "string" ? enc.encode(s) : s));
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;
const B64 = /^[A-Za-z0-9+/]*={0,2}$/;

// ---- canônico e selo: idêntico ao da IAP (pts.ts) ----
function canonico(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canonico).join(",") + "]";
  const o = v as Record<string, unknown>;
  return "{" + Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canonico(o[k])).join(",") + "}";
}
async function hmac(chave: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(chave), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}
function iguais(a: string, b: string) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
async function conferirSelo(corpo: any, emissor: string, corpoTxt: string): Promise<string | null> {
  const i = corpo?.integridade;
  if (!i || typeof i !== "object" || i.alg !== "HMAC-SHA256" || typeof i.assinatura !== "string" || !/^[0-9a-f]{64}$/.test(i.assinatura)) return "R-PTS-07: corpo sem selo válido";
  if (i.emissor !== emissor) return "R-PTS-07: selo de outro emissor";
  const cid = typeof i.chave_id === "string" && /^[a-z0-9_-]{1,20}$/.test(i.chave_id) ? i.chave_id : (i.chave_id === undefined ? "k1" : null);
  if (!cid) return "R-PTS-07: chave desconhecida ou inativa";
  const c = await api("chave", { emissor, chave_id: cid });
  // custódia separada: a chave pode estar só nos segredos da função (origem env), fora do alcance de quem administra o banco
  const seg = c ? (c.origem === "env" ? (c.env_nome && /^PTS_HMAC_[A-Z0-9_]+$/.test(c.env_nome) ? Deno.env.get(c.env_nome) : undefined) : c.seg) : undefined;
  if (!seg) return "R-PTS-07: chave desconhecida ou inativa";
  // SELO-PTS/1.1: canônico sobre o texto recebido (número = decimal exato normalizado); transição: forma JSON.stringify
  let arvore: any; try { arvore = lerPreservando(corpoTxt); } catch { return "R-PTS-07: selo inválido"; }
  const { integridade: _x, ...resto } = arvore;
  for (const forma of ["normalizado", "js"] as const) {
    let txt: string; try { txt = canonicoForma(resto, forma); } catch { return "R-PTS-07: número inválido no corpo"; }
    if (iguais(await hmac(seg, txt), i.assinatura)) return null;
  }
  return "R-PTS-07: selo inválido";
}
// v2.14 (K4K2A3 F2): segredo HMAC do emissor — o mesmo caminho de conferirSelo (custódia env ou banco); só usado para o selo do servidor
async function segredoDoEmissor(emissor: string, cid: string): Promise<string | undefined> {
  const c = await api("chave", { emissor, chave_id: cid });
  return c ? (c.origem === "env" ? (c.env_nome && /^PTS_HMAC_[A-Z0-9_]+$/.test(c.env_nome) ? Deno.env.get(c.env_nome) : undefined) : c.seg) : undefined;
}
// v2.14: ponta do ramo de entrega no GitHub (repositório público, só leitura, sem token)
async function pontaNoGithub(ramo: string): Promise<{ commit: string } | null> {
  const rr = await fetch(`https://api.github.com/repos/${SOL.repo}/branches/${encodeURIComponent(ramo)}`, { headers: { Accept: "application/vnd.github+json", "User-Agent": "pts-hml" } });
  if (!rr.ok) return null;
  const j = await rr.json().catch(() => null);
  return typeof j?.commit?.sha === "string" && /^[0-9a-f]{40}$/.test(j.commit.sha) ? { commit: j.commit.sha } : null;
}
function regras(env: any): string[] {
  const e: string[] = [];
  if (env.complexidade?.peso !== env.complexidade?.nivel) e.push("R-PTS-11: peso deve ser igual ao nível");
  const ex = env.autoria?.agente_responsavel?.id, rv = env.autoria?.revisor?.id;
  if (rv && ex && rv === ex) e.push("R-PTS-02: revisor não pode ser o executor");
  if (env.projeto?.dados_sensiveis && !["local", "nenhum"].includes(env.execucao?.processamento)) e.push("R-PTS-04: dado sensível com processamento externo");
  if (env.projeto?.dados_sensiveis && env.execucao?.camada === "externa") e.push("R-PTS-04: dado sensível na camada externa");
  const niveis = ["ler", "registrar", "propor", "executar_rascunho", "executar_homologacao", "publicar"];
  if (env.autoria?.agente_responsavel?.tipo === "agente" && niveis.indexOf(env.permissoes?.nivel) > niveis.indexOf("executar_homologacao")) e.push("R-PTS-01: agente não recebe permissão publicar");
  (env.status?.historico || []).forEach((h: any, i: number) => { if (h.seq !== i + 1) e.push("R-PTS-05: histórico fora de sequência"); });
  if (env.status?.historico?.length && env.status.historico.at(-1).estado !== env.status.atual) e.push("R-PTS-05: status.atual diferente do último histórico");
  if (env.projeto?.ambiente === "producao") e.push("registro de homologação não aceita ambiente produção");
  return [...new Set(e)];
}
const res = (r: any) => { const { status, ...rest } = r; return J(rest, status); };

// erros do banco: entrada inválida → 422/409; banco ocupado ou sem conexão → 503 com Retry-After (nunca 500 por carga)
function erroBanco(e: any): Response | null {
  const code = String(e?.code || "");
  if (/^22|^23502|^23514/.test(code)) return J({ erro: "dado inválido" }, 422);
  if (code === "23505") return J({ erro: "conflito: já existe" }, 409);
  if (code === "42501") return J({ erro: "operação proibida (registro protegido)" }, 403);
  if (code === "P0001") return J({ erro: String(e?.message || "regra do registro").slice(0, 200) }, 422);
  if (/^53|^57P|^08|^PGRST00/.test(code) || /timeout|connect|ECONN|too many|remaining connection|fetch failed|network/i.test(String(e?.message || ""))) return J({ erro: "registro ocupado, tente de novo" }, 503, { "Retry-After": "2" });
  return null;
}

const ORIGENS = new Set(["https://rf-sistemas.github.io"]);
function corsDe(req: Request): Record<string, string> {
  const o = req.headers.get("origin") || "";
  const ok = ORIGENS.has(o) || (Deno.env.get("PTS_CORS_LOCAL") === "1" && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(o));
  return ok ? { "Access-Control-Allow-Origin": o, "Vary": "Origin", "Access-Control-Allow-Headers": "authorization, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Max-Age": "600" } : {};
}
Deno.serve(async (req) => {
  const h = corsDe(req);
  if (req.method === "OPTIONS") return new Response(null, { status: Object.keys(h).length ? 204 : 403, headers: h });
  const r = await tratar(req);
  for (const [k, v] of Object.entries(h)) r.headers.set(k, v);
  return r;
});

async function tratar(req: Request): Promise<Response> {
  const t0 = Date.now(), u = new URL(req.url);
  const rota = u.pathname.replace(/^.*?\/pts-hml/, "") || "/";
  let emissor: string | null = null, erro: string | null = null;
  const fim = async (r: Response) => {
    try { await api("log", { emissor, metodo: req.method, rota: rota.slice(0, 200), status: r.status, ms: Date.now() - t0, erro }); } catch (_) { /* log não derruba a resposta */ }
    return r;
  };
  try {
    if (rota === "/saude" || rota === "/") {
      let ancora: any = null; try { const c = chaves().atual; ancora = { chave: c.id, origem: c.origem }; } catch { ancora = { chave: null, origem: "não configurada" }; }
      return J({ ok: true, servidor: VERSAO, ambiente: "homologacao", protocolo: "PTS/1.2", ancora });
    }
    let m0: RegExpMatchArray | null;
    // ---- decisão humana — só com o login do Renato (Supabase Auth); OD 013: âncora com chave própria + prova de uso único ----
    if (req.method === "POST" && (m0 = rota.match(/^\/pts\/v1\/decisoes\/(\d{1,12})$/))) {
      const lg = await loginHumano(req);
      if ("recusa" in lg) { erro = lg.erro; emissor = lg.emissor ?? null; return await fim(lg.recusa); }
      const humano = lg.humano; emissor = "humano:" + humano;
      let c: any; try { c = JSON.parse(await req.text()); } catch { erro = "json"; return await fim(J({ erro: "JSON inválido" }, 400)); }
      const resultado = c?.resultado, motivo = typeof c?.motivo === "string" ? c.motivo.slice(0, 500) : "";
      if (!["aprovada", "rejeitada", "publicada", "cancelada", "liberar_nova_tentativa"].includes(resultado)) { erro = "resultado"; return await fim(J({ erro: "resultado inválido" }, 422)); }
      const d = await api("decisao", { id: m0[1] });
      if (!d || !d.aberta) { erro = "decisão fechada"; return await fim(J({ erro: "decisão inexistente ou já tomada" }, 409)); }
      // OD 016 (M-01): com a chave do Renato fixada no GitHub, a decisão só vale assinada pela passkey dele
      let chave: ChaveFixada | null = null;
      try { chave = await chaveFixada(); }
      catch { erro = "custódia indisponível"; return await fim(J({ erro: "não consegui conferir a chave de decisão no GitHub; tente de novo em instantes" }, 503)); }
      const emAss = typeof c?.passkey_em === "string" ? c.passkey_em : "";
      if (chave) {
        if (!c?.passkey) { erro = "sem passkey"; return await fim(J({ erro: "assine a decisão com a sua chave do aparelho (passkey)", custodia: { impressao: chave.impressao } }, 428)); }
        if (!(Math.abs(Date.parse(emAss) - Date.now()) <= 5 * 60e3)) { erro = "passkey vencida"; return await fim(J({ erro: "assinatura com hora inválida ou vencida (vale 5 minutos)" }, 422)); }
        const m = await conferirAssinatura(chave, corpoDecisao({ decisao: d.id, resultado, motivo, em: emAss }), c.passkey);
        if (m) { erro = "passkey: " + m; return await fim(J({ erro: "passkey recusada: " + m }, 403)); }
      }
      // OD 013: aprovar e publicar só com a tarefa íntegra (cadeia, transições, provas e âncoras conferidas com a chave externa)
      if (resultado === "aprovada" || resultado === "publicada") {
        const cf = await conferir(d.tarefa);
        if (!cf.integra) { erro = "tarefa não íntegra"; return await fim(J({ erro: "a tarefa não passou na conferência — " + resultado + " bloqueada", conferencia: cf }, 409)); }
      }
      const { atual } = chaves();
      // OD 015 (B-01): duas decisões ao mesmo tempo disputam a mesma prova de uso único; a que perde é refeita com a prova seguinte
      let r: any = null;
      for (let tentativa = 0; tentativa < 6; tentativa++) {
        const prova = await proximaProva();
        const emA = new Date().toISOString();
        const assinatura = await hmac(atual.k, corpoAncora({ decisao: d.id, tarefa: d.tarefa, resultado, por: humano, motivo, em: emA, prova }));
        try { r = await api("decidir", { decisao: d.id, resultado, por: humano, motivo, ancora: { chave: atual.id, em: emA, prova, assinatura } }); }
        catch (e) {   // a colisão também pode acontecer dentro do gatilho (prova consumida pela outra decisão no mesmo instante)
          if (!/prova de decisão inválida ou já usada/.test(String((e as Error)?.message || ""))) throw e;
          r = { status: 403, erro: "decisão sem prova válida (colisão)" };
        }
        if (!(r?.status === 403 && /prova válida/.test(String(r?.erro || "")))) break;
        await new Promise((ok) => setTimeout(ok, 60 + Math.random() * 140));
      }
      if (r?.status === 403 && /prova válida/.test(String(r?.erro || ""))) r = { status: 409, erro: "outra decisão foi registrada no mesmo instante; tente de novo" };
      if (r?.erro) erro = r.erro;
      if (!r?.erro) {   // M-01: guarda a assinatura (ou a falta dela) ao lado da decisão, para a conferência independente
        const { error: e2 } = await sb.rpc("pts_custodia", { op: "gravar", p: { decisao: d.id, resultado, por: humano, motivo, em: emAss || new Date().toISOString(),
          impressao: chave?.impressao ?? null, passkey: c?.passkey && typeof c.passkey === "object" ? c.passkey : null } });
        if (e2) console.error("custódia: " + e2.message);
      }
      return await fim(res(r));
    }
    // ---- OD 016 (D3 ev. 37): ciclo da central na FUNÇÃO — reacionamento automático limitado (1x), só de ordem assinada e conferida ----
    if (req.method === "POST" && rota === "/pts/v1/central/ciclo") {
      const lista: any[] = await central57("reacionar_lista", {}); const res: any[] = [];
      let ctx: any = null; try { ctx = await contexto(); } catch { /* sem custódia, nada é reacionado */ }
      for (const o of lista || []) {
        const v = ctx ? await K.conferirOrdem(o.ord, o.assinatura, ctx) : { ok: false, motivo: "custódia indisponível" };
        await central57("reacionado", { id: o.id });
        // v5.10 C1: recusa nunca fica silenciosa — sem assinatura válida a ordem vira impedimento (com nota à Joana)
        res.push({ ordem: o.ordem_id, conferida: v.ok, acionamento: v.ok ? await acionar(central, o.id, { reacionamento: true })
          : { acionado: false, motivo: (v as any).motivo, impedimento: await central("impedir_reacionamento", { id: o.id, detalhe: (v as any).motivo }) } });
      }
      const janelas = await centralJanela("ciclo", {});
      return await fim(J({ reacionadas: res, janelas }));
    }
    // ---- custódia da autoridade humana (OD 016 · M-01): cadastro da passkey do Renato ----
    if (rota.startsWith("/pts/v1/custodia/") && rota !== "/pts/v1/custodia/decisoes") {
      const lg = await loginHumano(req);
      if ("recusa" in lg) { erro = lg.erro; emissor = lg.emissor ?? null; return await fim(lg.recusa); }
      emissor = "humano:" + lg.humano;
      if (req.method === "GET" && rota === "/pts/v1/custodia/situacao") {
        let fixada: ChaveFixada | null = null, falha = "";
        try { fixada = await chaveFixada(true); } catch (e) { falha = String((e as Error).message); }
        const { data: pend } = await sb.rpc("pts_custodia", { op: "cadastro_ultimo", p: {} });
        return await fim(J({ fixada: fixada ? { impressao: fixada.impressao, credencial: fixada.credencial, humano: fixada.humano } : null, falha,
          pendente: pend?.dados ? { impressao: pend.dados.impressao, em: pend.em, humano: pend.humano } : null, chave_url: CHAVE_URL }));
      }
      if (req.method === "POST" && rota === "/pts/v1/custodia/cadastro") {
        let c: any; try { c = JSON.parse(await req.text()); } catch { erro = "json"; return await fim(J({ erro: "JSON inválido" }, 400)); }
        if (typeof c?.credencial !== "string" || c.credencial.length > 512 || typeof c?.spki !== "string" || c.spki.length > 400 || c?.alg !== -7) {
          erro = "cadastro"; return await fim(J({ erro: "cadastro inválido (precisa credencial, spki e alg -7)" }, 422)); }
        let spki: Uint8Array; try { spki = Uint8Array.from(atob(c.spki.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((c.spki.length + 3) % 4)), (x) => x.charCodeAt(0));
          await crypto.subtle.importKey("spki", spki as unknown as BufferSource, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]); }
        catch { erro = "spki"; return await fim(J({ erro: "chave pública inválida" }, 422)); }
        const impressao = await impressaoDe(c.spki);
        const dados: any = { v: 1, humano: lg.humano, credencial: c.credencial, spki: c.spki, alg: -7, rp: "rf-sistemas.github.io", origem: "https://rf-sistemas.github.io", impressao };
        // prova de posse: a passkey nova assina a si mesma (no aparelho)
        const mp = await conferirAssinatura(dados, corpoPosse({ impressao, humano: lg.humano }), c.posse);
        if (mp) { erro = "posse"; return await fim(J({ erro: "a passkey nova não provou a posse: " + mp }, 422)); }
        dados.posse = c.posse;
        // troca de chave: a chave fixada hoje assina a nova; sem isso a troca não passa
        let atual: ChaveFixada | null = null; try { atual = await chaveFixada(true); } catch (e) { erro = "custódia"; return await fim(J({ erro: String((e as Error).message) }, 503)); }
        if (atual && atual.impressao !== impressao) {
          const mr = await conferirAssinatura(atual, corpoRotacao({ anterior: atual.impressao, nova: impressao }), c.rotacao);
          if (mr) { erro = "rotacao"; return await fim(J({ erro: "trocar a chave exige a assinatura da chave atual (passkey antiga): " + mr }, 403)); }
          dados.anterior = { impressao: atual.impressao, credencial: atual.credencial, spki: atual.spki, rotacao: c.rotacao };
        }
        const { data: r, error: e3 } = await sb.rpc("pts_custodia", { op: "cadastro", p: { humano: lg.humano, dados } });
        if (e3 || r?.erro) { erro = "cadastro"; return await fim(J({ erro: e3?.message || r.erro }, 500)); }
        return await fim(J({ ok: true, impressao, aviso: "chave recebida; o D1 fixa a chave pública no GitHub e você confere a impressão na tela" }, 201));
      }
      return await fim(J({ erro: "rota desconhecida" }, 404));
    }
    // ---- painel de homologação do Renato (OD 013, item 9) ----
    if (rota.startsWith("/pts/v1/painel/")) {
      const lg = await loginHumano(req);
      if ("recusa" in lg) { erro = lg.erro; emissor = lg.emissor ?? null; return await fim(lg.recusa); }
      emissor = "humano:" + lg.humano;
      // OD 016 · central (C-01..C-03): a ordem do painel é ORD/1 ASSINADA pela passkey do Renato; retomar/cancelar = ordens assinadas
      if (req.method === "GET" && rota === "/pts/v1/painel/central") return await fim(J({ ...(await central("painel", { dias: Number(u.searchParams.get("dias") || 7) })), alertas: await central57("alertas", {}), janela: await centralJanela("situacao", {}) }));
      // OD 016 (parecer D3 FMSYECVE): janela de acionamento — só ordem "janela" assinada pela passkey do Renato abre; fechar é livre (desliga)
      if (req.method === "POST" && rota === "/pts/v1/painel/central/janela") {
        let c: any; try { c = JSON.parse(await req.text()); } catch { erro = "json"; return await fim(J({ erro: "JSON inválido" }, 400)); }
        if (c?.ordem?.emissor !== "renato.couto" || c?.ordem?.classe !== "janela") { erro = "janela"; return await fim(J({ erro: "janela só por ordem 'janela' do Renato" }, 403)); }
        let ctx: any; try { ctx = await contexto(); } catch (e) { return await fim(J({ erro: String((e as Error).message) }, 503)); }
        const v = await K.conferirOrdem(c.ordem, c.assinatura, ctx);
        if (!v.ok) { erro = "janela: " + v.motivo; return await fim(J({ erro: "janela recusada: " + v.motivo }, 403)); }
        const jl: any = K.lerJanela(c.ordem); if (!jl.ok) return await fim(J({ erro: jl.motivo }, 422));
        const semSegredo = Object.keys(jl.agentes).filter((a) => { const n = a.toUpperCase().replace(/[^A-Z0-9]/g, "_"); return !Deno.env.get("CENTRAL_FIRE_URL_" + n) || !Deno.env.get("CENTRAL_FIRE_TOKEN_" + n); });
        if (semSegredo.length) return await fim(J({ erro: "falta URL/token da rotina de: " + semSegredo.join(", ") + " (segredos da função)" }, 428));
        // G1EB1T: vai ao banco SÓ o que saiu do texto assinado (agentes, quantidade, teto24 visto, escopo, fim); o banco confere de novo
        const r = await centralJanela("abrir", { ord: c.ordem, assinatura: c.assinatura, humano: lg.humano, versao: jl.versao, agentes: jl.agentes,
          teto24: jl.teto24, escopo: jl.escopo, fim: jl.fim });
        return await fim(comStatus(r));
      }
      if (req.method === "POST" && rota === "/pts/v1/painel/central/janela/encerrar") return await fim(comStatus(await centralJanela("encerrar", { motivo: "encerrada pelo " + lg.humano })));
      if (req.method === "GET" && (m0 = rota.match(/^\/pts\/v1\/painel\/central\/agentes\/([a-z0-9-]{3,40})$/))) {
        try { const a = await chaveAgente(m0[1]); return await fim(J({ agente: a.agente, emissor: a.emissor, impressao_cifra: a.impressao_cifra })); }
        catch (e) { return await fim(J({ erro: String((e as Error).message) }, 404)); }
      }
      if (req.method === "GET" && (m0 = rota.match(/^\/pts\/v1\/painel\/central\/fases\/(ORD-\d{8}-[0-9A-Z]{8})$/))) return await fim(J(await central57("conferir_fases", { codigo: m0[1] })));
      if (req.method === "POST" && rota === "/pts/v1/painel/ordens") {
        let c: any; try { c = JSON.parse(await req.text()); } catch { erro = "json"; return await fim(J({ erro: "JSON inválido" }, 400)); }
        if (lg.humano !== "renato.couto" || c?.ordem?.emissor !== "renato.couto") { erro = "emissor"; return await fim(J({ erro: "no painel só o Renato ordena, com a passkey dele" }, 403)); }
        let ctx: any; try { ctx = await contexto(); } catch (e) { erro = "custódia"; return await fim(J({ erro: String((e as Error).message) }, 503)); }
        if (!ctx.passkey) { erro = "sem passkey"; return await fim(J({ erro: "cadastre e fixe a sua passkey antes de ordenar" }, 428)); }
        const v = await K.conferirOrdem(c.ordem, c.assinatura, ctx);
        if (!v.ok) { erro = "ordem: " + v.motivo; return await fim(J({ erro: "ordem recusada: " + v.motivo }, 403)); }
        if (K.CLASSES_CONTROLE.includes(c.ordem.classe)) {
          const ref = await central("ordem_ref", { ordem_id: c.ordem.referencia });
          const m = K.conferirControle(c.ordem, ref?.ordem_id ? ref : null); if (m) { erro = m; return await fim(J({ erro: m }, 409)); }
        }
        // credencial: só se a impressão da chave do agente (custodia/agentes/) estiver no texto ASSINADO pelo Renato
        let ag: any = null;
        if (c.ordem.classe === "credencial") {
          try { ag = await chaveAgente(c.ordem.para); } catch (e) { return await fim(J({ erro: String((e as Error).message) }, 422)); }
          if (!String(c.ordem.texto).includes("impressao:" + ag.impressao_cifra)) { erro = "credencial"; return await fim(J({ erro: "o texto assinado precisa conter impressao:" + ag.impressao_cifra + " (chave X25519 publicada do agente)" }, 409)); }
        }
        const r = await central("emitir", { ord: c.ordem, assinatura: c.assinatura, conferida: true, origem: "painel", humano: lg.humano, prioridade: c?.prioridade || "normal" });
        if (r?.status >= 400) return await fim(comStatus(r));
        if (ag) {   // gera no banco, cifra aqui para o agente e guarda SÓ a cifra; o emissor continua desligado
          const g = await central57("credencial_gerar", { emissor: ag.emissor });
          if (g?.status >= 400) return await fim(comStatus(g));
          const cifra = await K.cifrarPonte({ emissor: ag.emissor, token: g.token, chave_id: g.chave_id, segredo: g.segredo, ordem: c.ordem.ordem_id }, ag.cifra_x25519);
          await central57("credencial_registrar", { codigo: c.ordem.ordem_id, para: c.ordem.para, emissor: ag.emissor, chave_id: g.chave_id, cifra: JSON.stringify(cifra) });
          return await fim(J({ status: 201, codigo: c.ordem.ordem_id, credencial: { emissor: ag.emissor, chave_id: g.chave_id, cifrada_para: ag.impressao_cifra }, aviso: "a cifra está na atividade da ordem; o emissor continua desligado" }, 201));
        }
        const alvo = r.id ?? (r.acionar ? r.id_referida : null);
        return await fim(J({ ...r, acionamento: alvo && r.acionar ? await acionar(central, alvo) : null }, 201));
      }
      if (req.method === "POST" && /^\/pts\/v1\/painel\/ordens\/[^/]+\/(retomar|cancelar)$/.test(rota)) return await fim(J({ erro: "retomar e cancelar agora são ordens assinadas (classes reabrir e cancelar)" }, 410));
      // delegação: estado do arquivo no GitHub e autorização pela passkey do Renato (o D1 fixa no GitHub a autorização conferida)
      if (req.method === "GET" && rota === "/pts/v1/painel/central/delegacao") {
        let ctx: any = null, falha = ""; try { ctx = await contexto(); } catch (e) { falha = String((e as Error).message); }
        const vigente = ctx?.arquivo ? await K.conferirArquivoChaves(ctx.arquivo, ctx.passkey) : { ok: false, motivo: "sem arquivo de delegação no GitHub" };
        const pr = await fetch(Deno.env.get("CENTRAL_PROPOSTA_URL") || CHAVES_URL.replace("/main/", "/custodia-proposta/"), { headers: { "cache-control": "no-cache" } });
        const proposta = pr.ok ? await pr.json() : null; if (proposta) delete proposta.autorizacao;
        return await fim(J({ vigente: { autorizada: vigente.ok, motivo: vigente.ok ? null : vigente.motivo, conteudo: ctx?.arquivo ?? null }, proposta,
          corpo_proposta: proposta ? K.corpoAutorizacao(proposta) : null, passkey_fixada: !!ctx?.passkey, falha, chaves_url: CHAVES_URL }));
      }
      if (req.method === "POST" && rota === "/pts/v1/painel/central/autorizacao") {
        let c: any; try { c = JSON.parse(await req.text()); } catch { erro = "json"; return await fim(J({ erro: "JSON inválido" }, 400)); }
        const ctx = await contexto(); if (!ctx.passkey) return await fim(J({ erro: "passkey não fixada" }, 428));
        const pr = await fetch(Deno.env.get("CENTRAL_PROPOSTA_URL") || CHAVES_URL.replace("/main/", "/custodia-proposta/"), { headers: { "cache-control": "no-cache" } });
        if (!pr.ok) return await fim(J({ erro: "sem proposta de delegação para autorizar" }, 404));
        const proposta = await pr.json(); delete proposta.autorizacao;
        const v = await K.conferirArquivoChaves({ ...proposta, autorizacao: c?.autorizacao }, ctx.passkey);
        if (!v.ok) { erro = v.motivo ?? "delegação"; return await fim(J({ erro: v.motivo }, 403)); }
        const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(K.canonicoOrdem(proposta))))].map((x) => x.toString(16).padStart(2, "0")).join("");
        await central("autorizacao_registrar", { humano: lg.humano, conteudo_sha256: h, autorizacao: c.autorizacao });
        return await fim(J({ ok: true, conteudo_sha256: h, aviso: "autorização conferida; o D1 fixa o arquivo autorizado no GitHub (main)" }, 201));
      }
      if (req.method === "GET" && rota === "/pts/v1/painel/resumo") return await fim(J({ ...(await api("painel_resumo", {})), humano: lg.humano, servidor: VERSAO }));
      if (req.method === "GET" && (m0 = rota.match(/^\/pts\/v1\/painel\/tarefas\/([A-Za-z0-9._-]{1,40})$/))) {
        const t = await api("painel_tarefa", { tarefa: m0[1] });
        if (!t) return await fim(J({ erro: "tarefa não encontrada" }, 404));
        return await fim(J({ ...t, conferencia: await conferir(t.tarefa) }));
      }
      if (req.method === "GET" && rota === "/pts/v1/painel/arquivo") {
        const mr = (u.searchParams.get("ref") || "").match(REF);
        if (!mr) return await fim(J({ erro: "ref inválida" }, 422));
        const meta = await api("painel_arquivo", { caminho: mr[1] + "/" + mr[2] });
        if (!meta) return await fim(J({ erro: "arquivo não encontrado" }, 404));
        if (Number(meta.bytes) > 2_000_000) return await fim(J({ erro: "arquivo grande demais para o painel" }, 413));
        const dl = await storage.from("pts-hml").download(meta.caminho);
        if (dl.error || !dl.data) return await fim(J({ erro: "armazenamento indisponível" }, 503, { "Retry-After": "5" }));
        const bytes = new Uint8Array(await dl.data.arrayBuffer());
        const real = await sha256(bytes);
        return await fim(J({ ref: "pts-hml/" + meta.caminho, nome: meta.nome, sha256: real, confere: real === meta.sha256, bytes: bytes.length, conteudo_base64: b64(bytes) }));
      }
      // v2.14 · K4K2A3 F2: pedido SOL do painel vira tarefa PTS no projeto sol (selo do servidor, idempotente por pedido_id)
      if ((req.method === "POST" && rota === "/pts/v1/painel/pedido-sol") || (req.method === "GET" && (m0 = rota.match(/^\/pts\/v1\/painel\/sol\/([A-Za-z0-9-]{1,40})$/)))
          || (req.method === "POST" && (m0 = rota.match(/^\/pts\/v1\/painel\/sol\/([A-Za-z0-9-]{1,40})\/aprovacao$/)))) {
        const dep: DepSol = { api, segredoDoEmissor, canonicoForma, hmac, sha256, canonico, validarEnvelope: (e) => validarEnvelope(e), regras, conferirSelo,
          agora: () => new Date(), github: pontaNoGithub,
          // C4: chave do Renato fixada no GitHub (custodia.ts); sem chave fixada, nenhuma aprovação vale
          conferirPasskey: async (corpo, a) => { const ch = await chaveFixada(); return ch ? await conferirAssinatura(ch, corpo, a) : "chave do Renato não fixada"; },
          gravarAprovacao: async (tarefa, texto, para) => {   // mesma trilha das mensagens do painel (assinadas com a chave de âncora)
            const { atual } = chaves(); const emA = new Date().toISOString();
            const assinatura = await hmac(atual.k, corpoMensagem({ tarefa, por: lg.humano, para, texto, em: emA }));
            return await api("mensagem_humana", { tarefa, por: lg.humano, para, texto, assinatura: { chave: atual.id, em: emA, assinatura } });
          } };
        const rs = rota.endsWith("/aprovacao") ? await aprovarSol(dep, lg.humano, m0![1], await req.text())
          : req.method === "POST" ? await pedidoSol(dep, lg.humano, await req.text()) : await situacaoSol(dep, m0![1]);
        if (rs.erro) erro = rs.erro;
        return await fim(J(rs.corpo, rs.status));
      }
      if (req.method === "POST" && rota === "/pts/v1/painel/mensagens") {
        let c: any; try { c = JSON.parse(await req.text()); } catch { erro = "json"; return await fim(J({ erro: "JSON inválido" }, 400)); }
        if (typeof c?.tarefa !== "string" || typeof c?.para !== "string" || typeof c?.texto !== "string") { erro = "campos"; return await fim(J({ erro: "faltam tarefa, para ou texto" }, 422)); }
        const texto = c.texto.trim().slice(0, 4000);
        const { atual } = chaves(); const emA = new Date().toISOString();
        const assinatura = await hmac(atual.k, corpoMensagem({ tarefa: c.tarefa, por: lg.humano, para: c.para, texto, em: emA }));
        const r = await api("mensagem_humana", { tarefa: c.tarefa, por: lg.humano, para: c.para, texto, assinatura: { chave: atual.id, em: emA, assinatura } });
        if (r?.erro) erro = r.erro;
        return await fim(res(r));
      }
      return await fim(J({ erro: "rota desconhecida" }, 404));
    }
    const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
    // E-M2: emissor do token + contagem atômica da chamada numa ida só ao banco, ANTES de qualquer outra coisa
    const ini = await api("inicio", { token_sha256: tok && tok.length <= 200 ? await sha256(tok) : "-", ip: (req.headers.get("x-forwarded-for") || "?").split(",")[0].trim().slice(0, 64) });
    const em = ini.emissor;
    if (ini.n < 0) { emissor = em?.id ?? null; erro = "limite"; return await fim(J({ erro: `limite de ${ini.limite} chamadas por minuto` }, 429, { "Retry-After": String(60 - new Date().getSeconds()) })); }
    if (!tok) { erro = "sem token"; return await fim(J({ erro: "token de serviço ausente" }, 401)); }
    if (!em) { erro = "token inválido"; return await fim(J({ erro: "token inválido" }, 401)); }
    emissor = em.id;

    const corpoTxt = req.method === "POST" ? await req.text() : "";
    if (corpoTxt.length > 8_000_000) { erro = "corpo grande"; return await fim(J({ erro: "corpo maior que 8 MB" }, 413)); }
    let corpo: any = null;
    if (corpoTxt) { try { corpo = JSON.parse(corpoTxt); } catch { erro = "json"; return await fim(J({ erro: "JSON inválido" }, 400)); } }
    if (req.method === "POST" && (corpo === null || typeof corpo !== "object" || Array.isArray(corpo))) { erro = "corpo"; return await fim(J({ erro: "o corpo precisa ser um objeto JSON" }, 400)); }
    if (corpo && chaveForaDoAscii(corpo)) { erro = "E-N9"; return await fim(J({ erro: "SELO-PTS: chave fora do ASCII não é aceita" }, 422)); }
    const exigirSelo = async () => { const m = await conferirSelo(corpo, emissor!, corpoTxt); if (m) { erro = m; return J({ erro: m }, 401); } return null; };

    let m: RegExpMatchArray | null;
    if (req.method === "POST" && rota === "/pts/v1/tarefas") {
      const r0 = await exigirSelo(); if (r0) return await fim(r0);
      if (!validarEnvelope(corpo)) { erro = "schema"; return await fim(J({ erro: "envelope não confere com o PTS 1.2", detalhes: validarEnvelope.errors.slice(0, 10) }, 422)); }
      const rg = regras(corpo); if (rg.length) { erro = rg.join("; "); return await fim(J({ erro: "regras do PTS", detalhes: rg }, 422)); }
      const idem = (req.headers.get("idempotency-key") || corpo.tarefa?.chave_idempotencia || "").slice(0, 120) || null;
      const r = await api("criar", { emissor, idem, envelope: corpo, corpo_sha: await sha256(canonico(corpo)) });
      if (r.erro) erro = r.erro;
      return await fim(res(r));
    }
    if (req.method === "POST" && ((m = rota.match(/^\/pts\/v1\/tarefas\/([^/]{1,40})\/eventos$/)) || rota === "/pts/v1/eventos")) {
      const r0 = await exigirSelo(); if (r0) return await fim(r0);
      const tarefa = m ? decodeURIComponent(m[1]) : corpo?.tarefa;
      if (typeof tarefa !== "string" || corpo?.tarefa !== tarefa) { erro = "tarefa divergente"; return await fim(J({ erro: "o corpo precisa trazer a mesma tarefa da rota" }, 422)); }
      if (!Number.isInteger(corpo.seq_esperada) || corpo.seq_esperada < 1 || corpo.seq_esperada > 1_000_000 || typeof corpo.por !== "string" || corpo.por.length > 80
          || typeof corpo.evento !== "object" || corpo.evento === null || typeof corpo.evento.tipo !== "string") {
        erro = "campos"; return await fim(J({ erro: "faltam ou são inválidos: seq_esperada, por ou evento.tipo" }, 422)); }
      if (typeof corpo.em !== "string" || !ISO.test(corpo.em) || isNaN(Date.parse(corpo.em))) { erro = "em"; return await fim(J({ erro: "em precisa ser data ISO-8601" }, 422)); }
      const r = await api("evento", { emissor, tarefa, seq: corpo.seq_esperada, por: corpo.por, em: corpo.em, evento: corpo.evento, corpo_sha: await sha256(canonico(corpo)) });
      if (r.erro) erro = r.erro;
      return await fim(res(r));
    }
    if (req.method === "GET" && (m = rota.match(/^\/pts\/v1\/tarefas\/([^/]{1,40})\/conferir$/))) {
      // E-N10/OD 013: cadeia e provas (no banco) + âncoras das decisões humanas (aqui, com a chave que não está no banco)
      const t = await api("tarefa", { tarefa: decodeURIComponent(m[1]), projetos: em.projetos });
      if (!t) return await fim(J({ erro: "tarefa não encontrada" }, 404));
      return await fim(J({ tarefa: t.tarefa, ...(await conferir(t.tarefa)) }));
    }
    if (req.method === "GET" && (m = rota.match(/^\/pts\/v1\/tarefas\/([^/]{1,40})$/))) {
      const t = await api("tarefa", { tarefa: decodeURIComponent(m[1]), projetos: em.projetos });
      if (!t) return await fim(J({ erro: "tarefa não encontrada" }, 404));
      // OD 013 (D5-07.2): quem espelha o registro (a IAP) só deve tratar como humana a decisão com âncora conferida aqui
      let decisoes_conferidas = false; try { decisoes_conferidas = (await conferirAncoras(t.tarefa)).ancoras_ok; } catch { decisoes_conferidas = false; }
      return await fim(J({ ...t, custo_usd: Number(t.custo_usd), decisoes_conferidas }));
    }
    if (req.method === "GET" && rota === "/pts/v1/tarefas") {
      return await fim(J(await api("listar", { projetos: em.projetos, estado: (u.searchParams.get("estado") || "").slice(0, 40), projeto: (u.searchParams.get("projeto") || "").slice(0, 40) })));
    }
    if (req.method === "GET" && rota === "/pts/v1/caixa") {
      return await fim(J(await api("caixa", { agentes: em.agentes, projetos: em.projetos })));
    }
    if (req.method === "POST" && (m = rota.match(/^\/pts\/v1\/caixa\/(\d{1,12})\/recebido$/))) {
      const c = await api("recebido", { id: m[1], agentes: em.agentes });
      return await fim(c ? J(c) : J({ erro: "item inexistente, de outro agente ou já recebido" }, 404));
    }
    if (req.method === "POST" && rota === "/pts/v1/agentes/batimento") {
      const r0 = await exigirSelo(); if (r0) return await fim(r0);
      return await fim(J(await api("batimento", { emissor })));
    }
    // OD 016 · central: o agente busca as próprias ordens e registra as fases (recebida, sessão, execução, impedimento, conclusão)
    if (req.method === "GET" && rota === "/pts/v1/ordens") return await fim(J(await central("minhas", { emissor })));
    if (req.method === "POST" && rota === "/pts/v1/ordens") {   // agente → agente: ordem assinada pela chave do agente, dentro da delegação autorizada
      const r0 = await exigirSelo(); if (r0) return await fim(r0);
      if (typeof corpo?.ordem?.emissor !== "string") return await fim(J({ erro: "ordem ausente" }, 400));
      let ctx: any; try { ctx = await contexto(); } catch (e) { return await fim(J({ erro: String((e as Error).message) }, 503)); }
      const v = await K.conferirOrdem(corpo.ordem, corpo.assinatura, ctx);
      if (!v.ok) { erro = "ordem: " + v.motivo; return await fim(J({ erro: "ordem recusada: " + v.motivo }, 403)); }
      if (K.CLASSES_CONTROLE.includes(corpo.ordem.classe)) {
        const ref = await central("ordem_ref", { ordem_id: corpo.ordem.referencia });
        const m = K.conferirControle(corpo.ordem, ref?.ordem_id ? ref : null); if (m) return await fim(J({ erro: m }, 409));
      }
      const deleg = ctx.arquivo?.delegacoes?.[corpo.ordem.emissor];
      const chk = await central57("agente_emitir_checar", { ord: corpo.ordem, emissor_registro: emissor, max_dia: deleg?.max_dia ?? 6 });
      if (chk?.status >= 400) return await fim(comStatus(chk));
      const r = await central("emitir", { ord: corpo.ordem, assinatura: corpo.assinatura, conferida: true, origem: "agente", humano: corpo.ordem.emissor });
      if (r?.status >= 400) return await fim(comStatus(r));
      const alvo = r.id ?? (r.acionar ? r.id_referida : null);
      return await fim(J({ ...r, acionamento: alvo && r.acionar ? await acionar(central, alvo) : null }, 201));
    }
    if (req.method === "POST" && (m0 = rota.match(/^\/pts\/v1\/ordens\/(ORD-[0-9A-Z-]{6,30})\/fase$/))) {
      const r0 = await exigirSelo(); if (r0) return await fim(r0);
      return await fim(comStatus(await central("fase", { emissor, codigo: m0[1], fase: corpo?.fase, detalhe: typeof corpo?.detalhe === "string" ? corpo.detalhe : "", sessao: typeof corpo?.sessao === "string" ? corpo.sessao : null })));
    }
    if (req.method === "GET" && rota === "/pts/v1/custodia/decisoes") {   // OD 016 (M-01): só a auditoria independente (config ver_custodia)
      const { data, error: e4 } = await sb.rpc("pts_custodia", { op: "listar", p: { emissor, desde: u.searchParams.get("desde") || null } });
      if (e4) throw e4;
      if (data?.status === 403) { erro = data.erro; return await fim(J({ erro: data.erro }, 403)); }
      let chave: ChaveFixada | null = null; try { chave = await chaveFixada(); } catch { /* a conferência independente lê a chave direto do GitHub */ }
      return await fim(J({ ...data, chave_url: CHAVE_URL, impressao_fixada: chave?.impressao ?? null }));
    }
    if (req.method === "GET" && rota === "/pts/v1/agentes") {
      return await fim(J(await api("agentes", { emissor })));
    }
    if (req.method === "GET" && rota === "/pts/v1/arquivos") {
      // OD 013 (item 5, D5-05.1): leitura somente da entrega/evidência registrada, por participante da tarefa ou pela auditoria.
      // Formato do D2 (contratos/proposta-d1-od011.md §2). 404 não revela se o arquivo existe em tarefa de outro projeto.
      const mr = (u.searchParams.get("ref") || "").match(REF);
      if (!mr) { erro = "ref"; return await fim(J({ erro: "ref inválida (pts-hml/<tarefa>/<arquivo>)" }, 422)); }
      const meta = await api("arquivo_ler", { caminho: mr[1] + "/" + mr[2], agentes: em.agentes, projetos: em.projetos });
      if (!meta) return await fim(J({ erro: "arquivo não encontrado" }, 404));
      if (Number(meta.bytes) > Number(meta.max)) { erro = "grande"; return await fim(J({ erro: `arquivo maior que ${meta.max} bytes` }, 413)); }
      const dl = await storage.from("pts-hml").download(meta.caminho);
      if (dl.error || !dl.data) { erro = String(dl.error?.message || "download"); return await fim(J({ erro: "armazenamento indisponível, tente de novo" }, 503, { "Retry-After": "5" })); }
      const bytes = new Uint8Array(await dl.data.arrayBuffer());
      const real = await sha256(bytes);
      if (real !== meta.sha256) { erro = "sha divergente"; return await fim(J({ erro: "conteúdo do armazenamento difere do registro (sha256)" }, 409)); }
      return await fim(J({ ref: "pts-hml/" + meta.caminho, sha256: real, bytes: bytes.length, conteudo_base64: b64(bytes) }));
    }
    if (req.method === "POST" && rota === "/pts/v1/arquivos") {
      const r0 = await exigirSelo(); if (r0) return await fim(r0);
      const { tarefa, nome, conteudo_base64, sha256: declarado } = corpo;
      if (typeof tarefa !== "string" || typeof nome !== "string" || !nome || nome.length > 200 || typeof conteudo_base64 !== "string" || !conteudo_base64
          || typeof declarado !== "string" || !/^[0-9a-f]{64}$/.test(declarado)) { erro = "campos"; return await fim(J({ erro: "faltam tarefa, nome, conteudo_base64 ou sha256" }, 422)); }
      // E-B1: base64 inválido é erro do cliente (422), não do servidor
      const b64 = conteudo_base64.replace(/\s+/g, "");
      if (b64.length % 4 !== 0 || !B64.test(b64)) { erro = "base64"; return await fim(J({ erro: "conteudo_base64 inválido" }, 422)); }
      const pre = await api("arquivo_pre", { tarefa, projetos: em.projetos, agentes: em.agentes, sha256: declarado });   // OD 015 (B-02): só participante
      if (!pre) return await fim(J({ erro: "tarefa não encontrada" }, 404));
      let bytes: Uint8Array;
      try { bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); } catch { erro = "base64"; return await fim(J({ erro: "conteudo_base64 inválido" }, 422)); }
      const max = Number(pre.max);
      if (bytes.length > max) { erro = "arquivo grande"; return await fim(J({ erro: `arquivo maior que ${max} bytes` }, 413)); }
      const real = await sha256(bytes);
      if (real !== declarado) { erro = "sha divergente"; return await fim(J({ erro: "sha256 não confere com o conteúdo", sha256_real: real }, 422)); }
      // deduplicação só dentro da mesma tarefa (não revela caminho de tarefa de outro projeto)
      if (pre.caminho) return await fim(J({ ok: true, ref: "pts-hml/" + pre.caminho, sha256: real, ja_existia: true }));
      const caminho = `${tarefa}/${real.slice(0, 16)}-${nome.replace(/[^\w.\-]/g, "_").slice(0, 80)}`;
      const up = await storage.from("pts-hml").upload(caminho, bytes, { upsert: false, contentType: "application/octet-stream" });
      if (up.error && !/exists/i.test(up.error.message)) { erro = up.error.message; return await fim(J({ erro: "armazenamento indisponível, tente de novo" }, 503, { "Retry-After": "5" })); }
      await api("arquivo", { sha256: real, tarefa, nome, caminho, bytes: bytes.length, emissor });
      return await fim(J({ ok: true, ref: "pts-hml/" + caminho, sha256: real, bytes: bytes.length }, 201));
    }
    return await fim(J({ erro: "rota desconhecida" }, 404));
  } catch (e) {
    erro = String((e as any)?.code || "") + " " + String((e as Error)?.message || e).slice(0, 280);
    // OD 015 (B-10): sem chave de âncora ou sem cadeia, resposta honesta (503 com orientação), não 500
    if ((e as any)?.code === "ANCORA") return await fim(J({ erro: "decisões temporariamente indisponíveis", orientacao: String((e as Error).message) }, 503, { "Retry-After": "30" }));
    const r = erroBanco(e);
    if (r) return await fim(r);
    return await fim(J({ erro: "falha interna" }, 500));
  }
}

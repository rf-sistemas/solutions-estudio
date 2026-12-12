// pts-hml v2 — API do REGISTRO CENTRAL PTS 1.2 · AMBIENTE DE HOMOLOGAÇÃO (Solutions Estúdio, OD 007, 12/12/2026)
// v2 corrige os achados do D3 (OD 006): limite de taxa atômico antes de qualquer processamento e sem 500 sob rajada (E-M2),
// entrada inválida responde 4xx e nunca 500 (E-B1 e afins), arquivo deduplicado só dentro da tarefa, chave HMAC com
// custódia fora do banco (segredo da função), papel conferido antes da ordem (R-OBS-1, no banco) e rota de batimento.
// Isolado: grava só no schema pts_hml. Contrato compatível com o cliente da IAP (cliente_estudio.ts).
//   POST /pts/v1/tarefas · GET /pts/v1/tarefas[?estado=&projeto=] · GET /pts/v1/tarefas/{id}
//   POST /pts/v1/tarefas/{id}/eventos · POST /pts/v1/eventos · GET /pts/v1/caixa · POST /pts/v1/caixa/{id}/recebido
//   POST /pts/v1/arquivos · POST /pts/v1/agentes/batimento · GET /pts/v1/agentes
import postgres from "npm:postgres@3.4.5";
import Ajv2020 from "npm:ajv@8.17.1/dist/2020.js";
import addFormats from "npm:ajv-formats@3.0.1";
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import schema from "./pts-1.2.schema.json" with { type: "json" };

const VERSAO = "pts-hml v2";
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2, idle_timeout: 20, connect_timeout: 5 });
const storage = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } }).storage;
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
async function conferirSelo(corpo: any, emissor: string): Promise<string | null> {
  const i = corpo?.integridade;
  if (!i || typeof i !== "object" || i.alg !== "HMAC-SHA256" || typeof i.assinatura !== "string" || !/^[0-9a-f]{64}$/.test(i.assinatura)) return "R-PTS-07: corpo sem selo válido";
  if (i.emissor !== emissor) return "R-PTS-07: selo de outro emissor";
  const cid = typeof i.chave_id === "string" && /^[a-z0-9_-]{1,20}$/.test(i.chave_id) ? i.chave_id : (i.chave_id === undefined ? "k1" : null);
  if (!cid) return "R-PTS-07: chave desconhecida ou inativa";
  const [c] = await sql`select k.origem, k.env_nome, s.decrypted_secret seg from pts_hml.chaves k left join vault.decrypted_secrets s on s.name = k.vault_nome
                        where k.emissor = ${emissor} and k.chave_id = ${cid} and k.ativa`;
  // custódia separada: a chave pode estar só nos segredos da função (origem env), fora do alcance de quem administra o banco
  const seg = c ? (c.origem === "env" ? (c.env_nome && /^PTS_HMAC_[A-Z0-9_]+$/.test(c.env_nome) ? Deno.env.get(c.env_nome) : undefined) : c.seg) : undefined;
  if (!seg) return "R-PTS-07: chave desconhecida ou inativa";
  const { integridade: _x, ...resto } = corpo;
  return iguais(await hmac(seg, canonico(resto)), i.assinatura) ? null : "R-PTS-07: selo inválido";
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

// cache curto do emissor por token (reduz consultas sob rajada; revogação vale em até 15 s)
const cacheEmissor = new Map<string, { em: any; ate: number }>();
async function emissorDoToken(tok: string) {
  const h = await sha256(tok);
  const c = cacheEmissor.get(h);
  if (c && c.ate > Date.now()) return c.em;
  const [em] = await sql`select id, agentes, projetos, ativo, expira_em from pts_hml.emissores where token_sha256 = ${h} and ativo and (expira_em is null or expira_em > now())`;
  cacheEmissor.set(h, { em: em || null, ate: Date.now() + 15_000 });
  return em || null;
}
let limites = { emissor: 120, anonimo: 60, ate: 0 };
async function lerLimites() {
  if (limites.ate > Date.now()) return limites;
  const r = await sql`select chave, valor from pts_hml.config where chave in ('taxa_min_emissor','taxa_min_anonimo')`;
  const m = Object.fromEntries(r.map((x: any) => [x.chave, Number(x.valor)]));
  limites = { emissor: m.taxa_min_emissor || 120, anonimo: m.taxa_min_anonimo || 60, ate: Date.now() + 60_000 };
  return limites;
}
// erros do banco: entrada inválida → 422/409; banco ocupado ou sem conexão → 503 com Retry-After (nunca 500 por carga)
function erroBanco(e: any): Response | null {
  const code = String(e?.code || "");
  if (/^22|^23502|^23514/.test(code)) return J({ erro: "dado inválido" }, 422);
  if (code === "23505") return J({ erro: "conflito: já existe" }, 409);
  if (code === "42501") return J({ erro: "operação proibida (registro protegido)" }, 403);
  if (code === "P0001") return J({ erro: String(e?.message || "regra do registro").slice(0, 200) }, 422);
  if (/^53|^57P|^08/.test(code) || /timeout|connect|ECONN|too many|remaining connection/i.test(String(e?.message || ""))) return J({ erro: "registro ocupado, tente de novo" }, 503, { "Retry-After": "2" });
  return null;
}

Deno.serve(async (req) => {
  const t0 = Date.now(), u = new URL(req.url);
  const rota = u.pathname.replace(/^.*?\/pts-hml/, "") || "/";
  let emissor: string | null = null, erro: string | null = null;
  const fim = async (r: Response) => {
    try { await sql`insert into pts_hml.api_log (emissor, metodo, rota, status, ms, erro) values (${emissor}, ${req.method}, ${rota.slice(0, 200)}, ${r.status}, ${Date.now() - t0}, ${erro})`; } catch (_) { /* log não derruba a resposta */ }
    return r;
  };
  try {
    if (rota === "/saude" || rota === "/") return J({ ok: true, servidor: VERSAO, ambiente: "homologacao", protocolo: "PTS/1.2" });
    const lim = await lerLimites();
    const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
    const em = tok && tok.length <= 200 ? await emissorDoToken(tok) : null;
    // E-M2: a chamada é contada ANTES de qualquer outra coisa, num contador atômico
    const chaveTaxa = em ? "em:" + em.id : "anon:" + (req.headers.get("x-forwarded-for") || "?").split(",")[0].trim().slice(0, 64);
    const [{ n }] = await sql`select pts_hml.consumir_taxa(${chaveTaxa}, ${em ? lim.emissor : lim.anonimo}) n`;
    if (n < 0) { emissor = em?.id ?? null; erro = "limite"; return await fim(J({ erro: `limite de ${em ? lim.emissor : lim.anonimo} chamadas por minuto` }, 429, { "Retry-After": String(60 - new Date().getSeconds()) })); }
    if (!tok) { erro = "sem token"; return await fim(J({ erro: "token de serviço ausente" }, 401)); }
    if (!em) { erro = "token inválido"; return await fim(J({ erro: "token inválido" }, 401)); }
    emissor = em.id;

    const corpoTxt = req.method === "POST" ? await req.text() : "";
    if (corpoTxt.length > 8_000_000) { erro = "corpo grande"; return await fim(J({ erro: "corpo maior que 8 MB" }, 413)); }
    let corpo: any = null;
    if (corpoTxt) { try { corpo = JSON.parse(corpoTxt); } catch { erro = "json"; return await fim(J({ erro: "JSON inválido" }, 400)); } }
    if (req.method === "POST" && (corpo === null || typeof corpo !== "object" || Array.isArray(corpo))) { erro = "corpo"; return await fim(J({ erro: "o corpo precisa ser um objeto JSON" }, 400)); }
    const exigirSelo = async () => { const m = await conferirSelo(corpo, emissor!); if (m) { erro = m; return J({ erro: m }, 401); } return null; };

    let m: RegExpMatchArray | null;
    if (req.method === "POST" && rota === "/pts/v1/tarefas") {
      const r0 = await exigirSelo(); if (r0) return await fim(r0);
      if (!validarEnvelope(corpo)) { erro = "schema"; return await fim(J({ erro: "envelope não confere com o PTS 1.2", detalhes: validarEnvelope.errors.slice(0, 10) }, 422)); }
      const rg = regras(corpo); if (rg.length) { erro = rg.join("; "); return await fim(J({ erro: "regras do PTS", detalhes: rg }, 422)); }
      const idem = (req.headers.get("idempotency-key") || corpo.tarefa?.chave_idempotencia || "").slice(0, 120) || null;
      const [{ r }] = await sql`select pts_hml.criar_tarefa(${emissor}::text, ${idem}::text, ${sql.json(corpo)}::jsonb, ${await sha256(canonico(corpo))}::text) r`;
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
      const [{ r }] = await sql`select pts_hml.registrar_evento(${emissor}::text, ${tarefa}::text, ${corpo.seq_esperada}::int, ${corpo.por}::text, ${corpo.em}::timestamptz, ${sql.json(corpo.evento)}::jsonb, ${await sha256(canonico(corpo))}::text) r`;
      if (r.erro) erro = r.erro;
      return await fim(res(r));
    }
    if (req.method === "GET" && (m = rota.match(/^\/pts\/v1\/tarefas\/([^/]{1,40})$/))) {
      const id = decodeURIComponent(m[1]);
      const [t] = await sql`select * from pts_hml.tarefas where id = ${id} and projeto = any(${em.projetos}::text[])`;
      if (!t) return await fim(J({ erro: "tarefa não encontrada" }, 404));
      const ev = await sql`select seq, tipo, dados, por, emissor, em_cliente, gravado_em, sha256 from pts_hml.eventos where tarefa = ${id} order by seq`;
      const [{ c }] = await sql`select pts_hml.conferir_cadeia(${id}) c`;
      return await fim(J({ tarefa: t.id, estado: t.estado, seq: t.seq, proximo_seq: t.seq + 1, executor: t.executor, revisor: t.revisor,
        tentativas: t.tentativas, custo_usd: Number(t.custo_usd), bloqueio: t.bloqueio, envelope: t.envelope, eventos: ev, cadeia: c }));
    }
    if (req.method === "GET" && rota === "/pts/v1/tarefas") {
      const est = (u.searchParams.get("estado") || "").slice(0, 40), proj = (u.searchParams.get("projeto") || "").slice(0, 40);
      const L = await sql`select id, projeto, estado, seq, executor, revisor, camada, processamento, peso, tentativas, custo_usd, bloqueio, atualizado_em
        from pts_hml.tarefas where projeto = any(${em.projetos}::text[]) ${est ? sql`and estado = ${est}` : sql``} ${proj ? sql`and projeto = ${proj}` : sql``}
        order by atualizado_em desc limit 200`;
      return await fim(J({ tarefas: L }));
    }
    if (req.method === "GET" && rota === "/pts/v1/caixa") {
      const L = await sql`select c.id, c.agente, c.tarefa, c.motivo, c.dados, c.criado_em, t.estado, t.seq as seq_atual
        from pts_hml.caixa c join pts_hml.tarefas t on t.id = c.tarefa
        where c.recebido_em is null and c.agente = any(${em.agentes}::text[]) and t.projeto = any(${em.projetos}::text[]) order by c.id limit 100`;
      return await fim(J({ itens: L }));
    }
    if (req.method === "POST" && (m = rota.match(/^\/pts\/v1\/caixa\/(\d{1,12})\/recebido$/))) {
      const [c] = await sql`update pts_hml.caixa set recebido_em = now(), encerrado = 'recebido pelo agente' where id = ${Number(m[1])} and recebido_em is null and agente = any(${em.agentes}::text[]) returning id`;
      return await fim(c ? J({ ok: true, id: c.id }) : J({ erro: "item inexistente, de outro agente ou já recebido" }, 404));
    }
    if (req.method === "POST" && rota === "/pts/v1/agentes/batimento") {
      const r0 = await exigirSelo(); if (r0) return await fim(r0);
      const L = await sql`update pts_hml.agentes set ultimo_batimento = now(), situacao = 'disponivel' where emissor = ${emissor} returning id`;
      return await fim(J({ ok: true, agentes: L.map((x: any) => x.id) }));
    }
    if (req.method === "GET" && rota === "/pts/v1/agentes") {
      const L = await sql`select id, modo, ativo, situacao, ultimo_batimento from pts_hml.agentes where emissor = ${emissor} order by id`;
      return await fim(J({ agentes: L }));
    }
    if (req.method === "POST" && rota === "/pts/v1/arquivos") {
      const r0 = await exigirSelo(); if (r0) return await fim(r0);
      const { tarefa, nome, conteudo_base64, sha256: declarado } = corpo;
      if (typeof tarefa !== "string" || typeof nome !== "string" || !nome || nome.length > 200 || typeof conteudo_base64 !== "string" || !conteudo_base64
          || typeof declarado !== "string" || !/^[0-9a-f]{64}$/.test(declarado)) { erro = "campos"; return await fim(J({ erro: "faltam tarefa, nome, conteudo_base64 ou sha256" }, 422)); }
      // E-B1: base64 inválido é erro do cliente (422), não do servidor
      const b64 = conteudo_base64.replace(/\s+/g, "");
      if (b64.length % 4 !== 0 || !B64.test(b64)) { erro = "base64"; return await fim(J({ erro: "conteudo_base64 inválido" }, 422)); }
      const [t] = await sql`select id from pts_hml.tarefas where id = ${tarefa} and projeto = any(${em.projetos}::text[])`;
      if (!t) return await fim(J({ erro: "tarefa não encontrada" }, 404));
      let bytes: Uint8Array;
      try { bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); } catch { erro = "base64"; return await fim(J({ erro: "conteudo_base64 inválido" }, 422)); }
      const [{ max }] = await sql`select (pts_hml.cfg('arquivo_max_bytes'))::text::int max`;
      if (bytes.length > max) { erro = "arquivo grande"; return await fim(J({ erro: `arquivo maior que ${max} bytes` }, 413)); }
      const real = await sha256(bytes);
      if (real !== declarado) { erro = "sha divergente"; return await fim(J({ erro: "sha256 não confere com o conteúdo", sha256_real: real }, 422)); }
      // deduplicação só dentro da mesma tarefa (não revela caminho de tarefa de outro projeto)
      const [ja] = await sql`select caminho from pts_hml.arquivos where tarefa = ${tarefa} and sha256 = ${real}`;
      if (ja) return await fim(J({ ok: true, ref: "pts-hml/" + ja.caminho, sha256: real, ja_existia: true }));
      const caminho = `${tarefa}/${real.slice(0, 16)}-${nome.replace(/[^\w.\-]/g, "_").slice(0, 80)}`;
      const up = await storage.from("pts-hml").upload(caminho, bytes, { upsert: false, contentType: "application/octet-stream" });
      if (up.error && !/exists/i.test(up.error.message)) { erro = up.error.message; return await fim(J({ erro: "armazenamento indisponível, tente de novo" }, 503, { "Retry-After": "5" })); }
      await sql`insert into pts_hml.arquivos (sha256, tarefa, nome, caminho, bytes, emissor) values (${real}, ${tarefa}, ${nome}, ${caminho}, ${bytes.length}, ${emissor}) on conflict do nothing`;
      return await fim(J({ ok: true, ref: "pts-hml/" + caminho, sha256: real, bytes: bytes.length }, 201));
    }
    return await fim(J({ erro: "rota desconhecida" }, 404));
  } catch (e) {
    erro = String((e as any)?.code || "") + " " + String((e as Error)?.message || e).slice(0, 280);
    const r = erroBanco(e);
    if (r) return await fim(r);
    return await fim(J({ erro: "falha interna" }, 500));
  }
});

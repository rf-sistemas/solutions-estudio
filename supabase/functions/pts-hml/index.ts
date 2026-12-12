// pts-hml v1 — API do REGISTRO CENTRAL PTS 1.2 · AMBIENTE DE HOMOLOGAÇÃO (Solutions Estúdio, OD 005, 12/12/2026)
// Isolado: grava só no schema pts_hml (conexão direta ao Postgres; o schema não é exposto pela API REST).
// Contrato compatível com o cliente da IAP (cliente_estudio.ts): base = .../functions/v1/pts-hml
//   POST /pts/v1/tarefas                  envelope PTS 1.2 selado (Idempotency-Key)        → 201 | 409 (já existe)
//   GET  /pts/v1/tarefas[?estado=&projeto=]  lista dos projetos do emissor
//   GET  /pts/v1/tarefas/{id}             envelope + eventos + seq atual + conferência da cadeia de hash
//   POST /pts/v1/tarefas/{id}/eventos  e  POST /pts/v1/eventos   {tarefa, seq_esperada, por, em, evento, integridade}
//   GET  /pts/v1/caixa                    trabalho pendente para os agentes do emissor;  POST /pts/v1/caixa/{id}/recebido
//   POST /pts/v1/arquivos                 {tarefa, nome, conteudo_base64, sha256, integridade} → evidência guardada
// Autenticação: Bearer <token de serviço do emissor> (só o SHA-256 fica no banco) + selo HMAC-SHA256 do corpo (R-PTS-07),
// com o mesmo canônico da IAP (chaves ordenadas, sem o bloco integridade). Selo de outro emissor é recusado.
import postgres from "npm:postgres@3.4.5";
import Ajv2020 from "npm:ajv@8.17.1/dist/2020.js";
import addFormats from "npm:ajv-formats@3.0.1";
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import schema from "./pts-1.2.schema.json" with { type: "json" };

const VERSAO = "pts-hml v1";
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3, idle_timeout: 20 });
const storage = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } }).storage;
const ajv = new (Ajv2020 as any)({ allErrors: true, strict: false });
(addFormats as any)(ajv);
const validarEnvelope = ajv.compile(schema);
const LIMITE_MIN = 120;                     // chamadas por minuto por emissor
const J = (o: unknown, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { "Content-Type": "application/json" } });
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (s: string | Uint8Array) => hex(await crypto.subtle.digest("SHA-256", typeof s === "string" ? enc.encode(s) : s));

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
  if (!i || i.alg !== "HMAC-SHA256" || typeof i.assinatura !== "string") return "R-PTS-07: corpo sem selo";
  if (i.emissor !== emissor) return "R-PTS-07: selo de outro emissor";
  const [c] = await sql`select k.vault_nome, s.decrypted_secret seg from pts_hml.chaves k join vault.decrypted_secrets s on s.name = k.vault_nome
                        where k.emissor = ${emissor} and k.chave_id = ${i.chave_id || "k1"} and k.ativa`;
  if (!c) return "R-PTS-07: chave desconhecida ou inativa";
  const { integridade: _x, ...resto } = corpo;
  return iguais(await hmac(c.seg, canonico(resto)), i.assinatura) ? null : "R-PTS-07: selo inválido";
}
// regras de conteúdo que o JSON Schema não alcança (as mesmas da IAP)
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

Deno.serve(async (req) => {
  const t0 = Date.now(), u = new URL(req.url);
  const rota = u.pathname.replace(/^.*?\/pts-hml/, "") || "/";
  let emissor: string | null = null, status = 500, erro: string | null = null;
  const fim = async (r: Response) => {
    status = r.status;
    try { await sql`insert into pts_hml.api_log (emissor, metodo, rota, status, ms, erro) values (${emissor}, ${req.method}, ${rota.slice(0, 200)}, ${status}, ${Date.now() - t0}, ${erro})`; } catch (_) { /* */ }
    return r;
  };
  try {
    if (rota === "/saude" || rota === "/") return J({ ok: true, servidor: VERSAO, ambiente: "homologacao", protocolo: "PTS/1.2" });
    // ---- autenticação por token de serviço ----
    const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!tok) { erro = "sem token"; return await fim(J({ erro: "token de serviço ausente" }, 401)); }
    const [em] = await sql`select * from pts_hml.emissores where token_sha256 = ${await sha256(tok)} and ativo`;
    if (!em) { erro = "token inválido"; return await fim(J({ erro: "token inválido" }, 401)); }
    emissor = em.id;
    const [{ n }] = await sql`select count(*)::int n from pts_hml.api_log where emissor = ${emissor} and em > now() - interval '1 minute'`;
    if (n >= LIMITE_MIN) { erro = "limite"; return await fim(J({ erro: `limite de ${LIMITE_MIN} chamadas por minuto` }, 429)); }

    const corpoTxt = req.method === "POST" ? await req.text() : "";
    if (corpoTxt.length > 8_000_000) { erro = "corpo grande"; return await fim(J({ erro: "corpo maior que 8 MB" }, 413)); }
    let corpo: any = null;
    if (corpoTxt) { try { corpo = JSON.parse(corpoTxt); } catch { erro = "json"; return await fim(J({ erro: "JSON inválido" }, 400)); } }
    const exigirSelo = async () => { const m = await conferirSelo(corpo, emissor!); if (m) { erro = m; return J({ erro: m }, 401); } return null; };

    let m: RegExpMatchArray | null;
    // ---- criar tarefa ----
    if (req.method === "POST" && rota === "/pts/v1/tarefas") {
      const r0 = await exigirSelo(); if (r0) return await fim(r0);
      if (!validarEnvelope(corpo)) { erro = "schema"; return await fim(J({ erro: "envelope não confere com o PTS 1.2", detalhes: validarEnvelope.errors.slice(0, 10) }, 422)); }
      const rg = regras(corpo); if (rg.length) { erro = rg.join("; "); return await fim(J({ erro: "regras do PTS", detalhes: rg }, 422)); }
      const idem = req.headers.get("idempotency-key") || corpo.tarefa?.chave_idempotencia || null;
      const [{ r }] = await sql`select pts_hml.criar_tarefa(${emissor}::text, ${idem}::text, ${sql.json(corpo)}::jsonb, ${await sha256(canonico(corpo))}::text) r`;
      if (r.erro) erro = r.erro;
      return await fim(res(r));
    }
    // ---- registrar evento ----
    if (req.method === "POST" && ((m = rota.match(/^\/pts\/v1\/tarefas\/([^/]+)\/eventos$/)) || rota === "/pts/v1/eventos")) {
      const r0 = await exigirSelo(); if (r0) return await fim(r0);
      const tarefa = m ? decodeURIComponent(m[1]) : corpo?.tarefa;
      if (!tarefa || corpo?.tarefa !== tarefa) { erro = "tarefa divergente"; return await fim(J({ erro: "o corpo precisa trazer a mesma tarefa da rota" }, 422)); }
      if (!Number.isInteger(corpo.seq_esperada) || typeof corpo.por !== "string" || !corpo.evento?.tipo) { erro = "campos"; return await fim(J({ erro: "faltam seq_esperada, por ou evento.tipo" }, 422)); }
      const [{ r }] = await sql`select pts_hml.registrar_evento(${emissor}::text, ${tarefa}::text, ${corpo.seq_esperada}::int, ${corpo.por}::text, ${corpo.em || null}::timestamptz, ${sql.json(corpo.evento)}::jsonb, ${await sha256(canonico(corpo))}::text) r`;
      if (r.erro) erro = r.erro;
      return await fim(res(r));
    }
    // ---- ler uma tarefa ----
    if (req.method === "GET" && (m = rota.match(/^\/pts\/v1\/tarefas\/([^/]+)$/))) {
      const id = decodeURIComponent(m[1]);
      const [t] = await sql`select * from pts_hml.tarefas where id = ${id} and projeto = any(${em.projetos}::text[])`;
      if (!t) return await fim(J({ erro: "tarefa não encontrada" }, 404));
      const ev = await sql`select seq, tipo, dados, por, emissor, em_cliente, gravado_em, sha256 from pts_hml.eventos where tarefa = ${id} order by seq`;
      const [{ c }] = await sql`select pts_hml.conferir_cadeia(${id}) c`;
      return await fim(J({ tarefa: t.id, estado: t.estado, seq: t.seq, proximo_seq: t.seq + 1, executor: t.executor, revisor: t.revisor,
        tentativas: t.tentativas, custo_usd: Number(t.custo_usd), envelope: t.envelope, eventos: ev, cadeia: c }));
    }
    // ---- listar ----
    if (req.method === "GET" && rota === "/pts/v1/tarefas") {
      const est = u.searchParams.get("estado"), proj = u.searchParams.get("projeto");
      const L = await sql`select id, projeto, estado, seq, executor, revisor, camada, processamento, peso, tentativas, custo_usd, atualizado_em
        from pts_hml.tarefas where projeto = any(${em.projetos}::text[]) ${est ? sql`and estado = ${est}` : sql``} ${proj ? sql`and projeto = ${proj}` : sql``}
        order by atualizado_em desc limit 200`;
      return await fim(J({ tarefas: L }));
    }
    // ---- caixa de trabalho do agente ----
    if (req.method === "GET" && rota === "/pts/v1/caixa") {
      const L = await sql`select c.id, c.agente, c.tarefa, c.motivo, c.dados, c.criado_em, t.estado, t.seq as seq_atual
        from pts_hml.caixa c join pts_hml.tarefas t on t.id = c.tarefa
        where c.recebido_em is null and c.agente = any(${em.agentes}::text[]) and t.projeto = any(${em.projetos}::text[]) order by c.id limit 100`;
      return await fim(J({ itens: L }));
    }
    if (req.method === "POST" && (m = rota.match(/^\/pts\/v1\/caixa\/(\d+)\/recebido$/))) {
      const [c] = await sql`update pts_hml.caixa set recebido_em = now() where id = ${Number(m[1])} and recebido_em is null and agente = any(${em.agentes}::text[]) returning id`;
      return await fim(c ? J({ ok: true, id: c.id }) : J({ erro: "item inexistente, de outro agente ou já recebido" }, 404));
    }
    // ---- arquivos (relatórios, código, resultados de testes) ----
    if (req.method === "POST" && rota === "/pts/v1/arquivos") {
      const r0 = await exigirSelo(); if (r0) return await fim(r0);
      const { tarefa, nome, conteudo_base64, sha256: declarado } = corpo || {};
      if (!tarefa || !nome || !conteudo_base64 || !/^[0-9a-f]{64}$/.test(declarado || "")) { erro = "campos"; return await fim(J({ erro: "faltam tarefa, nome, conteudo_base64 ou sha256" }, 422)); }
      const [t] = await sql`select id from pts_hml.tarefas where id = ${tarefa} and projeto = any(${em.projetos}::text[])`;
      if (!t) return await fim(J({ erro: "tarefa não encontrada" }, 404));
      const bytes = Uint8Array.from(atob(conteudo_base64), (c) => c.charCodeAt(0));
      const [{ max }] = await sql`select (pts_hml.cfg('arquivo_max_bytes'))::text::int max`;
      if (bytes.length > max) { erro = "arquivo grande"; return await fim(J({ erro: `arquivo maior que ${max} bytes` }, 413)); }
      const real = await sha256(bytes);
      if (real !== declarado) { erro = "sha divergente"; return await fim(J({ erro: "sha256 não confere com o conteúdo", sha256_real: real }, 422)); }
      const [ja] = await sql`select caminho from pts_hml.arquivos where sha256 = ${real}`;
      if (ja) return await fim(J({ ok: true, ref: "pts-hml/" + ja.caminho, sha256: real, ja_existia: true }));
      const caminho = `${tarefa}/${real.slice(0, 16)}-${String(nome).replace(/[^\w.\-]/g, "_").slice(0, 80)}`;
      const up = await storage.from("pts-hml").upload(caminho, bytes, { upsert: false, contentType: "application/octet-stream" });
      if (up.error && !/exists/i.test(up.error.message)) { erro = up.error.message; return await fim(J({ erro: "falha ao guardar: " + up.error.message }, 500)); }
      await sql`insert into pts_hml.arquivos (sha256, tarefa, nome, caminho, bytes, emissor) values (${real}, ${tarefa}, ${nome}, ${caminho}, ${bytes.length}, ${emissor}) on conflict do nothing`;
      return await fim(J({ ok: true, ref: "pts-hml/" + caminho, sha256: real, bytes: bytes.length }, 201));
    }
    return await fim(J({ erro: "rota desconhecida" }, 404));
  } catch (e) {
    erro = String((e as Error).message || e).slice(0, 300);
    return await fim(J({ erro: "falha interna" }, 500));
  }
});

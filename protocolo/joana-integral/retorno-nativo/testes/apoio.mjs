// Laboratório do retorno nativo: função REAL (index.ts encaixado), Central, PTS, canal direto Ed25519 do D3 e nativa reais num PG16 descartável. Simulados: modelo, /fire, GitHub, sessões dos agentes, passagem do tempo.
import "./ganchos.mjs"; import assert from "node:assert/strict"; import { execFileSync, execFile } from "node:child_process"; import { promisify } from "node:util";
export const N = await import(process.env.BASEV + "/testes/apoio183.mjs"); export const { A, sql, js, rpcDe, D1, PEDIDO, TITULAR, SESSAO } = N, D3 = A.D3;
const [cmd, ...arg] = process.env.PSQL.split(" "), env0 = globalThis.Deno.env.get, fetch0 = globalThis.fetch;
export const seg = { SUPABASE_URL: "http://local", SUPABASE_SERVICE_ROLE_KEY: "x", JOANA_ORD_CHAVE: A.joPem, D4_AUTORIA_GITHUB_LEITURA: "leitura-ficticia", D4_AUTORIA_IDENTIDADES_D3: JSON.stringify({ confirmadas_por: "renato.couto", sessoes: ["session_D3"] }) };
let tratador; globalThis.Deno = { env: { get: (k) => (k in seg ? seg[k] : env0(k)) }, serve: (f) => { tratador = f; } };
export const gh = { msg: "Claude-Session: session_D1", status: 200, chamadas: 0 };
globalThis.fetch = async (u, o) => { const m = /api\.github\.com\/repos\/[^/]+\/[^/]+\/compare\/main\.\.\.([0-9a-f]{40})/.exec(String(u)); if (!m) return fetch0(u, o);
  gh.chamadas++; return new Response(JSON.stringify({ total_commits: 1, status: "ahead", commits: [{ sha: m[1], commit: { message: gh.msg, author: {}, committer: {} } }] }), { status: gh.status }); };
await import(process.env.FUNCAO_RN + "index.ts");
export const { criarRetorno } = await import(process.env.FUNCAO_RN + "retorno.mjs"), { criarEmissorCiclo } = await import(process.env.FUNCAO_RN + "emissor-ciclo.mjs");
export const arquivo = (b, f) => execFileSync(cmd, [...arg, "-d", b.db, "-qtA", "-v", "ON_ERROR_STOP=1", "-f", process.env.X + "/" + f], { stdio: "pipe", encoding: "utf8" });
export const falha = (b, f) => { try { arquivo(b, f); return "OK"; } catch (e) { return String(e.stderr); } };
const MOLDE = process.env.MOLDE_RN || "rn";
/** banco com a nativa e o canal do D3 como no HML (despertar ligado, só pelo canal assinado); encaminhar e retorno desligados */
export async function nova(molde = MOLDE) { const b = await N.banco({ janela: null, molde, ligado: false }); globalThis.__rpc = rpcDe(b); b.arq("d3_despertar_ligar.sql"); return b; }
const JAN = { [D1]: 6, [D3]: 2 };
export async function banco({ ligado = true, janela = JAN, escopo = null, molde = MOLDE } = {}) {
  const b = await nova(molde); if (janela) await N.abrir(b, janela, escopo); b.run("update joana_memoria.config set valor = 'true' where chave = 'encaminhar'"); if (ligado) arquivo(b, "ligar.sql"); Object.assign(gh, { msg: "Claude-Session: session_D1", status: 200, chamadas: 0 }); return b; }
/** entrega à função real o que o banco pôs na fila do pg_net para o retorno (o corpo e o cabeçalho que o banco escreveu) */
export async function drenar(b, { vezes = 1, juntas = 1, paralelo = false } = {}) { globalThis.__rpc = b.rpc || rpcDe(b); const l = js(b, "with u as (update net.fila set feito = true where not feito and body ? 'retorno' returning id, url, body, headers) select coalesce(jsonb_agg(u order by id), '[]') from u");
  if (paralelo) { const rs = await Promise.all(l.flatMap((x) => Array.from({ length: juntas }, () => tratador(new Request(x.url, { method: "POST", headers: x.headers, body: JSON.stringify(x.body) }))))); for (const r of rs) assert.equal(r.status, 202); return l.length; }   // eventos diferentes ao mesmo tempo, como o pg_net
  for (const x of l) for (let k = 0; k < vezes; k++) { const rs = await Promise.all(Array.from({ length: juntas }, () => tratador(new Request(x.url, { method: "POST", headers: x.headers, body: JSON.stringify(x.body) })))); for (const r of rs) assert.equal(r.status, 202); } return l.length; }
export const http = (b, corpo, segredo) => { globalThis.__rpc = rpcDe(b); return tratador(new Request("http://x", { method: "POST", headers: { "x-joana-segredo": segredo }, body: JSON.stringify(corpo) })); };
/** um minuto da agenda que já existe. venceu = o prazo de nova tentativa passou */
export async function agenda(b, { venceu = true } = {}) { if (venceu) b.run("update joana_memoria.retornos set proxima_em = now() - interval '1 second', reserva_ate = case when reserva_ate is not null then now() - interval '1 second' end where estado not in ('feito', 'encerrado')"); sql(b, "select public.joana_integral_recuperar()"); return drenar(b); }
export const sha = (c) => c.repeat(40), entrega = (o, c = "a", extra = "") => `feito\nENTREGA: repo=rf-sistemas/solutions-estudio ramo=entrega/${o.toLowerCase()} commit=${sha(c)}${extra}`;
export const parecer = (v, o, c = "a", itens = "1. falta o teste do intervalo invertido") => `PARECER: ${v} ordem=${o} commit=${sha(c)} parecer=rf-sistemas/solutions-tests@${sha("e")}/pareceres/${o}.md sha256=${"f".repeat(64)}\n${itens}`;
/** a janela aberta passa a listar as tarefas da nativa, como uma janela assinada pelo titular listaria (o D3 só acorda com a tarefa no escopo). RN-24 faz o mesmo sem atalho */
const escopo = (b, l) => b.run(`set session_replication_role = replica; update pts_hml.janelas set escopo = ${l ? "(select jsonb_agg(tarefa) from joana_memoria.intencoes where tarefa is not null)" : "null"} where encerrada_em is null`);
/** o pedido do titular até a ordem do D1 acionada */
export async function pedir(b, texto = PEDIDO, { listar = true } = {}) { globalThis.__rpc = rpcDe(b); escopo(b, false); const p = N.pedido(b), c = await N.conversar(b, p, texto), i = N.intencao(b, p); assert.equal(i?.estado, "acionada", "o D1 não foi acionado: " + c.resposta); if (listar) escopo(b, true); return { p, seq: c.seq, ord: i.ordem_id, tarefa: i.tarefa, id: i.id }; }
export async function d1(b, ord, det = entrega(ord), fase = "conclusao") { for (const f of ["recebida", "sessao_iniciada", "execucao"]) assert.equal((await N.fase(b, ord, f)).status, 201); const r = await N.fase(b, ord, fase, det); assert.equal(r.status, 201, JSON.stringify(r)); return r; }
export async function d3(b, ord, det) { const r = await A.rotinaD3(b, ord, { conclusao: det }); assert.deepEqual(r.st, [201, 201, 201, 201], JSON.stringify(r)); }
export const ordens = (b, tarefa) => js(b, `select coalesce(jsonb_agg(jsonb_build_object('codigo', o.ordem_id, 'para', o.para, 'tipo', o.tipo, 'estado', o.estado, 'fin', pts_hml.d4_finalidade(o.texto, o.tipo), 'texto', o.texto, 'fires', (select count(*) from pts_hml.acionamentos_central a where a.ordem = o.id and a.resultado = 'aceito')) order by o.id), '[]') from pts_hml.ordens o where o.tarefa = '${tarefa}'`);
export const fins = (b, t) => ordens(b, t).map((o) => `${o.fin}:${o.fires}`);
export const ret = (b, ord) => js(b, `select to_jsonb(r) from joana_memoria.retornos r where ordem_codigo = '${ord}' order by atividade desc limit 1`);
export const sit = (b, ord) => { const r = ret(b, ord); return r && [r.estado, r.decisao, r.codigo]; };
export const avisos = (b, p) => js(b, `select coalesce(jsonb_agg(texto order by seq), '[]') from estudio_joana.eventos where protocolo = '${p}' and fonte like 'retorno:%'`);
export const passar = A.passar;

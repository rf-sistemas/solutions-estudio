// D7 · a bancada do D6 (Central, janelas, canal do D3, Joana nativa e, se pedido, o D2) com a mesma interface do laboratório do D8, para os casos rodarem sem mudar uma linha.
// Entra no lugar de apoio-continuidade.mjs e de .lab.mjs. Não supervisiona nada. Simulados: modelo, /fire, GitHub, passkey, sessões e relógio.
import assert from "node:assert/strict"; import { execFile } from "node:child_process"; import { promisify } from "node:util";
export const L = await import(process.env.AD2 + "/apoio.mjs"); export const { Q, R, H, N, A, D1, D2, D3, sql, js, drenar } = L;
const [cmd, ...arg] = process.env.PSQL.split(" "), exec = promisify(execFile), COM_D2 = process.env.D7_D2 === "1";
export const psqlAvulso = async (db, s) => (await exec(cmd, [...arg, "-d", db, "-qtA", "-v", "ON_ERROR_STOP=1", "-c", s], { maxBuffer: 1e8 })).stdout.trim();
export const delegada = () => ({}), T = (n) => `lab-${n}`, resposta = async () => {};   // na bancada do D6 o disparo é respondido na hora
const TODOS = COM_D2 ? [D1, D2, D3] : [D1, D3];

export async function comCentral() {
  const b = await L.banco({ on: COM_D2, molde: process.env.D7_MOLDE }), l = { db: b.db, b, jaAnda: ["pts_hml.acionamentos_central|concluido_em"] };
  l.run = async (s) => sql(b, s); l.json = async (s) => js(b, s); l.cru = async (s) => sql(b, "set session_replication_role = replica; " + s); l.jj = b.jj; l.desligarBanco = async () => {};
  l.passar = async (m) => { Q.passar(b, m); await l.cru(`update joana_memoria.config set em = em - interval '${m} minutes'`); };
  let min = 0;
  /** o que roda sozinho hoje, sem supervisão: medição, janelas, ciclos da Central, agenda da nativa e entrega ao retorno */
  l.fundo = async () => { if (min++ % 5 === 0) await H.medida(b, TODOS); await H.rodada(b); await L.A.ciclo(b); await l.run("select pts_hml.d3_parada_ciclo(), pts_hml.d1_vencida_ciclo()"); await R.agenda(b); await drenar(b); };
  l.correr = async (n) => { for (let i = 0; i < n; i++) { await l.passar(1); await l.fundo(); } };
  l.fase = (cod, f, det = "laboratório") => sql(b, `select pts_hml._fase(id, para, '${f}', $t$${det}$t$, '${N.SESSAO}', case when '${f}' = 'cancelada' then 'laboratorio' else (select c.emissor from pts_hml.canais c where c.agente = o.para) end) from pts_hml.ordens o where ordem_id = '${cod}'`);
  // ordens que o retorno nativo já emite sozinho (auditoria e correção) não são da supervisão
  l.alheias = async () => l.json("select coalesce(jsonb_agg(ordem_id), '[]') from joana_memoria.retorno_ordens");
  // a ordem do D3 só nasce da entrega do D1. Com os dois agentes na cena, a entrega é feita antes e a auditoria sai junto com a ordem nova do D1
  l.preparar = async (ags) => { if (!ags.includes(D3)) return; const x = await pedido(l); await trabalhar(l, x.ord); l.pronta = x; if (ags.includes(D1)) for (let i = 0; i < 12; i++) { await l.passar(1); await H.medida(b, TODOS); await H.rodada(b); } };
  return l; }

async function pedido(l) { const x = await L.pedir(l.b, "D1"); assert.equal(x.i?.estado, "acionada", "bancada: o D1 não foi acionado: " + x.resposta); return x; }
async function trabalhar(l, ord) { for (const f of ["recebida", "sessao_iniciada", "execucao"]) { const r = await N.fase(l.b, ord, f); assert.equal(r.status, 201, JSON.stringify(r)); } const r = await N.fase(l.b, ord, "conclusao", R.entrega(ord)); assert.equal(r.status, 201, JSON.stringify(r)); }
export async function emitir(l, ag) { if (ag === D1) return (l.x1 = await pedido(l)).ord;
  await drenar(l.b); const cod = () => js(l.b, `select to_jsonb(ordem_id) from pts_hml.ordens o where tarefa = '${l.pronta.tarefa}' and para = '${D3}' and exists (select 1 from pts_hml.acionamentos_central a where a.ordem = o.id)`);
  for (let i = 0; i < 40 && !cod(); i++) await l.correr(1); const c = cod(); assert.ok(c, "bancada: o D3 não foi acionado"); return c; }
export async function comprovar(l, cod, ag) { l.fase(cod, "conclusao", ag === D1 ? R.entrega(cod) : R.parecer("APROVADO", l.pronta.ord)); }

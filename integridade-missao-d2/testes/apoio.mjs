// Real: Central, PTS, canal assinado do D3, encaminhamento, retorno nativo, janelas, _missao_etapa e a função v21 encaixada. Simulados: modelo, /fire, GitHub, passkey, sessões dos agentes, relógio e o resto da missão (substituto.sql).
import assert from "node:assert/strict"; import { execFile, execFileSync } from "node:child_process"; import { promisify } from "node:util"; import { randomBytes } from "node:crypto";
export const Q = await import(process.env.JRT + "/apoio.mjs"); export const { R, H, N, A, D1, D3, sql, js, ordens, sit, ret, parecer, entrega, d1, d3, drenar, minuto } = Q, eq = assert.deepEqual;
const [cmd, ...arg] = process.env.PSQL.split(" ");
export const arq = (b, f) => { try { return execFileSync(cmd, [...arg, "-d", b.db, "-qtA", "-v", "ON_ERROR_STOP=1", "-f", `${process.env.LD}/im/${f}.sql`], { encoding: "utf8", stdio: "pipe" }); } catch (e) { return "ERRO " + (/ERROR:\s+(.*)/.exec(String(e.stderr)) || [, String(e.stderr)])[1]; } };
export async function banco({ molde = process.env.MOLDE_IM || "im", ligado = true } = {}) { const b = await Q.banco({ molde }); if (ligado) assert.ok(!arq(b, "ligar").startsWith("ERRO")); globalThis.__rpc = R.rpcDe(b); return b; }
export const rpc = (b, fn, a) => R.rpcDe(b)(fn, a), parar = (b, p, seq, op = "parar") => rpc(b, "joana_missao_parar", { p: { op, protocolo: p, seq } });
export const ETAPA = (referencia, k = 1) => ({ titulo: `Integridade, parte ${k}`, objetivo: `Entregar a parte ${k} em laboratório, com teste de regressão.`, ...(referencia ? { referencia } : {}) });
/** a missão registrada como a função registra. Devolve {status, missao} ou {erro} */
export async function missao(b, etapas, texto = "Sua missão é entregar as partes em laboratório.", p = N.pedido(b)) { const seq = N.escrever(b, p, texto); let r; try { r = await rpc(b, "joana_missao", { op: "registrar", p: { protocolo: p, seq, objetivo: "Entregar as partes em laboratório.", etapas } }); } catch (e) { r = { erro: e.message }; }
  if (r.missao) await rpc(b, "joana_encaminhar", { op: "ler", p: { protocolo: p, seq, efeito: "nenhum" } }); return { ...r, p, seq }; }
export const mis = (b, c) => js(b, `select to_jsonb(m) || jsonb_build_object('etapas', (select jsonb_agg(to_jsonb(e) order by n) from joana_memoria.missao_etapas e where e.missao = m.id), 'passos', (select jsonb_agg(passo order by id) from joana_memoria.missao_passos s where s.missao = m.id)) from joana_memoria.missoes m where codigo = '${c}'`);
export const situ = (b, c) => { const m = mis(b, c); return [m.estado, ...m.etapas.map((e) => e.estado)]; };
export const inten = (b, id) => js(b, `select to_jsonb(i) from joana_memoria.intencoes i where id = ${id}`);
export const criar = (b) => js(b, "select joana_memoria.missao_criar_etapa()");
/** a mesma rotina em outra conexão, para rodar várias ao mesmo tempo */
export const criarJunto = (b) => promisify(execFile)(cmd, [...arg, "-d", b.db, "-qtA", "-v", "ON_ERROR_STOP=1", "-c", "select joana_memoria.missao_criar_etapa()"]);
const TAB = ["pts_hml.tarefas", "pts_hml.ordens", "pts_hml.acionamentos_central", "pts_hml.ordem_atividade", "joana_memoria.intencoes", "joana_memoria.missoes", "joana_memoria.missao_etapas", "joana_memoria.missao_adocoes", "joana_memoria.missao_vetos", "joana_memoria.intencao_leituras", "estudio_joana.reservas_encaminhamento", "estudio_joana.encaminhamentos"];
/** quantas linhas em cada tabela que importa e a soma do conteúdo delas */
export const foto = (b, tabs = TAB) => js(b, `select jsonb_object_agg(t, v) from (${tabs.map((t) => `select '${t}' t, count(*) || ':' || coalesce(md5(string_agg(to_jsonb(x)::text, '' order by to_jsonb(x)::text)), '') v from ${t} x`).join(" union all ")}) z`);
export const central = (b) => foto(b, TAB.slice(0, 4));
/** trabalho que já existe por outra via: tarefa criada pelo PTS e ordem assinada, emitida e acionada pela Central, sem a Joana Nativa. ate = última fase do D1 */
export async function existente(b, { ate = "execucao", projeto = "teste", det, janela = true } = {}) { if (janela && !H.abertas(b).some((j) => D1 in j.ag)) await H.jan(b, D1);
  const x = await R.pedir(b, N.PEDIDO, { listar: false }); await fases(b, x.ord, ate, det); if (projeto !== "teste") mudar(b, `update pts_hml.tarefas set projeto = '${projeto}' where id = '${x.tarefa}'`); return x; }
export async function fases(b, ord, ate, det = entrega(ord)) { for (const f of ["recebida", "sessao_iniciada", "execucao", "conclusao"]) { if (!ate) return; const r = await N.fase(b, ord, f, f === "conclusao" ? det : "x"); assert.equal(r.status, 201, JSON.stringify(r)); if (f === ate) return; } }
export const mudar = (b, q) => sql(b, "set session_replication_role = replica; " + q);
/** faz a tarefa parecer de OUTRA via (Joana do ChatGPT): a intenção nativa que a criou sai; tarefa, ordem assinada, fases e disparo reais ficam */
export const outraVia = (b, x) => { mudar(b, `delete from joana_memoria.retorno_passos where atividade in (select atividade from joana_memoria.retornos where intencao = ${x.id}); delete from joana_memoria.retornos where intencao = ${x.id}; delete from joana_memoria.intencao_passos where intencao = ${x.id}; delete from joana_memoria.intencoes where id = ${x.id}`); return x; };
/** auditoria do D3 emitida por outra via, com ordem assinada e parecer pelo canal real */
export async function auditar(b, x, v = "APROVADO", c = "a") { const o = js(b, `select to_jsonb(o) from pts_hml.ordens o where ordem_id = '${x.ord}'`), cod = A.K.novoIdOrdem(), ord = { ...o.ord, ordem_id: cod, para: D3, tipo: "auditar", texto: `[finalidade: auditoria-outra-via]\nAUDITAR ENTREGA: repo=rf-sistemas/solutions-estudio ramo=entrega/${x.ord.toLowerCase()} commit=${c.repeat(40)} execucao=${x.ord}`, emitida_em: new Date(Date.now() - 1e3).toISOString(), expira_em: new Date(Date.now() + 36e5).toISOString() }, ass = await A.K.assinarEd25519(ord, A.joPem);
  mudar(b, `insert into pts_hml.ordens select (jsonb_populate_record(o, jsonb_build_object('id', nextval('pts_hml.ordens_id_seq'), 'codigo', '${cod}', 'ordem_id', '${cod}', 'para', '${D3}', 'tipo', 'auditar', 'estado', 'acionada', 'texto', $t$${ord.texto}$t$, 'expira_em', '${ord.expira_em}', 'assinatura', $t$${JSON.stringify(ass)}$t$::jsonb, 'ord', $t$${JSON.stringify(ord)}$t$::jsonb))).* from pts_hml.ordens o where o.ordem_id = '${x.ord}'`);
  if (v) await d3(b, cod, parecer(v, cod, c)); return cod; }
/** a mensagem do titular atendida pela função de verdade; o modelo só fala */
export const falar = (b, p, texto, diz = "Certo, a missão foi parada.") => N.conversar(b, p, texto, N.modelo(diz));
export const nada = () => "MIS-20261227-" + randomBytes(3).toString("hex").toUpperCase();

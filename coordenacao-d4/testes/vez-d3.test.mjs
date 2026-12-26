// D4 · demanda sem autorização adequada não ocupa a vez do D3. PG16 descartável, Central, distribuidor (D1) e coordenação reais. Rodar: coordenacao-d4/testes/vez-d3.sh
// CO_NUCLEO = pasta do coordenador em teste (padrão: o daqui); CO_ANTES = a do 2ac66c9, sem a correção, para a contraprova e a reversão.
import test from "node:test"; import assert from "node:assert/strict"; import path from "node:path"; import { pathToFileURL } from "node:url";
import { novo, item, D, sha1 } from "./lab.mjs"; import { rodada } from "../../acionamento-d4/nucleo/despachante.mjs"; import { registroSimulado } from "../../acionamento-d4/laboratorio/lab.mjs";
const antiga = (await import(pathToFileURL(path.join(process.env.CO_ANTES, "coordenador.mjs")).href)).coordenar;
const eq = assert.equal, J = JSON.stringify, T = (n) => "TSK-20261226-VEZD3" + n, SO = /D1 a D3 só recebem ordem de proposta autorizada pelo Renato/, PARTES = Number(process.env.PARTES ?? 1), PARTE = Number(process.env.PARTE ?? 0); let nc = 0;
const caso = (nome, f) => nc++ % PARTES === PARTE && test(nome, async (t) => { const ab = []; t.after(async () => { for (const l of ab) await l.rot.fechar(); }); await f(async (o) => { const l = await novo(o); ab.push(l);
  await l.run("set session_replication_role = replica; " + [1, 2, 3, 4].map((n) => `insert into pts_hml.tarefas (id, projeto, ambiente, emissor, corpo_sha256, envelope, estado, seq, executor, revisor, camada, processamento, peso) values ('${T(n)}','teste','homologacao','solutions-estudio','${n}'||repeat('a',63),'{}','criada',0,'dev1-claude','desenvolvedor-3','x','x',1)`).join(";"));
  l.comum = (id, n, x = {}) => l.demanda({ id, titulo: "Comum " + id, area: "auditoria", tipo: "auditar", tarefa: T(n), finalidade: "auditoria", prioridade: 5, criada_em: "2026-01-01T00:00:00Z", ...x });
  l.abrir = async (...prps) => { const ts = []; for (const p of prps) for (const i of await l.itens(p)) ts.push(i.tarefa); eq((await l.abrirJanela(Object.fromEntries([1, 3, 4, 5, 6, 8].map((n) => [D(n), n === 1 ? 6 : 4])), [...ts, ...[1, 2, 3, 4].map(T)])).status, 201); return ts; };
  l.doD3 = async () => JSON.parse(await l.run("select coalesce(jsonb_agg(jsonb_build_object('codigo', ordem_id, 'tarefa', tarefa, 'estado', estado) order by id), '[]') from pts_hml.ordens where para = 'desenvolvedor-3'"));
  l.salvo = async () => JSON.parse((await l.ac("estado_ler")).texto).estado; l.dem = async (id) => (await l.salvo()).demandas.find((x) => x.id === id); return l; }); });
const ids = (r) => r.emitidas.map((x) => x.demanda), motivo = (r, id) => r.recusadas.filter((x) => x.demanda === id).map((x) => x.motivo).join(" / ");
/** proposta de um item do D6 já entregue, à espera da auditoria do D3 */
const entregue = async (l, titulo) => { const c = await l.pronto([item(6, titulo)]); await l.rodar(); await l.abrir(c.prp); await l.rodar(); await l.entrega(); c.aud = c.prp + "-1-AUD1"; return c; };

caso("VD-01 auditoria comum, mais antiga e mais urgente, não ocupa a vez do D3: a da proposta sai na mesma rodada, e o motivo da outra fica registrado", async (novo) => {
  const l = await novo(); await l.comum("X", 1); const c = await entregue(l); let r = await l.rodar(); assert.deepEqual(ids(r), [c.aud], J(r.recusadas)); assert.deepEqual(r.acionadas.map((x) => x.para), [D(3)]); assert.match(motivo(r, "X"), SO);
  for (let i = 0; i < 4; i++) { r = await l.rodar(); eq(ids(r).length, 0); eq(r.recusadas.filter((x) => x.demanda === "X").length, 1, "um registro só"); } const x = await l.dem("X"); eq(x.situacao, "pendente", "não é cancelada"); assert.match(x.espera, SO, "gravado no estado"); eq((await l.doD3()).length, 1, "o D3 só recebe a autorizada");
  await l.parecer(); r = await l.rodar(); eq((await l.dem(c.prp + "-1")).situacao, "aprovada_pelo_auditor"); });

caso("VD-02 as duas auditorias nascem na mesma rodada, a comum com prioridade maior: a da proposta sai já nela", async (novo) => {
  const l = await novo(), c = await l.pronto([item(6)]); await l.rodar(); await l.demanda({ id: "Y", titulo: "Comum do D4", area: "sql", tipo: "executar", tarefa: T(1), finalidade: "execucao", prioridade: 5 }); await l.abrir(c.prp); await l.rodar();
  eq(l.rot.recebidos.length, 2); for (const x of [...l.rot.recebidos]) await l.entrega(x); const r = await l.rodar(); assert.deepEqual(ids(r), [c.prp + "-1-AUD1"], J(r)); assert.match(motivo(r, "Y-AUD1"), SO); eq(r.plano.andamento.filter((x) => x.situacao === "aberta").length, 2, "as duas foram abertas"); eq(r.plano.andamento.some((x) => x.situacao === "ignorada"), false);
  const s = await l.salvo(); assert.deepEqual(s.demandas.filter((x) => x.tipo === "auditar").map((x) => [x.id, x.situacao]).sort(), [[c.prp + "-1-AUD1", "pendente"], ["Y-AUD1", "pendente"]].sort()); eq(ids(await l.rodar()).length, 0); });

caso("VD-03 comum com a MESMA tarefa e finalidade da auditoria autorizada: não a trava como duplicada, e o parecer vale para a autorizada", async (novo) => {
  const l = await novo(), c = await l.pronto([item(6)]); await l.rodar(); const [t] = await l.abrir(c.prp); await l.comum("X", 1, { tarefa: t, finalidade: "auditoria-1" }); await l.rodar(); await l.entrega(); let r = await l.rodar(); assert.deepEqual(ids(r), [c.prp + "-1-AUD1"], J(r)); eq((await l.dem("X")).finalidade, "auditoria-1", "o estado não guarda a marca");
  await l.parecer(); await l.rodar(); eq((await l.dem(c.prp + "-1-AUD1")).situacao, "concluida"); eq((await l.dem(c.prp + "-1")).situacao, "aprovada_pelo_auditor"); eq((await l.dem("X")).situacao, "pendente"); eq((await l.doD3()).length, 1); });

caso("VD-04 proposta com menos de 30 min de autorização não segura a auditoria de outra; com o complemento assinado, volta sozinha", async (novo) => {
  const l = await novo(), pedir = l.pedir; let k = 0; l.pedir = () => pedir("Pedido de teste, número " + ++k + " de uma série."); const a = await l.pronto([item(6, "Primeira", { prioridade: 5 })]), b = await l.pronto([item(4, "Segunda", { prioridade: 1 })]); await l.rodar(); await l.abrir(a.prp, b.prp); await l.rodar(); for (const x of [...l.rot.recebidos]) await l.entrega(x);
  await l.run(`set session_replication_role = replica; update pts_hml.d4_co_propostas set autorizada_ate = now() + interval '20 minutes' where codigo = '${a.prp}'`); let r = await l.rodar(); assert.deepEqual(ids(r), [b.prp + "-1-AUD1"], J(r.recusadas)); assert.match(r.motivos[a.prp + "-1-AUD1"], /vence em menos de 30 min/); assert.match((await l.dem(a.prp + "-1-AUD1")).espera, /menos de 30 min/);
  await l.parecer(); await l.passar(31); eq((await l.complementar(a.prot, { ordens: 0, custo_brl: 1, horas: 8 })).status, 201); r = await l.rodar(); assert.deepEqual(ids(r), [a.prp + "-1-AUD1"], J(r.recusadas)); eq("espera" in (await l.dem(a.prp + "-1-AUD1")), false, "o motivo some quando deixa de valer"); });

caso("VD-05 auditoria que não corresponde ao que foi autorizado (outro commit) é recusada para sempre, sem prender a do outro item", async (novo) => {
  const l = await novo(), c = await l.pronto([item(6, "Item um", { prioridade: 5 }), item(4, "Item dois", { prioridade: 1 })]); await l.rodar(); await l.abrir(c.prp); await l.rodar(); const [x6, x4] = [6, 4].map((n) => l.rot.recebidos.find((x) => x.agente === D(n)));
  await l.entrega(x6); await l.entrega(x4); await l.rpc("pts_central_janela", "encerrar", {}); eq(ids(await l.rodar()).length, 0, "sem janela o D3 espera");   // a entrega do item 1 muda depois de a auditoria dela ter nascido
  await l.run(`set session_replication_role = replica; update pts_hml.ordem_atividade a set detalhe = regexp_replace(detalhe, 'commit=[0-9a-f]{40}', 'commit=${"f".repeat(40)}') from pts_hml.ordens o where o.id = a.ordem and o.ordem_id = '${x6.codigo}' and a.fase = 'conclusao'`); await l.abrir(c.prp);
  for (let i = 0; i < 2; i++) { if (i) { await l.parecer(); await l.passar(31); } const r = await l.rodar(); assert.deepEqual(ids(r), i ? [] : [c.prp + "-2-AUD1"], J(r.recusadas)); assert.match(r.motivos[c.prp + "-1-AUD1"], /outro commit/); } });

caso("VD-06 demanda comum da especialidade de D1 vai para quem pode recebê-la; a que só D1 atenderia espera com motivo e não ocupa a vez dele", async (novo) => {
  const l = await novo(), c = await l.pronto([item(1, "Item do D1", { prioridade: 1 })]); await l.rodar(); await l.demanda({ id: "S", titulo: "Comum de banco", area: "sql", tipo: "executar", tarefa: T(1), finalidade: "execucao", prioridade: 5 }); await l.demanda({ id: "M", titulo: "Comum de MCP", area: "mcp", tipo: "executar", tarefa: T(2), finalidade: "execucao", prioridade: 5 });
  await l.abrir(c.prp); const r = await l.rodar(); assert.deepEqual(r.emitidas.map((x) => [x.demanda, x.para]).sort(), [[c.prp + "-1", D(1)], ["S", D(4)]].sort(), J(r.recusadas)); eq(r.acionadas.length, 2); assert.match(motivo(r, "M"), SO); eq(motivo(r, "S"), ""); });

caso("VD-07 duplicidade e simultaneidade: três rodadas ao mesmo tempo e uma repetida dão uma só auditoria, assinada pela delegação, dentro da janela", async (novo) => {
  const l = await novo(); await l.comum("X", 1); await l.comum("Z", 2, { prioridade: 4 }); const c = await entregue(l); await Promise.all([l.rodar(), l.rodar(), l.rodar()]); await l.rodar(); const os = await l.doD3(); eq(os.length, 1); eq(os[0].tarefa, (await l.itens(c.prp))[0].tarefa); eq(l.centrais.filter((x) => x.agente === D(3)).length, 1, "um acionamento");
  const o = JSON.parse(await l.run(`select to_jsonb(o) from pts_hml.ordens o where ordem_id = '${os[0].codigo}'`)); eq(o.classe, "hml_baixo_risco"); eq(o.ord.emissor, "joana"); assert.ok(o.assinatura); });

caso("VD-08 correção pedida: a segunda auditoria também sai na vez dela, com a comum ainda na fila", async (novo) => {
  const l = await novo(); await l.comum("X", 1); const c = await entregue(l); await l.rodar(); await l.parecer("CORRIGIR"); await l.passar(31); let r = await l.rodar(); assert.deepEqual(ids(r), [c.prp + "-1-COR1"], J(r)); await l.entrega(); await l.passar(31); r = await l.rodar(); assert.deepEqual(ids(r), [c.prp + "-1-AUD2"], J(r)); await l.parecer(); await l.rodar(); eq((await l.dem(c.prp + "-1")).situacao, "aprovada_pelo_auditor"); eq((await l.doD3()).length, 2); });

caso("VD-09 quem depende da barrada não é liberado; D3 bloqueado na Central continua recebendo pelo canal segregado, sem acionamento", async (novo) => {
  const l = await novo({ d3: false }); await l.comum("X", 1); await l.demanda({ id: "DEP", titulo: "Depende", area: "sql", tipo: "executar", tarefa: T(2), finalidade: "execucao", prioridade: 5, depende_de: ["X"] }); const c = await l.pronto([item(6)]); await l.rodar(); await l.janela(c.prp); await l.rodar(); await l.entrega(); const r = await l.rodar();
  assert.deepEqual(ids(r), [c.prp + "-1-AUD1"], J(r)); eq(r.acionadas.length, 0); assert.match(motivo(r, "X"), SO); eq((await l.dem("DEP")).situacao, "pendente"); assert.match(J(r.plano.aguardando), /depende de X/); });

caso("VD-10 reversão no meio do caminho: a versão anterior lê o estado salvo por esta (o defeito volta, nada se perde) e esta o retoma", async (novo) => {
  const l = await novo(); await l.comum("X", 1); const c = await entregue(l), velha = () => antiga({ rpc: l.rpc, assinar: l.assinar, disparar: async () => ({ status: 200, resposta: "{}" }), conferirPasskey: l.conferirPasskey }, { registro: l.registro }); await l.run("select 1");
  for (let i = 0; i < 3; i++) { const r = await velha(); eq(r.executou, true); eq(ids(r).length, 0, "o defeito: " + J(r.emitidas)); assert.match(motivo(r, "X"), SO); } let r = await l.rodar(); assert.deepEqual(ids(r), [c.aud]); r = await velha(); eq(r.executou, true); eq(ids(r).length, 0); await l.parecer(); await velha(); eq((await l.dem(c.prp + "-1")).situacao, "aprovada_pelo_auditor"); eq((await l.doD3()).length, 1); });

caso("VD-11 sem a coordenação instalada, o despachante sozinho continua como era", async (novo) => {
  const l = await novo(); await l.demanda({ id: "S", titulo: "Comum de banco", area: "sql", tipo: "executar", tarefa: T(1), finalidade: "execucao" }); await l.abrir(); const r = await rodada({ rpc: l.rpc, assinar: l.assinar, disparar: l.rot.disparar }, { registro: l.registro }); assert.deepEqual(r.emitidas.map((x) => x.para), [D(4)]); assert.deepEqual(r.recusadas, []); });

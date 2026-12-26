// D4 · a fila não prende em demanda cancelada: PG16 descartável, Central real do repositório, cálculo real do D1. Rodar: testes/fila.sh
// D4_NUCLEO = pasta do despachante em teste (padrão: o daqui); D4_ANTES = a do 8712f73, sem a correção, para a contraprova e a reversão.
import test from "node:test"; import assert from "node:assert/strict"; import path from "node:path"; import { execSync } from "node:child_process"; import { pathToFileURL } from "node:url";
import { montar, rotinas, agente } from "../laboratorio/lab.mjs";
const nucleo = async (d) => (await import(pathToFileURL(path.join(d, "despachante.mjs")).href)).rodada;
const rodada = await nucleo(process.env.D4_NUCLEO ?? path.resolve("acionamento-d4/nucleo")), antiga = await nucleo(process.env.D4_ANTES);
const D = (n) => "desenvolvedor-" + n, T = (n) => "TSK-20261226-FILA0" + n, eq = assert.equal, J = JSON.stringify, PARTES = Number(process.env.PARTES ?? 1), PARTE = Number(process.env.PARTE ?? 0); let nb = 0, nc = 0;
const caso = (nome, f) => nc++ % PARTES === PARTE && test(nome, async (t) => { const fim = []; t.after(async () => { for (const x of fim) await x(); });
  const db = `fila_${process.pid}_${++nb}`; execSync(`${process.env.D4_PSQL} -q -c "create database ${db} template acbase"`); const l = await montar(db, { tarefas: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(T) }), r = await rotinas(); fim.push(r.fechar); eq((await l.abrirJanela()).status, 201);
  const portas = { rpc: l.rpc, assinar: l.assinar, disparar: r.disparar }; l.rodar = async (com = rodada) => { const x = await com(portas, { registro: l.registro }); eq(x.executou, true, J(x)); return x; };
  l.dem = (id, n, area, mais = {}) => l.demanda({ id, titulo: "Demanda " + id, area, tipo: "executar", tarefa: T(n), finalidade: "execucao", ...mais });
  l.conta = async (q) => Number(await l.run("select count(*) from " + q)); l.cod = (id) => l.run(`select codigo from pts_hml.d4_ac_demandas where id='${id}'`); l.est = (c) => l.run(`select estado from pts_hml.ordens where ordem_id='${c}'`);
  l.cancelar = async (c, n) => { const o = await l.assinar({ classe: "cancelar", referencia: c, tarefa: T(n), texto: "cancelar" }), x = await l.rpc("pts_central", "emitir", { ...o, conferida: true, origem: "joana_mcp", humano: "joana" }); eq(x.status, 201, J(x)); eq(await l.est(c), "cancelada"); };
  /** a demanda sai, e a sessão do agente nasce */
  l.sai = async (id) => { await l.rodar(); const c = await l.cod(id), x = r.recebidos.find((y) => y.codigo === c); assert.ok(x, `${id} não foi acionada`); return agente(l, x); };
  /** sai, é recebida e cancelada; o intervalo do canal passa */
  l.saiECai = async (id, n) => { const a = await l.sai(id); eq((await a.receber()).status, 201); await l.cancelar(a.codigo, n); await l.passar(11); return a.codigo; };
  l.salvo = async () => JSON.parse((await l.ac("estado_ler")).texto).estado; l.sit = async (id) => (await l.salvo()).demandas.find((x) => x.id === id)?.situacao; l.recebidos = r.recebidos; await f(l); });
const motivo = (r, id) => r.plano.aguardando.filter((x) => x.demanda === id).map((x) => x.motivo).join(" / ");

caso("FC-01 cancelada não volta a ser sugerida nem recusada, em seis rodadas, e a próxima do mesmo agente sai já na primeira", async (l) => {
  await l.dem("A", 1, "sql"); const c = await l.saiECai("A", 1); await l.dem("B", 2, "sql"); const r = await l.rodar(); assert.deepEqual(r.emitidas.map((x) => x.demanda), ["B"]); eq(r.acionadas.length, 1); assert.match(motivo(r, "A"), new RegExp(`${c} foi cancelada: esta demanda não volta à fila`));
  for (let i = 0; i < 5; i++) { const x = await l.rodar(); eq(x.recusadas.length, 0, J(x.recusadas)); eq(x.emitidas.length, 0); eq(x.plano.aguardando.filter((y) => y.demanda === "A").length, 1, "um motivo só"); } eq(await l.conta("pts_hml.ordens where tipo<>'controle'"), 2); });

caso("FC-02 três canceladas na frente, mais antigas e com prioridade maior: as válidas saem uma a uma, na ordem de prioridade", async (l) => {
  for (const [i, n] of [["C1", 1], ["C2", 2], ["C3", 3]]) { await l.dem(i, n, "visual", { prioridade: 5 }); await l.saiECai(i, n); }
  await l.rpc("pts_central_janela", "encerrar", {}); eq((await l.abrirJanela({ [D(6)]: 3 })).status, 201);
  await l.dem("V1", 4, "visual", { prioridade: 1 }); await l.dem("V2", 5, "visual", { prioridade: 4 }); const ordem = [];
  for (let i = 0; i < 2; i++) { const r = await l.rodar(); eq(r.recusadas.length, 0); eq(r.acionadas.length, 1, J(r)); ordem.push(r.emitidas[0].demanda); const a = agente(l, l.recebidos.at(-1)); await a.receber(); eq((await a.concluir("Feito.\n" + a.entrega())).status, 201); await l.passar(11); } assert.deepEqual(ordem, ["V2", "V1"]); });

caso("FC-03 independência: D4 com cancelada, D6 trabalhando, D8 com impedida; cada um segue só pela própria fila", async (l) => {
  await l.dem("A4", 1, "sql"); await l.dem("A6", 2, "visual"); await l.dem("A8", 3, "funcoes"); await l.rodar(); const s = {}; for (const n of [4, 6, 8]) { s[n] = agente(l, l.recebidos.find((x) => x.agente === D(n))); eq((await s[n].receber()).status, 201); }
  await l.cancelar(s[4].codigo, 1); eq((await s[8].impedir("falta acesso")).status, 201); await l.passar(11); for (const [n, a, t] of [[4, "sql", 4], [6, "visual", 5], [8, "funcoes", 6]]) await l.dem("B" + n, t, a);
  let r = await l.rodar(); assert.deepEqual(r.acionadas.map((x) => x.para).sort(), [D(4), D(8)]); eq(r.recusadas.length, 0); assert.match(motivo(r, "B6"), /especialista ocupado: D6/); assert.match(motivo(r, "A8"), /reservada pela ordem impedida/);
  eq((await s[6].sinal("sigo")).continuar, true, "quem trabalha não é tocado"); eq((await s[6].concluir("Feito.\n" + s[6].entrega())).status, 201); r = await l.rodar(); assert.deepEqual(r.acionadas.map((x) => x.para), [D(6)]); eq(await l.sit("A6"), "entregue"); });

caso("FC-04 todos com cancelada ao mesmo tempo: todos retomam na mesma rodada", async (l) => {
  const g = [[4, "sql", "executar"], [5, "validacao", "revisar"], [6, "visual", "executar"], [8, "funcoes", "executar"]]; let t = 1; for (const [n, a, tipo] of g) await l.dem("X" + n, t++, a, { tipo }); await l.rodar(); t = 1; for (const [n] of g) await l.cancelar(await l.cod("X" + n), t++); await l.passar(11);
  for (const [n, a, tipo] of g) await l.dem("Y" + n, t++, a, { tipo }); const r = await l.rodar(); assert.deepEqual(r.acionadas.map((x) => x.para).sort(), g.map(([n]) => D(n))); eq(r.recusadas.length, 0); });

caso("FC-05 demanda nova com a MESMA tarefa e finalidade da cancelada: sai, e a conclusão e a auditoria são dela, não da antiga", async (l) => {
  await l.dem("A", 1, "sql"); await l.saiECai("A", 1); await l.dem("A-bis", 1, "sql"); const a = await l.sai("A-bis"); await a.receber(); eq((await a.concluir("Feito.\n" + a.entrega())).status, 201); await l.rodar();
  eq(await l.sit("A-bis"), "entregue"); eq(await l.sit("A"), "pendente"); const s = await l.salvo(); assert.deepEqual(s.demandas.filter((x) => x.tipo === "auditar").map((x) => x.origem), ["A-bis"]); eq(s.demandas.find((x) => x.id === "A").finalidade, "execucao", "o estado salvo não guarda a marca"); });

caso("FC-06 continuação pela rota da Joana, sem demanda nova: continua valendo para a demanda original, como antes", async (l) => {
  await l.dem("A", 1, "sql"); await l.saiECai("A", 1); await l.rodar(); const o = await l.assinar({ para: D(4), tipo: "executar", tarefa: T(1), texto: "[finalidade: execucao] continuação", classe: "hml_baixo_risco" }); eq((await l.rpc("pts_central_d4", "emitir_unico", { ...o, conferida: true, origem: "joana_mcp", humano: "joana" })).status, 201);
  eq((await l.rodar()).acionadas.length, 1); const a = agente(l, l.recebidos.at(-1)); eq(a.codigo, o.ord.ordem_id); await a.receber(); await a.concluir("Feito.\n" + a.entrega()); await l.rodar(); eq(await l.sit("A"), "entregue"); });

caso("FC-07 quem depende da cancelada não é liberado; o motivo diz por quê, e as outras não esperam por ele", async (l) => {
  await l.dem("A", 1, "sql", { auditar: false }); await l.saiECai("A", 1); await l.dem("DEP", 2, "sql", { depende_de: ["A"], prioridade: 5 }); await l.dem("B", 3, "sql"); const r = await l.rodar(); assert.deepEqual(r.emitidas.map((x) => x.demanda), ["B"]); assert.match(motivo(r, "DEP"), /depende de A \(cancelada\)/); });

caso("FC-08 válidas preservadas: vencida na fila é trocada, impedida continua reservada, em curso e concluída não repetem", async (l) => {
  await l.dem("IMP", 1, "sql"); const i = await l.sai("IMP"); await i.receber(); await i.impedir("x"); await l.dem("CUR", 2, "visual"); const c = await l.sai("CUR"); await c.receber(); await l.dem("FIM", 3, "funcoes"); const f = await l.sai("FIM"); await f.receber(); await f.concluir("Feito.\n" + f.entrega());
  await l.dem("VEN", 4, "sql"); await l.rodar(); const v = await l.cod("VEN"); eq(await l.est(v), "pendente", "o intervalo do canal segura"); await l.run(`set session_replication_role=replica; update pts_hml.ordens set expira_em = now() - interval '1 min' where ordem_id='${v}'`); await l.passar(11);
  const r = await l.rodar(); assert.deepEqual(r.emitidas.map((x) => x.demanda), ["VEN"]); eq(r.recusadas.length, 0); assert.match(motivo(r, "IMP"), /reservada pela ordem impedida/); assert.match(motivo(r, "CUR"), /já há ordem viva/); eq(await l.sit("FIM"), "entregue"); for (const [id, n] of [["IMP", 1], ["CUR", 2], ["FIM", 3], ["VEN", 4]]) eq(await l.conta(`pts_hml.ordens where tipo<>'controle' and tarefa='${T(n)}'`), id === "VEN" ? 2 : 1, id); });

caso("FC-09 ordem antiga demais para o painel (7 dias): a cancelada não volta, e a impedida continua reservada sem tomar a vez", async (l) => {
  await l.dem("VELHA", 1, "sql"); const c = await l.saiECai("VELHA", 1); await l.dem("PRESA", 2, "sql"); const p = await l.sai("PRESA"); await p.receber(); await p.impedir("x"); await l.passar(8 * 1440); eq((await l.rpc("pts_central", "painel", { dias: 7 })).ordens.some((x) => [c, p.codigo].includes(x.codigo)), false, "fora do painel");
  await l.run("set session_replication_role=replica; update pts_hml.janelas set inicio = now() - interval '1 min' where encerrada_em is null"); await l.dem("GEMEA", 2, "sql", { prioridade: 5 }); await l.dem("B", 3, "sql"); const r = await l.rodar(); assert.deepEqual(r.emitidas.map((x) => x.demanda), ["B"], J(r.recusadas)); eq(r.recusadas.length, 0);
  assert.match(motivo(r, "PRESA"), /já gerou a ordem .* \(impedida\)/); assert.match(motivo(r, "GEMEA"), /duplicada de PRESA/); });

caso("FC-10 cancelada em cada momento (na fila, acionada, recebida, em execução): nenhuma volta", async (l) => {
  await l.dem("Q0", 1, "sql"); const q = await l.sai("Q0"); await q.receber(); await q.concluir("Feito.\n" + q.entrega()); await l.dem("Q1", 2, "sql"); await l.rodar(); eq(await l.est(await l.cod("Q1")), "pendente"); await l.cancelar(await l.cod("Q1"), 2);
  await l.dem("Q2", 3, "visual"); await l.sai("Q2"); await l.cancelar(await l.cod("Q2"), 3); await l.dem("Q3", 4, "funcoes"); const s = await l.sai("Q3"); await s.receber(); await s.sinal("meio"); await l.cancelar(s.codigo, 4); eq((await s.sinal("x")).status, 410); await l.passar(11);
  for (const [i, n, a] of [["N1", 5, "sql"], ["N2", 6, "visual"], ["N3", 7, "funcoes"]]) await l.dem(i, n, a); const r = await l.rodar(); assert.deepEqual(r.emitidas.map((x) => x.demanda).sort(), ["N1", "N2", "N3"]); eq(r.recusadas.length, 0); eq(r.acionadas.length, 3); });

caso("FC-11 cancelar no meio de rodadas simultâneas: uma ordem por demanda, e a seguinte sai", async (l) => {
  await l.dem("A", 1, "sql"); const a = await l.sai("A"); await a.receber(); await l.passar(11); await l.dem("B", 2, "sql"); const uma = () => rodada({ rpc: l.rpc, assinar: l.assinar, disparar: async () => ({ status: 200, resposta: "" }) }, { registro: l.registro });
  await Promise.all([uma(), l.cancelar(a.codigo, 1), uma(), uma()]); for (let i = 0; i < 3; i++) eq((await l.rodar()).recusadas.length, 0); for (const n of [1, 2]) eq(await l.conta(`pts_hml.ordens where tipo<>'controle' and tarefa='${T(n)}'`), 1); eq(await l.est(await l.cod("B")), "acionada"); });

caso("FC-12 registrar de novo a mesma demanda não a ressuscita, nem com o estado da distribuição perdido", async (l) => {
  await l.dem("A", 1, "sql"); await l.saiECai("A", 1); eq((await l.dem("A", 1, "sql")).repetida, true); await l.run("delete from pts_hml.d4_ac_estado"); const r = await l.rodar(); eq(r.emitidas.length + r.recusadas.length, 0); assert.match(motivo(r, "A"), /foi cancelada/); });

caso("FC-13 reversão no meio do caminho: a versão anterior lê o estado salvo por esta (o defeito volta, nada se perde), e esta o retoma", async (l) => {
  await l.dem("A", 1, "sql"); await l.saiECai("A", 1); await l.rodar(); const s = await l.salvo(); eq(J(s).includes('"cancelada"') || J(s).includes("#A"), false); await l.dem("B", 2, "sql");
  for (let i = 0; i < 2; i++) { const x = await l.rodar(antiga); eq(x.emitidas.length, 0); assert.match(x.recusadas[0].motivo, /já gerou a ordem/); assert.match(motivo(x, "B"), /especialista ocupado/); }
  const r = await l.rodar(); assert.deepEqual(r.emitidas.map((x) => x.demanda), ["B"]); eq(await l.conta("pts_hml.ordens where tipo<>'controle'"), 2); });

caso("FC-14 cancelar não gasta o dia do agente: seis canceladas antes de sair não param o D4; o teto real de acionamentos continua valendo", async (l) => {
  await l.dem("Z", 9, "sql"); const z = await l.sai("Z"); await z.receber(); await z.concluir("Feito.\n" + z.entrega());
  for (let n = 1; n <= 6; n++) { await l.dem("K" + n, n, "sql"); await l.rodar(); const c = await l.cod("K" + n); eq(await l.est(c), "pendente"); await l.cancelar(c, n); } await l.passar(11); await l.dem("V", 7, "sql"); const r = await l.rodar(); eq(r.acionadas.length, 1, J(r.plano.impedimentos)); eq(r.emitidas[0].demanda, "V");
  const v = agente(l, l.recebidos.at(-1)); await v.receber(); await v.concluir("Feito.\n" + v.entrega()); await l.run(`set session_replication_role=replica; insert into pts_hml.acionamentos_central (ordem, agente, em, resultado) select ordem, agente, now() - interval '1 hour', 'aceito' from pts_hml.acionamentos_central where agente='${D(4)}' limit 1; insert into pts_hml.acionamentos_central (ordem, agente, em, resultado) select ordem, agente, now() - interval '1 hour', 'aceito' from pts_hml.acionamentos_central, generate_series(1, 3) where id = (select min(id) from pts_hml.acionamentos_central where agente='${D(4)}')`);
  await l.passar(11); await l.dem("W", 8, "sql"); const w = await l.rodar(); eq(w.acionadas.length, 0); assert.match(J(w.plano.impedimentos) + J(w.esperando), /D4|saldo/); eq((await l.ac("disponibilidade")).agentes[D(4)].situacao, "saldo"); });

caso("FC-15 cancelada que chegou a ser acionada continua contando no teto do dia; a ordem de cancelar, não", async (l) => {
  await l.dem("A", 1, "sql"); await l.saiECai("A", 1); const r = await l.rodar(); eq(r.plano.agentes.find((a) => a.id === D(4)).carga24h, 1); });

caso("FC-16 vencida na fila sem ninguém receber, mesmo fora do painel: continua válida e gera outra ordem", async (l) => {
  await l.dem("Z", 1, "sql"); const z = await l.sai("Z"); await z.receber(); await z.concluir("Feito.\n" + z.entrega()); await l.dem("V", 2, "sql"); await l.rodar(); const v = await l.cod("V"); eq(await l.est(v), "pendente"); await l.passar(8 * 1440);
  await l.run(`set session_replication_role=replica; update pts_hml.janelas set inicio = now() - interval '1 min' where encerrada_em is null; update pts_hml.ordens set expira_em = now() - interval '1 day' where ordem_id='${v}'`); const r = await l.rodar(); assert.deepEqual(r.emitidas.map((x) => x.demanda), ["V"], J(r.recusadas)); assert.notEqual(await l.cod("V"), v); });

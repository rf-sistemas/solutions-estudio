// D4 · SOL20-BOTAO-01 — testes no PG16 descartável, com a Central real do repositório (v5.10 + JANELA/2 + travas do D4). Rodar: testes/rodar.sh
import test from "node:test"; import assert from "node:assert/strict"; import { execSync } from "node:child_process";
import { montar, rotinas, agente, registroSimulado, janelaAgora, banco } from "../laboratorio/lab.mjs";
import { rodada, conferirEntregaDe } from "../nucleo/despachante.mjs";
import { perfilDe } from "../nucleo/perfis.mjs";
import { registroReal, Ordens as K, lerEntrega, escopo } from "../nucleo/pecas.mjs";
const D = (n) => "desenvolvedor-" + n, T = (n) => "TSK-20261222-LAB00" + n; const BASE = process.env.D4_BASE ?? "acbase"; let nb = 0;
const novo = async (opc = {}, abrir = true) => { const db = BASE + "_" + ++nb; execSync(`${process.env.D4_PSQL} -q -c "create database ${db} template ${BASE}"`);
  const l = await montar(db, { tarefas: [1, 2, 3, 4, 5].map(T), ...opc }), r = await rotinas(); if (abrir) { const j = await l.abrirJanela(); assert.equal(j.status, 201, JSON.stringify(j)); }
  return Object.assign(l, { rot: r, rodar: (o = {}) => rodada({ rpc: l.rpc, assinar: l.assinar, disparar: r.disparar, ...o.portas }, { registro: l.registro, ...o }) }); };
const dem = (id, n, area, tipo = "executar", extra = {}) => ({ id, titulo: "Demanda " + id, area, tipo, tarefa: T(n), finalidade: "execucao", ...extra });
const caso = (nome, f) => test(nome, async (t) => { const abertos = []; t.after(async () => { for (const l of abertos) await l.rot.fechar(); }); await f(async (...a) => { const l = await novo(...a); abertos.push(l); return l; }); });
const estado = (l, c) => l.run(`select estado from pts_hml.ordens where ordem_id = '${c}'`), conta = async (l, q) => Number(await l.run("select count(*) from " + q));
const falha = (p, re) => assert.rejects(p, re);
const umaExec = async (l, id = "A", n = 1, area = "sql") => { await l.demanda(dem(id, n, area)); const r = await l.rodar(); assert.equal(r.acionadas.length, 1, JSON.stringify(r)); return agente(l, l.rot.recebidos.at(-1)); };

caso("AC-01 distribuição: cada demanda vai ao especialista permitido e o ciclo termina com a conclusão registrada", async (novo) => {
  const l = await novo(); for (const d of [dem("A", 1, "sql"), dem("B", 2, "validacao", "revisar"), dem("C", 3, "visual"), dem("E", 4, "funcoes")]) assert.equal((await l.demanda(d)).status, 201);
  await l.demanda({ id: "I", titulo: "Aviso ao D7", tipo: "informar", tarefa: T(5), finalidade: "aviso", para: D(7) });
  const r = await l.rodar(); assert.deepEqual(Object.fromEntries(r.emitidas.map((e) => [e.demanda, e.para])), { A: D(4), B: D(5), C: D(6), E: D(8), I: D(7) });
  assert.equal(r.acionadas.length, 5); assert.equal(l.rot.recebidos.length, 5);
  for (const x of l.rot.recebidos) { const a = agente(l, x); assert.equal((await a.receber()).status, 201); assert.equal((await a.sinal("metade")).status, 200);
    assert.equal((await a.concluir([D(4), D(6), D(8)].includes(x.agente) ? "Feito.\n" + a.entrega() : "Feito.")).status, 201); assert.equal(await estado(l, x.codigo), "concluida"); }
  const r2 = await l.rodar(); assert.equal(r2.emitidas.length, 0); assert.equal(r2.acionadas.length, 0);
  assert.equal(r2.plano.andamento.filter((a) => a.situacao === "entregue").length, 3);
  assert.ok(r2.plano.impedimentos.some((i) => i.tipo === "especialista_indisponivel" && /D3/.test(i.quem)), "a auditoria espera o D3, que continua bloqueado"); });

caso("AC-02 Registro REAL do D7: os cinco estão propostos e bloqueados; nada é emitido nem acionado", async (novo) => {
  const l = await novo({ registro: registroReal }, false); await l.demanda(dem("A", 1, "sql")); const r = await l.rodar();
  assert.equal(r.executou, true); assert.equal(r.emitidas.length + r.acionadas.length, 0); assert.equal(await conta(l, "pts_hml.acionamentos_central where agente ~ '-[4-8]$'"), 0);
  await falha(l.assinar({ para: D(4), tipo: "executar", tarefa: T(1), texto: "[finalidade: x] y", classe: "hml_baixo_risco" }), /fora da delegação/); });

caso("AC-03 interruptor ausente ou desligado: despachante, banco e recebimento recusam", async (novo) => {
  const l = await novo(); const a = await umaExec(l); await l.demanda(dem("B", 2, "visual"));
  for (const q of [`update pts_hml.config set valor = '{"ligado": false}' where chave = 'd4_acionamento'`, `delete from pts_hml.config where chave = 'd4_acionamento'`]) {
    await l.run(q); assert.equal((await l.rodar()).executou, false); assert.equal((await a.receber()).status, 423); assert.equal((await l.ac("emitir", {})).status, 423); }
  assert.equal(l.rot.recebidos.length, 1); });

caso("AC-04 execução única: vinte sessões recebem a mesma ordem ao mesmo tempo e só uma fica com ela", async (novo) => {
  const l = await novo(); const a = await umaExec(l); const s = Array.from({ length: 20 }, (_, i) => agente(l, { ...a, sessao: "sessao-conc-" + i }));
  const r = await Promise.all(s.map((x) => x.receber())); assert.equal(r.filter((x) => x.status === 201).length, 1); assert.equal(r.filter((x) => x.status === 409).length, 19);
  const g = s[r.findIndex((x) => x.status === 201)]; assert.equal((await g.receber()).repetida, true); assert.equal((await g.concluir("ok")).status, 201);
  for (const x of s.filter((y) => y !== g).slice(0, 3)) assert.equal((await x.concluir("ok")).status, 409);
  assert.equal(await conta(l, `pts_hml.ordem_atividade a join pts_hml.ordens o on o.id=a.ordem where o.ordem_id='${a.codigo}' and a.fase='conclusao'`), 1); });

caso("AC-05 acionamento único: dez chamadas simultâneas da mesma ordem, e também pela rota antiga, gastam um só", async (novo) => {
  const l = await novo(); await l.demanda(dem("A", 1, "sql")); let id; await l.rodar({ portas: { disparar: async () => ({ status: 200, resposta: "" }) } });
  id = Number(await l.run("select max(id) from pts_hml.ordens")); assert.equal(await conta(l, `pts_hml.acionamentos_central where ordem=${id}`), 1);
  await l.passar(15); const r = await Promise.all(Array.from({ length: 10 }, (_, i) => i % 2 ? l.ac("acionar", { id }) : l.rpc("pts_central", "acionar_checar", { id }).catch((e) => ({ acionar: false, motivo: e.message }))));
  assert.ok(r.every((x) => x.acionar === false), JSON.stringify(r)); assert.ok(r.some((x) => /execucao_unica/.test(x.motivo))); assert.equal(await conta(l, `pts_hml.acionamentos_central where ordem=${id}`), 1); });

caso("AC-06 dois despachantes ao mesmo tempo: um roda, o outro sai; uma ordem por demanda", async (novo) => {
  const l = await novo(); await l.demanda(dem("A", 1, "sql")); const r = await Promise.all([l.rodar(), l.rodar(), l.rodar()]);
  assert.equal(r.filter((x) => x.executou).length, 1); assert.equal(await conta(l, `pts_hml.ordens where para='${D(4)}'`), 1); assert.equal(l.rot.recebidos.length, 1);
  assert.equal((await l.ac("vez_tomar", { dono: "x", ttl: 60 })).ok, true, "a vez foi solta"); });

caso("AC-07 mesma demanda reenviada, mesma chave e emissões simultâneas não duplicam", async (novo) => {
  const l = await novo(); const d = dem("A", 1, "sql"); await l.demanda(d); assert.equal((await l.demanda(d)).repetida, true); await l.demanda(dem("A2", 1, "sql")); await l.rodar(); await l.rodar();
  assert.equal(await conta(l, `pts_hml.ordens where para='${D(4)}'`), 1);
  const e = dem("Z", 2, "sql"), k = () => l.assinar({ para: D(4), tipo: "executar", tarefa: T(2), texto: "[finalidade: execucao] z", classe: "hml_baixo_risco" });
  const os = await Promise.all([k(), k(), k()]), r = await Promise.all(os.map((o) => l.ac("emitir", { demanda: e, ...o, conferida: true, origem: "joana_mcp", humano: "joana" })));
  assert.equal(r.filter((x) => x.status === 201).length, 1); assert.equal(r.filter((x) => x.status === 409).length, 2);
  const a = agente(l, l.rot.recebidos[0]); await a.receber(); await a.concluir("ok"); const de = await k(), dn = { ...de, ord: { ...de.ord, tarefa: T(1), texto: "[finalidade: execucao] a" } };
  assert.match((await l.ac("emitir", { demanda: d, ...dn, conferida: true, origem: "joana_mcp", humano: "joana" })).erro, /já gerou a ordem/, "nem depois de concluída"); });

caso("AC-08 permissões: tipo fora do Registro não é emitido; emitido por outra rota, não é acionado", async (novo) => {
  const l = await novo(); const o = await l.assinar({ para: D(4), tipo: "executar", tarefa: T(1), texto: "[finalidade: execucao] x", classe: "hml_baixo_risco" });
  await assert.rejects(l.assinar({ para: D(7), tipo: "executar", tarefa: T(1), texto: "x y z", classe: "hml_baixo_risco" }), /não permitido para desenvolvedor-7/);
  const ord = { ...o.ord, para: D(7) }; assert.equal((await l.ac("emitir", { demanda: dem("A", 1, "sql"), ord, assinatura: o.assinatura, conferida: true, origem: "joana_mcp", humano: "joana" })).status, 403);
  const c = await l.rpc("pts_central", "emitir", { ord, assinatura: o.assinatura, conferida: true, origem: "joana_mcp", humano: "joana" }); assert.equal(c.status, 201);
  assert.match((await l.ac("acionar", { id: c.id })).motivo, /^permissao/); await falha(l.rpc("pts_central", "acionar_checar", { id: c.id }), /permissao/); });

caso("AC-09 janela individual: fora do horário espera sem virar impedimento; perto do fim não inicia; dentro, aciona", async (novo) => {
  const l = await novo({ janelas: { [D(4)]: janelaAgora(60, 300), [D(6)]: janelaAgora(-60, 15) } });
  for (const [i, n, para] of [["A", 1, D(4)], ["C", 3, D(6)]]) await l.demanda({ id: i, titulo: "aviso", tipo: "informar", tarefa: T(n), finalidade: "aviso", para });
  await l.demanda(dem("E", 4, "funcoes")); const r = await l.rodar();
  assert.deepEqual(r.acionadas.map((x) => x.para), [D(8)]); assert.match(r.esperando.find((x) => x.para === D(4)).motivo, /fora do horário/); assert.match(r.esperando.find((x) => x.para === D(6)).motivo, /menos de 25 min/);
  assert.equal(await conta(l, "pts_hml.ordens where estado='impedida'"), 0);
  const id = await l.run(`select id from pts_hml.ordens where para='${D(4)}'`); await falha(l.rpc("pts_central", "acionar_checar", { id }), /janela_individual/);
  const j = janelaAgora(); await l.run(`update pts_hml.d4_ac_perfis set hora_ini='${j.de}', hora_fim='${j.ate}' where agente='${D(4)}'`);
  assert.deepEqual((await l.rodar()).acionadas.map((x) => x.para), [D(4)]); });

caso("AC-10 janela individual: dias, limites, meia-noite e ausência", async (novo) => {
  const l = await novo({ janelas: { [D(5)]: undefined } }, false);
  const f = (dias, a, b, em) => l.run(`select coalesce(to_char(pts_hml.d4_ac_janela(x, '${em}-03') at time zone 'America/Bahia','DD HH24:MI'),'fechada') from (select (jsonb_populate_record(p, '{"dias":[${dias}],"hora_ini":"${a}","hora_fim":"${b}"}')).* from pts_hml.d4_ac_perfis p limit 1) x`);
  // 21/12/2026 é segunda
  assert.equal(await f("1", "08:00", "18:00", "2026-12-21 08:00"), "21 18:00"); assert.equal(await f("1", "08:00", "18:00", "2026-12-21 18:00"), "fechada"); assert.equal(await f("1", "08:00", "18:00", "2026-12-21 07:59"), "fechada");
  assert.equal(await f("2", "08:00", "18:00", "2026-12-21 09:00"), "fechada"); assert.equal(await f("1", "22:00", "06:00", "2026-12-21 23:00"), "22 06:00"); assert.equal(await f("1", "22:00", "06:00", "2026-12-22 05:59"), "22 06:00");
  assert.equal(await f("1", "22:00", "06:00", "2026-12-21 05:00"), "fechada"); assert.equal(await f("1", "00:00", "00:00", "2026-12-21 05:00"), "fechada");
  assert.equal(await l.run(`select coalesce(pts_hml.d4_ac_janela(p, now())::text,'fechada') from pts_hml.d4_ac_perfis p where agente='${D(5)}'`), "fechada"); });

caso("AC-11 sem JANELA/2, fora do escopo, encerrada ou com quantidade usada: não aciona", async (novo) => {
  const l = await novo({}, false); await l.demanda({ id: "A", titulo: "aviso", tipo: "informar", tarefa: T(1), finalidade: "aviso", para: D(4) }); assert.match((await l.rodar()).esperando[0].motivo, /^janela_central/);
  assert.equal((await l.abrirJanela({ [D(4)]: 1 }, [T(2)])).status, 201); assert.match((await l.rodar()).esperando[0].motivo, /^escopo/);
  await l.rpc("pts_central_janela", "encerrar", {}); assert.equal((await l.abrirJanela({ [D(4)]: 1 }, [T(1), T(2)])).status, 201); assert.equal((await l.rodar()).acionadas.length, 1);
  const a = agente(l, l.rot.recebidos[0]); await a.receber(); await a.concluir("ok"); await l.passar(15);
  await l.demanda({ id: "B", titulo: "aviso", tipo: "informar", tarefa: T(2), finalidade: "aviso", para: D(4) }); assert.match((await l.rodar()).esperando[0].motivo, /^saldo: quantidade autorizada/); });

caso("AC-12 disponibilidade: pausa segura novas ordens, exige motivo e só a coordenação pausa; liberar retoma", async (novo) => {
  const l = await novo(); assert.equal((await l.ac("pausar", { agente: D(4), por: "desenvolvedor-4", motivo: "x" })).status, 403); assert.equal((await l.ac("pausar", { agente: D(4), por: "joana" })).status, 422);
  assert.equal((await l.ac("pausar", { agente: D(4), por: "joana", motivo: "manutenção" })).status, 200); await l.demanda(dem("A", 1, "sql")); let r = await l.rodar(); assert.equal(r.emitidas.length, 0);
  assert.equal((await l.ac("disponibilidade")).agentes[D(4)].situacao, "pausa"); await l.ac("liberar", { agente: D(4), por: "joana" }); r = await l.rodar(); assert.equal(r.acionadas.length, 1);
  assert.equal((await l.ac("disponibilidade")).agentes[D(4)].situacao, "ocupado"); assert.equal((await l.ac("disponibilidade")).agentes[D(8)].situacao, "livre"); });

caso("AC-13 agente ocupado: a segunda ordem espera e só sai depois da conclusão e do intervalo", async (novo) => {
  const l = await novo(); const a = await umaExec(l); await a.receber(); await l.demanda({ id: "B", titulo: "aviso", tipo: "informar", tarefa: T(2), finalidade: "aviso", para: D(4) });
  await l.passar(15); let r = await l.rodar(); assert.equal(r.acionadas.length, 0); assert.match(r.esperando[0].motivo, /sessão em curso/); await a.concluir("Feito.\n" + a.entrega());
  r = await l.rodar(); assert.equal(r.acionadas.length, 1); assert.equal(await conta(l, "pts_hml.ordens where estado='impedida'"), 0); });

caso("AC-14 recuperação: sessão cai no meio; a MESMA ordem volta do ponto salvo e a sessão antiga não conclui", async (novo) => {
  const l = await novo(); const a = await umaExec(l); await a.receber(); await a.sinal("2 de 5", { etapa: 2 }); await l.passar(20); assert.equal((await l.rodar()).recuperacao.voltaram_a_fila, 0, "dentro do prazo não recupera");
  await l.passar(11); assert.equal((await l.ac("vigiar")).voltaram_a_fila, 1); assert.equal((await a.concluir("entre a queda e a retomada")).status, 409); const r = await l.rodar(); assert.deepEqual(r.acionadas.map((x) => x.codigo), [a.codigo]); assert.equal(r.emitidas.length, 0);
  assert.equal((await a.sinal("ainda aqui")).status, 409); assert.equal((await a.concluir("tarde demais")).status, 409);
  const b = agente(l, l.rot.recebidos.at(-1)), x = await b.receber(); assert.equal(x.status, 201); assert.equal(x.geracao, 2); assert.deepEqual(x.ponto, { etapa: 2 });
  assert.equal((await a.concluir("tarde demais")).status, 409); assert.equal((await b.concluir("Feito.\n" + b.entrega())).status, 201); assert.equal(await estado(l, a.codigo), "concluida"); });

caso("AC-15 recuperação limitada: segunda queda vira impedimento para a Joana, sem laço", async (novo) => {
  const l = await novo(); const a = await umaExec(l); await a.receber(); await l.passar(31); await l.rodar(); const b = agente(l, l.rot.recebidos.at(-1)); assert.equal((await b.receber()).geracao, 2); await l.passar(31);
  const r = await l.rodar(); assert.equal(r.recuperacao.impedidas, 1); assert.equal(await estado(l, a.codigo), "impedida"); assert.ok((await l.rodar()).plano.impedimentos.some((i) => i.ordem === a.codigo)); assert.equal(l.rot.recebidos.length, 2); });

caso("AC-16 canal falha ou a sessão nunca abre: a Central reaciona uma vez, sem acionamento em dobro com o ciclo da Edge", async (novo) => {
  const l = await novo(); l.rot.falharPara(D(4)); await l.demanda(dem("A", 1, "sql")); const r = await l.rodar(); assert.equal(r.acionadas[0].status, 503); l.rot.falharPara(null);
  await l.passar(21); await l.run("select pts_hml.central_ciclo()"); const id = await l.run("select id from pts_hml.ordens where reacionar");
  const [x, y] = await Promise.all([l.rodar(), l.rpc("pts_central", "acionar_checar", { id, reacionamento: true }).catch((e) => ({ acionar: false, motivo: e.message }))]);
  assert.equal(x.acionadas.length + (y.acionar ? 1 : 0), 1); assert.equal(await conta(l, `pts_hml.acionamentos_central where ordem=${id}`), 2); assert.equal(await conta(l, "pts_hml.ordens where reacionar"), 0); });

caso("AC-17 despachante cai depois de emitir: a rodada seguinte aciona a mesma ordem, sem emitir outra", async (novo) => {
  const l = await novo(); await l.demanda(dem("A", 1, "sql")); await falha(l.rodar({ aposEmitir: () => { throw new Error("queda simulada"); } }), /queda simulada/);
  assert.equal(l.rot.recebidos.length, 0); const r = await l.rodar(); assert.equal(r.emitidas.length, 0); assert.equal(r.acionadas.length, 1); assert.equal(await conta(l, `pts_hml.ordens where para='${D(4)}'`), 1); });

caso("AC-18 vez presa por queda dura expira; estado adulterado para tudo (falha fechada)", async (novo) => {
  const l = await novo(); await l.demanda(dem("A", 1, "sql")); await l.ac("vez_tomar", { dono: "morto", ttl: 300 }); assert.equal((await l.rodar()).executou, false); await l.passar(6); assert.equal((await l.rodar()).executou, true);
  await l.run("update pts_hml.d4_ac_estado set texto = replace(texto, 'Demanda A', 'Demanda X')"); await falha(l.rodar(), /adulterado/); assert.equal((await l.ac("vez_tomar", { dono: "x", ttl: 60 })).ok, true); });

caso("AC-19 cancelamento assinado no meio: a sessão recebe ordem de parar e não conclui", async (novo) => {
  const l = await novo(); const a = await umaExec(l); await a.receber(); const c = await l.assinar({ classe: "cancelar", referencia: a.codigo, tarefa: T(1), texto: "cancelar a ordem" });
  assert.equal((await l.rpc("pts_central", "emitir", { ...c, conferida: true, origem: "joana_mcp", humano: "joana" })).status, 201);
  const s = await a.sinal("x"); assert.equal(s.status, 410); assert.equal(s.continuar, false); assert.equal((await a.concluir("x")).status, 410); await l.rodar(); assert.equal(await l.run("select estado from pts_hml.d4_ac_execucoes"), "cancelada"); });

caso("AC-20 conclusão: repetir a mesma é inofensivo; mudar o texto, cortar a ENTREGA ou usar a rota antiga é recusado", async (novo) => {
  const l = await novo(); const a = await umaExec(l); await a.receber(); assert.equal((await a.concluir("")).status, 422); assert.equal((await a.concluir("x".repeat(2001))).status, 422);
  for (const s of [a.sessao + "x", null]) await falha(l.rpc("pts_central", "fase", { codigo: a.codigo, emissor: "d4-lab", fase: "conclusao", detalhe: "x", sessao: s }), /não detém a execução/);
  const t = "Feito.\n" + a.entrega(); assert.equal((await a.concluir(t)).status, 201); assert.equal((await a.concluir(t)).repetida, true); assert.equal((await a.concluir(t + "!")).status, 409);
  assert.equal((await l.ac("receber", { codigo: a.codigo, emissor: "d5-lab", sessao: "sessao-de-outro" })).status, 404); });

caso("AC-21 ordem adulterada no banco: o agente confere a assinatura e não recebe", async (novo) => {
  const l = await novo(); const a = await umaExec(l); await l.run(`set session_replication_role=replica; update pts_hml.ordens set ord = jsonb_set(ord,'{texto}','"[finalidade: execucao] outra coisa"') where ordem_id='${a.codigo}'`);
  const r = await a.receber(); assert.equal(r.status, 403); assert.match(r.erro, /assinatura não confere/); assert.equal(await conta(l, "pts_hml.d4_ac_execucoes where estado='em_curso'"), 0); });

test("AC-22 ENTREGA de D4–D8: ramo no alcance do Registro e com o código da ordem", () => {
  const o = "ORD-20261222-AAAAAAAA", reg = registroSimulado(), sha = "a".repeat(40), f = conferirEntregaDe(reg, () => D(4)), c = (ramo, repo = "rf-sistemas/solutions-estudio") => f(`ok\nENTREGA: repo=${repo} ramo=${ramo} commit=${sha}`, { lerEntrega }, { escopo, ordem: o }).ok;
  assert.equal(c("claude/d4-ord-20261222-aaaaaaaa"), true); assert.equal(c("claude/d5-ord-20261222-aaaaaaaa"), false); assert.equal(c("claude/d4-outra"), false); assert.equal(c("main"), false);
  assert.equal(c("claude/d4-ord-20261222-aaaaaaaa", "rf-sistemas/solutions-tests"), false);
  assert.equal(perfilDe(registroReal.find((a) => a.id === D(5)), undefined, "x").tipos.length, 0, "previstos não vira permissão"); });

caso("AC-23 D1, D2 e D3 não mudam: o ciclo oficial do D1 segue igual e o despachante não os aciona", async (novo) => {
  const l = await novo({}, false); assert.equal((await l.rpc("pts_central_janela", "abrir", { versao: "JANELA/2", ord: { ordem_id: "ORD-20261222-JANELAD1" }, assinatura: {}, humano: "renato.couto", agentes: { "dev1-claude": 1 }, teto24: { "dev1-claude": 12 }, escopo: [T(1)], fim: new Date(Date.now() + 36e5).toISOString() })).status, 201);
  const o = await l.assinar({ para: "dev1-claude", tipo: "executar", tarefa: T(1), texto: "[finalidade: execucao] d1", classe: "hml_baixo_risco" }), e = await l.rpc("pts_central_d4", "emitir_unico", { ...o, conferida: true, origem: "joana_mcp", humano: "joana" });
  assert.equal((await l.rodar()).acionadas.length, 0); assert.equal((await l.ac("acionar", { id: e.id })).acionar, false); assert.equal((await l.rpc("pts_central_d4", "acionar_seguro", { id: e.id })).acionar, true);
  for (const f of ["recebida", "execucao", "conclusao"]) assert.equal((await l.rpc("pts_central", "fase", { codigo: o.ord.ordem_id, emissor: "dev1-claude", fase: f, detalhe: "ok", sessao: "s" })).status, 201); });

caso("AC-24 volta: recusa com execução em curso; depois, a Central fica idêntica à de antes", async (novo) => {
  const l = await novo(); const a = await umaExec(l); await a.receber(); const volta = () => l.run(execSync("cat " + new URL("../sql/d4_acionamento_volta.sql", import.meta.url).pathname, { encoding: "utf8" }));
  await falha(volta(), /em curso/); await a.concluir("ok"); await volta();
  const foto = (b) => b.run(`select md5(string_agg(x,'|' order by x)) from (select p.oid::regprocedure::text||md5(pg_get_functiondef(p.oid)) x from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('pts_hml','public') and p.prokind='f'
    union all select tgrelid::regclass::text||tgname from pg_trigger where not tgisinternal union all select c.oid::regclass::text from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='pts_hml') z`);
  assert.equal(await foto(l), await foto(banco("acantes"))); });

test("AC-25 barreiras do D1: a proposta só acrescenta D4–D8 (JANELA/2 aceita os cinco e continua recusando desconhecido)", () => {
  assert.deepEqual(K.JANELA_AGENTES, ["dev1-claude", ...[2, 3, 4, 5, 6, 7, 8].map(D)]); const t = Date.now(), j = (a) => K.lerJanela({ texto: `JANELA/2 ${a}=1 | teto24 ${a}=1 | escopo ${T(1)}`, emitida_em: new Date(t).toISOString(), expira_em: new Date(t + 72e5).toISOString() }).ok;
  assert.equal(j(D(4)), true); assert.equal(j(D(9)), false); });

caso("AC-26 ordem que vence na fila sem ser recebida é trocada por outra; vencida depois de iniciada vai à decisão", async (novo) => {
  const l = await novo({ janelas: { "desenvolvedor-4": undefined, "desenvolvedor-6": janelaAgora() } }); const vencer = (p) => l.run(`update pts_hml.ordens set expira_em = now() - interval '1 min' where para='${p}'`);
  await l.demanda({ id: "A", titulo: "aviso", tipo: "informar", tarefa: T(1), finalidade: "aviso", para: D(4) }); await l.rodar(); await vencer(D(4)); const r = await l.rodar(); assert.equal(r.emitidas.length, 1); assert.equal((await l.rodar()).emitidas.length, 0);
  assert.equal(await conta(l, `pts_hml.ordens where para='${D(4)}'`), 2); assert.equal(await conta(l, `pts_hml.d4_ac_execucoes where agente='${D(4)}'`), 0);
  const a = await umaExec(l, "C", 3, "visual"); await a.receber(); await l.passar(31); await vencer(D(6)); assert.equal((await l.ac("vigiar")).voltaram_a_fila, 1);
  const o = await l.assinar({ para: D(6), tipo: "executar", tarefa: T(3), texto: "[finalidade: execucao] c", classe: "hml_baixo_risco" }); assert.equal((await l.ac("emitir", { demanda: dem("C", 3, "visual"), ...o, conferida: true, origem: "joana_mcp", humano: "joana" })).status, 409);
  assert.equal((await l.rodar()).recuperacao.impedidas, 1);
  assert.equal(await estado(l, a.codigo), "impedida"); assert.equal(await conta(l, `pts_hml.ordens where para='${D(6)}'`), 1); });
caso("AC-27 bloqueado no Registro, mesmo ativo e com janela: não emite e não aciona", async (novo) => {
  const reg = registroSimulado(); reg.find((a) => a.id === D(4)).limites.bloqueado = true; const p = perfilDe(reg.find((a) => a.id === D(4)), janelaAgora(), "x"); assert.equal(p.ativo, false);
  const l = await novo({}); await l.run(`update pts_hml.d4_ac_perfis set ativo = false where agente = '${D(4)}'`); await l.demanda({ id: "A", titulo: "aviso", tipo: "informar", tarefa: T(1), finalidade: "aviso", para: D(4) });
  const r = await l.rodar(); assert.equal(r.recusadas[0].status, 403); const o = await l.assinar({ para: D(4), tipo: "informar", tarefa: T(1), texto: "[finalidade: aviso] x", classe: "hml_baixo_risco" });
  const c = await l.rpc("pts_central", "emitir", { ...o, conferida: true, origem: "joana_mcp", humano: "joana" }); assert.match((await l.ac("acionar", { id: c.id })).motivo, /^registro/); });

caso("AC-29 uma demanda recusada na assinatura não derruba as outras da rodada", async (novo) => {
  const l = await novo(); await l.demanda({ id: "I", titulo: "x", tipo: "executar", tarefa: T(5), finalidade: "aviso", para: D(7) }); await l.demanda(dem("A", 1, "sql")); await l.demanda({ id: "J", titulo: "aviso", tipo: "informar", tarefa: T(4), finalidade: "aviso", para: D(8) });
  const r = await l.rodar(); assert.match(r.recusadas.find((x) => x.demanda === "I").motivo, /não permitido/); assert.equal(r.acionadas.length, 2); });

caso("AC-28 o resultado do canal fica registrado e o painel de acompanhamento mostra progresso e sessão sem sinal", async (novo) => {
  const l = await novo(); const a = await umaExec(l); assert.equal(await l.run("select resultado||status_http from pts_hml.acionamentos_central"), "aceito200"); await a.receber(); await a.sinal("3 de 5");
  let x = (await l.ac("acompanhar")).execucoes[0]; assert.equal(x.progresso, "3 de 5"); assert.equal(x.sem_sinal, false); await l.passar(31); x = (await l.ac("acompanhar")).execucoes[0]; assert.equal(x.sem_sinal, true); });

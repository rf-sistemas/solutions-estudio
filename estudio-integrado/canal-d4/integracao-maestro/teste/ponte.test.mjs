// D8 · testes da ponte Estúdio × Joana × Maestro no laboratório (cada teste num banco NOVO, clonado do d8lab descartável).
// Lado da pessoa = a fila do D8 + o cliente e o adaptador do D4 (o mesmo caminho da tela); Joana = ferramentas MCP do D4; Maestro = D1 @040253f.
// v2: decisão do Renato só com prova da PTS (FS-9), ENTREGA no ramo da ordem e na ponta (FS-5), passo do D4 conferido (FS-6), retomada e simultaneidade.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { bancoPsql } from "../../teste/apoio.mjs";
import { laboratorioMaestro } from "../laboratorio-maestro.mjs";

let n = 0;
async function lab(opc = {}) {
  const db = `d8m_${process.pid}_${++n}`;
  execSync(`${process.env.D4_PSQL} -q -c "create database ${db} template d8lab"`, { stdio: "ignore" });
  const X = await laboratorioMaestro(bancoPsql(process.env.D4_PSQL, db), opc);
  return { ...X, db };
}
/** arquivo da ponte dividido + trava (no real: pg_advisory_lock); "cair" simula a interrupção do processo no meio do ciclo */
function arquivoDividido() {
  let texto = null, vez = Promise.resolve();
  return { ler: () => texto, gravar: (t) => { texto = t; },
    trava(fn) { const r = vez.then(fn); vez = r.catch(() => {}); return r; }, get texto() { return texto; } };
}
const tarefaDe = (r, prot) => r.demandas.find((d) => d.protocolo === prot).tarefa;
const pedir = async (a, texto) => { a.fila.enfileirar(a.u, "conversar", { projeto: "teste", texto, anexos: [] }); await a.fila.esvaziar(a.u);
  const r = a.fila.respostas(a.u).at(-1).resposta; assert.ok(r && r.protocolo, JSON.stringify(r)); return r.protocolo; };
const conversa = async (a, prot) => { const r = await a.cliente.acompanhar(prot); assert.ok(r.ok, JSON.stringify(r)); return r; };
const joanaDisse = async (a, prot) => (await conversa(a, prot)).eventos.filter((e) => e.tipo === "resposta_joana").map((e) => e.texto);
const ordens = async (X) => (await X.ler.painel()).ordens;
const dm = (r, prot) => r.demandas.find((d) => d.protocolo === prot);

/** percorre execução + auditoria; devolve o commit entregue */
async function executarEAuditar(X, prot, veredito = "APROVADO") {
  const ex = X.registro.filter((x) => x.tipo === "ordem" && x.protocolo === prot && x.tipo_ordem === "executar").at(-1);
  await X.dev.iniciar(ex.ordem); const { commit } = await X.dev.concluir(ex.ordem);
  const r = await X.ponte.ciclo(); const aud = r.emitidas.find((e) => e.protocolo === prot && e.tipo === "auditar");
  assert.ok(aud, "o Maestro não abriu a auditoria: " + JSON.stringify(r.aguardando.concat(r.impedimentos)));
  await X.dev.auditar(aud.ordem, veredito, commit);
  return { commit, aud: aud.ordem, r: await X.ponte.ciclo() };
}


test("P-01 caminho completo (passos 1–8) com o Maestro @040253f: … → auditoria D3 → aprovação do Renato NA PTS (prova FS-9) → encerrada", async () => {
  const X = await lab(), a = X.L.aba("renato");
  const prot = await pedir(a, "Quero um relatório semanal de entregas com total por agente.");
  const r1 = await X.ponte.ciclo();
  assert.deepEqual(r1.novas.map((x) => [x.protocolo, x.area]), [[prot, "sql"]]);
  assert.equal(r1.agentes.find((x) => x.id === "dev1-claude").estado, "disponivel");
  const [o1] = await ordens(X);
  assert.equal(o1.para, "dev1-claude"); assert.match(o1.texto, /^\[finalidade: execucao\] /); assert.equal(o1.tarefa, tarefaDe(r1, prot));
  const { commit, aud, r } = await executarEAuditar(X, prot);
  assert.equal(dm(r, prot).situacao, "aprovada_pelo_auditor");
  assert.equal(dm(r, prot).entregas[0].ramo, `entrega/${o1.codigo.toLowerCase()}`);   // FS-5: ramo da própria ordem
  const c = await conversa(a, prot);
  assert.equal(c.situacao, "aprovado"); assert.ok(!/ENTREGA:|PARECER:/.test(JSON.stringify(c.eventos)));
  const idDec = await X.pts.decidir(tarefaDe(r, prot));
  const r2 = await X.ponte.ciclo();
  const fim = dm(r2, prot);
  assert.equal(fim.situacao, "encerrada"); assert.equal(fim.aprovacao.ordem, aud); assert.equal(fim.aprovacao.commit, commit);
  assert.equal(r2.decisoes[0].prova.id, idDec);
  const ditos = await joanaDisse(a, prot);
  assert.equal(ditos.length, 4, JSON.stringify(ditos));   // recebido, encaminhado, pronto para aprovação (na PTS), encerrado
  assert.match(ditos[2], new RegExp(`aprove a tarefa ${tarefaDe(r, prot)} na Central \\(PTS\\)`)); assert.match(ditos[3], /^Encerrado: .*na Central/);
  assert.equal(await X.L.equipe.pedidosMotor(), 0);
  assert.equal(Number((await X.L.banco.sql("select count(*)::int n from estudio_joana.pedidos"))[0].n), 1);
});

test("P-02 idempotência: repetir o ciclo em qualquer ponto não emite ordem nem repete aviso", async () => {
  const X = await lab(), a = X.L.aba("renato");
  const prot = await pedir(a, "Preciso de uma consulta SQL com o total de pedidos por projeto.");
  const conta = async () => [(await ordens(X)).length, (await joanaDisse(a, prot)).length];
  await X.ponte.ciclo(); const c1 = await conta(); await X.ponte.ciclo(); await X.ponte.ciclo();
  assert.deepEqual(await conta(), c1);
  const { r } = await executarEAuditar(X, prot); const c2 = await conta(); await X.ponte.ciclo();
  assert.deepEqual(await conta(), c2);
  await X.pts.decidir(tarefaDe(r, prot)); await X.ponte.ciclo(); const c3 = await conta();
  for (let i = 0; i < 3; i++) assert.equal(dm(await X.ponte.ciclo(), prot).situacao, "encerrada");
  assert.deepEqual(await conta(), c3); assert.equal(c3[0], 2);
});

test("P-03 cenário REAL (sem autorização simulada): ninguém disponível → nenhuma ordem nem tarefa; com a autorização (simulada) o MESMO estado retoma sem duplicar", async () => {
  const guardar = arquivoDividido();
  const X = await lab({ simular: null, guardar }), a = X.L.aba("renato");
  const prot = await pedir(a, "Quero um relatório mensal de custos por projeto.");
  const r = await X.ponte.ciclo();
  assert.deepEqual(r.disponiveis, []); assert.equal(r.emitidas.length, 0); assert.equal((await ordens(X)).length, 0);
  assert.equal(tarefaDe(r, prot), prot, "criou tarefa PTS sem ninguém disponível");
  const est = Object.fromEntries(r.agentes.map((x) => [x.dev, x.estado]));
  assert.deepEqual([est.D1, est.D2, est.D3, est.D4, est.D8], ["canal_inativo", "canal_inativo", "canal_inativo", "sem_cadastro", "sem_cadastro"]);
  assert.match((await joanaDisse(a, prot)).at(-1), /^Ainda não há desenvolvedor habilitado e disponível para sql/);
  const { laboratorioMaestro: lm } = await import("../laboratorio-maestro.mjs");
  const Y = await lm(X.L.banco, { guardar });
  const r2 = await Y.ponte.ciclo();
  assert.equal(r2.novas.length, 0); assert.equal(r2.emitidas.length, 1); assert.equal(r2.emitidas[0].agente, "dev1-claude");
  assert.equal((await ordens(X)).length, 1);
});

test("P-04 auditoria pede CORRIGIR: correção ao autor (D1) no ramo da nova ordem, 2ª auditoria e decisão na PTS sobre a versão nova", async () => {
  const X = await lab(), a = X.L.aba("renato");
  const prot = await pedir(a, "Relatório semanal de entregas por agente, semana fechada.");
  await X.ponte.ciclo();
  const { commit: c1, r } = await executarEAuditar(X, prot, "CORRIGIR");
  assert.equal(dm(r, prot).situacao, "em_correcao");
  const cor = r.emitidas.find((e) => e.protocolo === prot && e.tipo === "executar");
  assert.equal(cor?.agente, "dev1-claude"); assert.match(cor.demanda, /-COR1$/);
  assert.ok((await conversa(a, prot)).eventos.some((e) => e.tipo === "correcao_solicitada" && e.autor === "revisor"));
  const { commit: c2, aud, r: r2 } = await executarEAuditar(X, prot);
  assert.notEqual(c1, c2); assert.equal(dm(r2, prot).aprovacao.commit, c2); assert.equal(dm(r2, prot).aprovacao.ordem, aud);
  assert.equal(dm(r2, prot).entregas[1].ramo, `entrega/${cor.ordem.toLowerCase()}`);
  await X.pts.decidir(tarefaDe(r2, prot));
  assert.equal(dm(await X.ponte.ciclo(), prot).situacao, "encerrada");
});

test("P-05 FS-9: APROVO na conversa, decisão de outra pessoa, de outra tarefa ou anterior à auditoria NÃO encerram; só a decisão do Renato na PTS, depois da aprovação", async () => {
  const X = await lab(), a = X.L.aba("renato");
  const pr = await pedir(a, "Relatório de pedidos atrasados por projeto, com totais.");
  const pOutro = await pedir(X.L.aba("func01"), "Consulta SQL do total de horas por projeto e semana.");
  await X.ponte.ciclo(); const { commit, r } = await executarEAuditar(X, pr);
  const tsk = tarefaDe(r, pr);
  // (a) "APROVO <versão>" isolado na conversa
  await pedir(a, `APROVO ${commit.slice(0, 7)}`);
  let x = await X.ponte.ciclo(); assert.equal(dm(x, pr).situacao, "aprovada_pelo_auditor");
  assert.match((await joanaDisse(a, pr)).at(-1), /não encerra a demanda: o encerramento exige a sua aprovação registrada na Central/);
  // (b) aprovada por outra pessoa, (c) decidida ANTES da aprovação independente, (d) aprovação de OUTRA tarefa
  await X.pts.decidir(tsk, { por: "joana" });
  await X.pts.decidir(tsk, { haSegundos: 3600 });
  const tOutra = tarefaDe(x, pOutro); if (tOutra.startsWith("TSK-")) await X.pts.decidir(tOutra);
  x = await X.ponte.ciclo(); assert.equal(dm(x, pr).situacao, "aprovada_pelo_auditor");
  const recusas = X.registro.filter((y) => y.tipo === "decisao_recusada" && y.protocolo === pr).map((y) => y.motivo).join(" | ");
  assert.match(recusas, /sem prova válida/);
  // (e) "APROVO" de outro aparelho abre pedido novo: não vira demanda
  const b = X.L.aba("renato", X.L.aparelho()); const novo = await pedir(b, `APROVO ${commit.slice(0, 7)}`);
  x = await X.ponte.ciclo(); assert.equal(x.demandas.some((d) => d.protocolo === novo), false);
  assert.match((await joanaDisse(b, novo)).at(-1), /não é uma aprovação/);
  // a decisão válida encerra, com a prova na trilha
  const id = await X.pts.decidir(tsk);
  x = await X.ponte.ciclo(); assert.equal(dm(x, pr).situacao, "encerrada"); assert.ok(x.decisoes.some((d) => d.prova.id === id));
});

test("P-06 conclusão sem a linha ENTREGA: em decisão (E-1), sem auditoria; a pessoa é avisada", async () => {
  const X = await lab(), a = X.L.aba("renato");
  const prot = await pedir(a, "Consulta SQL de pedidos por situação, com total.");
  const r0 = await X.ponte.ciclo();
  await X.dev.iniciar(r0.emitidas[0].ordem); await X.dev.concluir(r0.emitidas[0].ordem, { semEntrega: true });
  const r = await X.ponte.ciclo();
  assert.equal(dm(r, prot).situacao, "em_decisao"); assert.match(dm(r, prot).motivo, /E-1/);
  assert.equal(r.emitidas.length, 0);
  assert.match((await joanaDisse(a, prot)).at(-1), /^A Joana vai avaliar e falar com você: .*E-1/);
});

test("P-07 dois pedidos para o mesmo especialista: o 2º espera (sem 2ª ordem ao D1) e segue quando o D1 entrega o 1º", async () => {
  const X = await lab(), a = X.L.aba("renato"), b = X.L.aba("func01");
  const p1 = await pedir(a, "Relatório semanal de entregas, total por agente.");
  const p2 = await pedir(b, "Consulta SQL com o total de demandas por projeto.");
  const r = await X.ponte.ciclo();
  assert.equal(r.emitidas.length, 1); assert.equal(r.emitidas[0].protocolo, p1);
  assert.match((await joanaDisse(b, p2)).at(-1), /^Na fila do Maestro: .*ocupado/);
  await X.dev.iniciar(r.emitidas[0].ordem); await X.dev.concluir(r.emitidas[0].ordem);
  const r2 = await X.ponte.ciclo();
  assert.deepEqual(r2.emitidas.map((e) => [e.protocolo, e.agente, e.tipo]).sort(), [[p1, "desenvolvedor-3", "auditar"], [p2, "dev1-claude", "executar"]].sort());
});

test("P-08 o Renato rejeita na PTS: o Maestro não encerra e leva à Joana como decisão", async () => {
  const X = await lab(), a = X.L.aba("renato");
  const prot = await pedir(a, "Relatório de entregas por semana com total por agente.");
  await X.ponte.ciclo(); const { r } = await executarEAuditar(X, prot);
  await X.pts.decidir(tarefaDe(r, prot), { decisao: "rejeitada" });
  const r2 = await X.ponte.ciclo();
  assert.equal(r2.decisoes[0]?.resultado, "rejeitar"); assert.equal(dm(r2, prot).situacao, "em_decisao");
  assert.ok(r2.impedimentos.some((i) => i.tipo === "decisao_renato"));
});

test("P-09 arquivo da ponte adulterado: falha fechada (sha256 do estado do D1), nada é emitido", async () => {
  const guardar = arquivoDividido();
  const X = await lab({ guardar }), a = X.L.aba("renato");
  await pedir(a, "Relatório semanal de entregas com total por agente.");
  await X.ponte.ciclo();
  const o = JSON.parse(guardar.texto), e = JSON.parse(o.maestro); e.estado.demandas[0].situacao = "encerrada"; o.maestro = JSON.stringify(e); guardar.gravar(JSON.stringify(o));
  const antes = (await ordens(X)).length;
  await assert.rejects(() => X.ponte.ciclo(), /adulterado/);
  assert.equal((await ordens(X)).length, antes);
});

test("P-10 pedido de tela (frontend): sem especialista habilitado no Registro real → nada emitido, motivo à pessoa", async () => {
  const X = await lab(), a = X.L.aba("renato");
  const prot = await pedir(a, "Quero mudar a cor do botão de enviar na tela do celular.");
  const r = await X.ponte.ciclo();
  assert.equal(r.novas[0].area, "frontend"); assert.equal(r.emitidas.length, 0);
  const msg = (await joanaDisse(a, prot)).at(-1);
  assert.match(msg, /Com essa especialidade: D7 \(canal inativo: Registro: situação proposto/); assert.match(msg, /D8 \(sem cadastro/);
});

test("P-11 FS-5/FS-6: entrega fora do ramo da ordem ou fora da ponta → em decisão (E-6/E-7), sem auditoria; o passo do D4 andaria, o conferido segura", async () => {
  const X = await lab(), a = X.L.aba("renato"), b = X.L.aba("func01", X.L.aparelho());
  const p1 = await pedir(a, "Relatório semanal de entregas com total por agente.");
  const r0 = await X.ponte.ciclo(); const o1 = r0.emitidas[0].ordem;
  await X.dev.iniciar(o1); await X.dev.concluir(o1, { ramo: "claude/ramo-qualquer" });
  const r = await X.ponte.ciclo();
  assert.equal(dm(r, p1).situacao, "em_decisao"); assert.match(dm(r, p1).motivo, /E-6/); assert.equal(r.emitidas.filter((e) => e.tipo === "auditar").length, 0);
  assert.equal(r.passos[p1].etapa, "entrega-fora-do-padrao"); assert.notEqual(r.passos[p1].passo_do_d4, "entrega-fora-do-padrao");
  // a conversa do D4 (V-1 ainda sem a V-1b) mostra "Entrega registrada" — o Maestro é quem segura
  assert.ok((await conversa(a, p1)).eventos.some((e) => e.tipo === "entrega"));
  const p2 = await pedir(b, "Consulta SQL com o total de pedidos por situação.");
  const r1 = await X.ponte.ciclo(); const o2 = r1.emitidas.find((e) => e.protocolo === p2).ordem;
  await X.dev.iniciar(o2); await X.dev.concluir(o2, { foraDaPonta: true });
  const r2 = await X.ponte.ciclo();
  assert.equal(dm(r2, p2).situacao, "em_decisao"); assert.match(dm(r2, p2).motivo, /E-7/);
});

test("P-12 o Maestro indica um executor que o PTS não aceita (D7 com autorização simulada): nada é emitido, a pessoa é avisada", async () => {
  const { AUTORIZACOES_DEMO } = await import("../laboratorio-maestro.mjs");
  const X = await lab({ simular: [...AUTORIZACOES_DEMO, ["desenvolvedor-7", "executor", ["executar", "informar"]]] }), a = X.L.aba("renato");
  const prot = await pedir(a, "Quero mudar a cor do botão de enviar na tela do celular.");
  const r = await X.ponte.ciclo();
  assert.equal(r.sugestoes[0]?.agente, "desenvolvedor-7"); assert.equal(r.emitidas.length, 0);
  assert.match(r.recusas[0].motivo, /executor deve ser um de/); assert.equal(dm(r, prot).situacao, "pendente");
});

test("P-13 RETOMADA: o processo cai logo depois de emitir a ordem (antes de salvar); outra ponte com o mesmo arquivo retoma sem 2ª ordem e conclui", async () => {
  const guardar = arquivoDividido();
  const X = await lab({ guardar }), a = X.L.aba("renato");
  const prot = await pedir(a, "Relatório semanal de entregas com total por agente.");
  const real = X.L.equipe.emitirOrdem;
  X.L.equipe.emitirOrdem = async (...args) => { await real(...args); throw new Error("queda simulada do processo"); };
  await assert.rejects(() => X.ponte.ciclo(), /queda simulada/);
  X.L.equipe.emitirOrdem = real;
  assert.equal((await ordens(X)).length, 1);
  const { laboratorioMaestro: lm } = await import("../laboratorio-maestro.mjs");
  const Y = await lm(X.L.banco, { guardar });
  const r = await Y.ponte.ciclo();
  assert.equal(r.emitidas.length, 0); assert.equal(r.retomadas.length, 1, JSON.stringify(r)); assert.equal((await ordens(X)).length, 1, "a retomada duplicou a ordem");
  assert.equal(r.novas.length, 0, "a demanda entrou de novo");
  const o = (await ordens(X))[0];
  await Y.dev.iniciar(o.codigo); const { commit } = await Y.dev.concluir(o.codigo);
  const r2 = await Y.ponte.ciclo(); const aud = r2.emitidas.find((e) => e.tipo === "auditar");
  await Y.dev.auditar(aud.ordem, "APROVADO", commit); await Y.ponte.ciclo();
  await Y.pts.decidir(o.tarefa);
  assert.equal(dm(await Y.ponte.ciclo(), prot).situacao, "encerrada");
  assert.equal((await ordens(X)).length, 2);
});

test("P-14 RETOMADA: queda logo depois do encaminhamento (tarefa criada, ordem não); a retomada reusa a MESMA tarefa e emite uma ordem só", async () => {
  const guardar = arquivoDividido();
  const X = await lab({ guardar }), a = X.L.aba("renato");
  const prot = await pedir(a, "Consulta SQL com o total de entregas por semana.");
  const real = X.L.equipe.encaminhar;
  X.L.equipe.encaminhar = async (...args) => { await real(...args); throw new Error("queda simulada do processo"); };
  await assert.rejects(() => X.ponte.ciclo(), /queda simulada/);
  X.L.equipe.encaminhar = real;
  const { laboratorioMaestro: lm } = await import("../laboratorio-maestro.mjs");
  const r = await (await lm(X.L.banco, { guardar })).ponte.ciclo();
  assert.equal(r.emitidas.length, 1);
  const tarefas = (await X.L.banco.sql("select tarefa from estudio_joana.encaminhamentos where protocolo = $1", [prot])).map((x) => x.tarefa);
  assert.equal(new Set(tarefas).size, 1, "a retomada criou outra tarefa"); assert.equal(tarefaDe(r, prot), tarefas[0]);
  assert.equal((await ordens(X)).length, 1);
  // a religação acontece ANTES do Maestro distribuir e fica registrada (não depende de o D4 responder "já encaminhado")
  assert.ok(r.retomadas.some((x) => x.protocolo === prot && x.tarefa === tarefas[0]), "retomada não religou a tarefa: " + JSON.stringify(r.retomadas));
});

test("P-15 duas demandas SIMULTÂNEAS em duas pontes ao mesmo tempo (D1 e D2 disponíveis): uma ordem por demanda, agentes diferentes, nada duplicado, as duas encerram", async () => {
  const { AUTORIZACOES_DEMO, laboratorioMaestro: lm } = await import("../laboratorio-maestro.mjs");
  const simular = [...AUTORIZACOES_DEMO, ["desenvolvedor-2", "executor", ["executar", "informar"]]];
  const guardar = arquivoDividido();
  const X = await lab({ simular, guardar }), Y = await lm(X.L.banco, { simular, guardar });
  const p1 = await pedir(X.L.aba("renato"), "Relatório semanal de entregas com total por agente.");
  const p2 = await pedir(X.L.aba("func01"), "Ajustar a regra de cálculo do prazo das tarefas atrasadas.");   // backend: D1 ou D2
  const [ra, rb] = await Promise.all([X.ponte.ciclo(), Y.ponte.ciclo(), X.ponte.ciclo()]);
  const os = await ordens(X);
  assert.equal(os.length, 2, JSON.stringify(os.map((o) => [o.para, o.tarefa])));
  assert.deepEqual(new Set(os.map((o) => o.para)), new Set(["dev1-claude", "desenvolvedor-2"]));
  assert.equal(new Set(os.map((o) => o.tarefa)).size, 2);
  const est = Y.ponte.estado();
  for (const p of [p1, p2]) {
    const d = est.demandas.find((x) => x.protocolo === p);
    const o = os.find((x) => x.tarefa === d.tarefa);
    await X.dev.iniciar(o.codigo); const { commit } = await X.dev.concluir(o.codigo);
    const r = await Promise.all([X.ponte.ciclo(), Y.ponte.ciclo()]);
    const aud = r.flatMap((x) => x.emitidas).find((e) => e.protocolo === p && e.tipo === "auditar");
    await X.dev.auditar(aud.ordem, "APROVADO", commit); await Y.ponte.ciclo();
    await X.pts.decidir(d.tarefa);
  }
  const fim = await Promise.all([X.ponte.ciclo(), Y.ponte.ciclo()]);
  assert.deepEqual([p1, p2].map((p) => dm(fim[1], p).situacao), ["encerrada", "encerrada"]);
  assert.equal((await ordens(X)).length, 4);   // 2 executar + 2 auditar
  const dup = (await X.L.banco.sql("select count(*)::int n from (select protocolo from estudio_joana.encaminhamentos group by 1 having count(distinct tarefa) > 1) x"))[0].n;
  assert.equal(dup, 0);
});

test("P-16 duas pontes SEM a trava (configuração errada) sobre o mesmo pedido: a conferência da Central antes de emitir ainda impede a 2ª ordem", async () => {
  const { laboratorioMaestro: lm } = await import("../laboratorio-maestro.mjs");
  let texto = null; const g1 = { ler: () => texto, gravar: (t) => { texto = t; } }, g2 = { ler: () => texto, gravar: (t) => { texto = t; } };   // sem trava
  const X = await lab({ guardar: g1 }), Y = await lm(X.L.banco, { guardar: g2 });
  await pedir(X.L.aba("renato"), "Relatório semanal de entregas com total por agente.");
  await X.ponte.ciclo();               // X encaminha e emite
  texto = null;                        // Y não viu o estado de X (arquivo perdido/atrasado): começa do zero
  // e a 1ª leitura do painel de Y chega atrasada (réplica/cache, sem a ordem de X): a religação não acha nada,
  // o Maestro propõe emitir — só a conferência da Central logo antes de emitir (leitura nova) segura
  let atrasada = true; const real = Y.ler.painel;
  Y.ler.painel = async () => { const p = await real(); if (atrasada) { atrasada = false; return { ...p, ordens: [] }; } return p; };
  const r = await Y.ponte.ciclo(); await Y.ponte.ciclo();
  assert.ok(r.retomadas.some((x) => x.motivo), "a conferência da Central não registrou a retomada: " + JSON.stringify(r.retomadas));
  const ex = (await ordens(X)).filter((o) => o.tipo === "executar");
  assert.equal(ex.length, 1, "duas ordens para o mesmo pedido: " + JSON.stringify(ex.map((o) => o.codigo)));
});

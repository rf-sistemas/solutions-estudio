// D8 · testes da ponte Estúdio × Joana × Maestro no laboratório (cada teste num banco NOVO, clonado do d8lab descartável).
// Lado da pessoa = a fila do D8 + o cliente e o adaptador do D4 (o mesmo caminho da tela); Joana = ferramentas MCP do D4; Maestro = D1 @82592d5.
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

test("P-01 caminho completo (passos 1–8): pedido → identificação → disponibilidade → Maestro → D1 → auditoria D3 → aprovação do Renato → encerrada", async () => {
  const X = await lab(), a = X.L.aba("renato");
  const prot = await pedir(a, "Quero um relatório semanal de entregas com total por agente.");
  const r1 = await X.ponte.ciclo();
  assert.deepEqual(r1.novas.map((x) => [x.protocolo, x.area]), [[prot, "sql"]]);
  assert.equal(r1.agentes.find((x) => x.id === "dev1-claude").estado, "disponivel");
  assert.equal(r1.emitidas.length, 1);
  const [o1] = await ordens(X);
  assert.equal(o1.para, "dev1-claude"); assert.equal(o1.tipo, "executar"); assert.match(o1.texto, /^\[finalidade: execucao\] /);   // a ordem PROPOSTA pelo Maestro, sem mudar
  assert.equal(o1.tarefa, dm(r1, prot).tarefa); assert.match(o1.tarefa, /^TSK-/);
  const { commit, aud, r } = await executarEAuditar(X, prot);
  assert.equal(dm(r, prot).situacao, "aprovada_pelo_auditor");
  assert.deepEqual((await ordens(X)).map((o) => [o.para, o.tipo]).sort(), [["desenvolvedor-3", "auditar"], ["dev1-claude", "executar"]]);
  // a conversa da pessoa: textos padronizados do D4 + avisos da ponte; nada cru (ENTREGA:/PARECER:) e nada ao Motor
  const c = await conversa(a, prot);
  assert.equal(c.situacao, "aprovado");
  assert.ok(!/ENTREGA:|PARECER:/.test(JSON.stringify(c.eventos)));
  await pedir(a, `APROVO ${commit.slice(0, 7)}`);
  const r2 = await X.ponte.ciclo();
  assert.equal(r2.decisoes.length, 1);
  assert.deepEqual({ ...dm(r2, prot).aprovacao, por: undefined, auditoria: undefined }, { ordem: aud, commit, por: undefined, auditoria: undefined });
  assert.equal(dm(r2, prot).situacao, "encerrada");
  const ditos = await joanaDisse(a, prot);
  assert.equal(ditos.length, 4, JSON.stringify(ditos));   // recebido, encaminhado, pronto para aprovação, encerrado
  assert.match(ditos[0], /identifiquei como demanda de sql/); assert.match(ditos[1], /encaminhou o seu pedido a D1/);
  assert.match(ditos[2], new RegExp(`APROVO ${commit.slice(0, 7)}`)); assert.match(ditos[3], /^Encerrado: aprovado pela auditoria/);
  assert.equal(await X.L.equipe.pedidosMotor(), 0);
  assert.equal(Number((await X.L.banco.sql("select count(*)::int n from estudio_joana.pedidos"))[0].n), 1, "a aprovação abriu outro pedido");
});

test("P-02 idempotência: repetir o ciclo em qualquer ponto não emite ordem nem repete aviso", async () => {
  const X = await lab(), a = X.L.aba("renato");
  const prot = await pedir(a, "Preciso de uma consulta SQL com o total de pedidos por projeto.");
  const conta = async () => [(await ordens(X)).length, (await joanaDisse(a, prot)).length];
  await X.ponte.ciclo(); const c1 = await conta(); await X.ponte.ciclo(); await X.ponte.ciclo();
  assert.deepEqual(await conta(), c1);
  const { commit } = await executarEAuditar(X, prot); const c2 = await conta(); await X.ponte.ciclo();
  assert.deepEqual(await conta(), c2);
  await pedir(a, `APROVO ${commit.slice(0, 7)}`); await X.ponte.ciclo(); const c3 = await conta();
  for (let i = 0; i < 3; i++) assert.equal(dm(await X.ponte.ciclo(), prot).situacao, "encerrada");
  assert.deepEqual(await conta(), c3);
  assert.equal(c3[0], 2);
});

test("P-03 cenário REAL (sem autorização simulada): ninguém tem prova de disponibilidade → nenhuma ordem, nenhuma tarefa; a pessoa é avisada. Com a autorização (simulada) o MESMO estado retoma sem duplicar", async () => {
  let arquivo = null; const guardar = { ler: () => arquivo, gravar: (t) => { arquivo = t; } };
  const X = await lab({ simular: null, guardar }), a = X.L.aba("renato");
  const prot = await pedir(a, "Quero um relatório mensal de custos por projeto.");
  const r = await X.ponte.ciclo();
  assert.deepEqual(r.disponiveis, []); assert.equal(r.emitidas.length, 0); assert.equal((await ordens(X)).length, 0);
  assert.equal(dm(r, prot).tarefa, prot, "criou tarefa PTS sem ninguém disponível");
  const est = Object.fromEntries(r.agentes.map((x) => [x.dev, x.estado]));
  assert.equal(est.D1, "canal_inativo"); assert.equal(est.D3, "canal_inativo"); assert.equal(est.D2, "canal_inativo");
  assert.equal(est.D4, "sem_cadastro"); assert.equal(est.D8, "sem_cadastro");
  const ditos = await joanaDisse(a, prot);
  assert.match(ditos.at(-1), /^Ainda não há desenvolvedor habilitado e disponível para sql/); assert.match(ditos.at(-1), /D1/);
  // mesma ponte (mesmo arquivo), agora com a autorização SIMULADA do D1 e do D3
  const { laboratorioMaestro: lm } = await import("../laboratorio-maestro.mjs");
  const Y = await lm(X.L.banco, { guardar });
  const r2 = await Y.ponte.ciclo();
  assert.equal(r2.novas.length, 0, "a mesma demanda entrou de novo"); assert.equal(r2.emitidas.length, 1); assert.equal(r2.emitidas[0].agente, "dev1-claude");
  assert.equal((await ordens(X)).length, 1);
});

test("P-04 auditoria pede CORRIGIR: o Maestro devolve ao autor (D1), nova entrega, 2ª auditoria; aprovação de versão antiga é recusada; a nova encerra", async () => {
  const X = await lab(), a = X.L.aba("renato");
  const prot = await pedir(a, "Relatório semanal de entregas por agente, semana fechada.");
  await X.ponte.ciclo();
  const { commit: c1, r } = await executarEAuditar(X, prot, "CORRIGIR");
  assert.equal(dm(r, prot).situacao, "em_correcao");
  const cor = r.emitidas.find((e) => e.protocolo === prot && e.tipo === "executar");
  assert.ok(cor, "o Maestro não emitiu a correção"); assert.equal(cor.agente, "dev1-claude"); assert.match(cor.demanda, /-COR1$/);
  assert.ok((await conversa(a, prot)).eventos.some((e) => e.tipo === "correcao_solicitada" && e.autor === "revisor"), "a conversa não mostrou o pedido de correção da auditoria");
  const { commit: c2, r: r2 } = await executarEAuditar(X, prot);
  assert.notEqual(c1, c2); assert.equal(dm(r2, prot).situacao, "aprovada_pelo_auditor"); assert.equal(dm(r2, prot).aprovacao.commit, c2);
  await pedir(a, `APROVO ${c1.slice(0, 7)}`);
  const r3 = await X.ponte.ciclo();
  assert.equal(dm(r3, prot).situacao, "aprovada_pelo_auditor"); assert.ok(X.registro.some((x) => x.tipo === "decisao_recusada" && /não é a aprovada/.test(x.motivo)));
  await pedir(a, `APROVO ${c2.slice(0, 7)}`);
  assert.equal(dm(await X.ponte.ciclo(), prot).situacao, "encerrada");
});

test("P-05 decisão só do Renato, só no formato e só na conversa do pedido: texto livre, outra pessoa e outro aparelho não aprovam", async () => {
  const X = await lab();
  // (a) pedido de um funcionário: aprovado pela auditoria, mas o "APROVO" dele não vale (a decisão final é do Renato)
  const f = X.L.aba("func02"); const pf = await pedir(f, "Preciso de uma tabela com o total de horas por projeto.");
  await X.ponte.ciclo(); const { commit: cf } = await executarEAuditar(X, pf);
  await pedir(f, `APROVO ${cf.slice(0, 7)}`);
  assert.equal(dm(await X.ponte.ciclo(), pf).situacao, "aprovada_pelo_auditor");
  assert.ok(X.registro.some((x) => x.tipo === "decisao_recusada" && x.motivo === "o solicitante não é o Renato"));
  // (b) Renato: texto livre não é decisão
  const a = X.L.aba("renato"); const pr = await pedir(a, "Relatório de pedidos atrasados por projeto, com totais.");
  await X.ponte.ciclo(); const { commit } = await executarEAuditar(X, pr);
  await pedir(a, "Ficou ótimo, pode aprovar.");
  assert.equal(dm(await X.ponte.ciclo(), pr).situacao, "aprovada_pelo_auditor");
  // (c) "APROVO" de outro aparelho abre pedido novo: não vira demanda nem decisão, e a pessoa é avisada
  const b = X.L.aba("renato", X.L.aparelho());
  const novo = await pedir(b, `APROVO ${commit.slice(0, 7)}`);
  assert.notEqual(novo, pr);
  const r = await X.ponte.ciclo();
  assert.equal(dm(r, pr).situacao, "aprovada_pelo_auditor"); assert.equal(r.demandas.some((d) => d.protocolo === novo), false);
  assert.match((await joanaDisse(b, novo)).at(-1), /não vale como aprovação/);
});

test("P-06 conclusão sem a linha ENTREGA: o Maestro deixa em decisão (E-1), não abre auditoria; a pessoa é avisada", async () => {
  const X = await lab(), a = X.L.aba("renato");
  const prot = await pedir(a, "Consulta SQL de pedidos por situação, com total.");
  const r0 = await X.ponte.ciclo();
  await X.dev.iniciar(r0.emitidas[0].ordem); await X.dev.concluir(r0.emitidas[0].ordem, { semEntrega: true });
  const r = await X.ponte.ciclo();
  assert.equal(dm(r, prot).situacao, "em_decisao"); assert.match(dm(r, prot).motivo, /E-1/);
  assert.equal(r.emitidas.length, 0); assert.ok(r.impedimentos.some((i) => i.tipo === "conclusao_sem_entrega"));
  assert.match((await joanaDisse(a, prot)).at(-1), /^A Joana vai avaliar e falar com você: .*E-1/);
});

test("P-07 dois pedidos para o mesmo especialista: o 2º espera na fila (sem 2ª ordem ao D1) e segue quando o D1 entrega o 1º", async () => {
  const X = await lab(), a = X.L.aba("renato"), b = X.L.aba("func01");
  const p1 = await pedir(a, "Relatório semanal de entregas, total por agente.");
  const p2 = await pedir(b, "Consulta SQL com o total de demandas por projeto.");
  const r = await X.ponte.ciclo();
  assert.equal(r.emitidas.length, 1); assert.equal(r.emitidas[0].protocolo, p1);
  assert.equal(dm(r, p2).situacao, "pendente"); assert.match((await joanaDisse(b, p2)).at(-1), /^Na fila do Maestro: .*ocupado/);
  await X.dev.iniciar(r.emitidas[0].ordem); await X.dev.concluir(r.emitidas[0].ordem);
  const r2 = await X.ponte.ciclo();
  assert.deepEqual(r2.emitidas.map((e) => [e.protocolo, e.agente, e.tipo]).sort(), [[p1, "desenvolvedor-3", "auditar"], [p2, "dev1-claude", "executar"]].sort());
  assert.notEqual(dm(r2, p1).tarefa, dm(r2, p2).tarefa);
});

test("P-08 o Renato pede correção (botão do D4) em vez de aprovar: o Maestro não encerra e leva à Joana como decisão", async () => {
  const X = await lab(), a = X.L.aba("renato");
  const prot = await pedir(a, "Relatório de entregas por semana com total por agente.");
  await X.ponte.ciclo(); await executarEAuditar(X, prot);
  const corr = { protocolo: prot, texto: "O total precisa separar por projeto." };
  a.fila.enfileirar(a.u, "pedirCorrecaoJoana", corr); await a.fila.esvaziar(a.u);
  const r = await X.ponte.ciclo();
  assert.equal(r.decisoes[0]?.resultado, "rejeitar"); assert.equal(dm(r, prot).situacao, "em_decisao");
  assert.ok(r.impedimentos.some((i) => i.tipo === "decisao_renato"));
});

test("P-09 arquivo da ponte adulterado: falha fechada (sha256 do estado do D1), nada é emitido", async () => {
  let arquivo = null; const guardar = { ler: () => arquivo, gravar: (t) => { arquivo = t; } };
  const X = await lab({ guardar }), a = X.L.aba("renato");
  await pedir(a, "Relatório semanal de entregas com total por agente.");
  await X.ponte.ciclo();
  const o = JSON.parse(arquivo), e = JSON.parse(o.maestro); e.estado.demandas[0].situacao = "encerrada"; o.maestro = JSON.stringify(e); arquivo = JSON.stringify(o);
  const antes = (await ordens(X)).length;
  await assert.rejects(() => X.ponte.ciclo(), /adulterado/);
  assert.equal((await ordens(X)).length, antes);
});

test("P-10 pedido de tela (frontend): sem especialista habilitado no Registro real (D7 proposto, D8 sem cadastro) → nada emitido, motivo à pessoa", async () => {
  const X = await lab(), a = X.L.aba("renato");
  const prot = await pedir(a, "Quero mudar a cor do botão de enviar na tela do celular.");
  const r = await X.ponte.ciclo();
  assert.equal(r.novas[0].area, "frontend"); assert.equal(r.emitidas.length, 0);
  const msg = (await joanaDisse(a, prot)).at(-1);
  assert.match(msg, /^Ainda não há desenvolvedor habilitado e disponível para frontend/);
  assert.match(msg, /Com essa especialidade: D7 \(canal inativo: Registro: situação proposto/); assert.match(msg, /D8 \(sem cadastro/);
});

test("P-11 APROVO escrito ANTES do aviso de aprovação (ao ver a entrega na conversa) não vale: a decisão é sobre o que a auditoria aprovou", async () => {
  const X = await lab(), a = X.L.aba("renato");
  const prot = await pedir(a, "Relatório de entregas por agente com total semanal.");
  const r0 = await X.ponte.ciclo();
  await X.dev.iniciar(r0.emitidas[0].ordem); const { commit } = await X.dev.concluir(r0.emitidas[0].ordem);
  await pedir(a, `APROVO ${commit.slice(0, 7)}`);   // a conversa já mostra "Entrega registrada (versão …)"
  const r1 = await X.ponte.ciclo(); const aud = r1.emitidas.find((e) => e.tipo === "auditar");
  await X.dev.auditar(aud.ordem, "APROVADO", commit);
  await X.ponte.ciclo();   // aviso "pronto para a sua aprovação"
  const r = await X.ponte.ciclo();
  assert.equal(r.decisoes.length, 0); assert.equal(r.demandas.find((d) => d.protocolo === prot).situacao, "aprovada_pelo_auditor");
});

test("P-12 o Maestro indica um executor que o PTS não aceita (D7, com autorização simulada): nada é emitido, a demanda segue pendente e a pessoa é avisada", async () => {
  const { AUTORIZACOES_DEMO } = await import("../laboratorio-maestro.mjs");
  const X = await lab({ simular: [...AUTORIZACOES_DEMO, ["desenvolvedor-7", "executor", ["executar", "informar"]]] }), a = X.L.aba("renato");
  const prot = await pedir(a, "Quero mudar a cor do botão de enviar na tela do celular.");
  const r = await X.ponte.ciclo();
  assert.equal(r.sugestoes[0]?.agente, "desenvolvedor-7"); assert.equal(r.emitidas.length, 0); assert.equal((await ordens(X)).length, 0);
  assert.match(r.recusas[0].motivo, /executor deve ser um de/); assert.equal(dm(r, prot).situacao, "pendente");
  assert.match((await joanaDisse(a, prot)).at(-1), /indicou D7, mas o encaminhamento foi recusado/);
});

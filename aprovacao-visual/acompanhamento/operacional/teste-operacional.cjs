// estado_operacional (D1, d4497e6) no monitoramento. Uso: node --test aprovacao-visual/acompanhamento/operacional/teste-operacional.cjs
// Só dados fictícios. O documento segue campo a campo a projeção de operacional-joana/sql/joana_operacional.sql.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const C = require("../acompanhamento-core.js"), O = require("./estado-operacional.js"), BASE = require("../teste/exemplo-ficticio.js");
const F = require("./exemplo-operacional.js");
const H = F.H, clone = (x) => JSON.parse(JSON.stringify(x));
const dev = (r, ap) => r.desenvolvedores.find((d) => d.apelido === ap);
const monta = (doc, mais = {}) => C.montar({ agora: F.AGORA, central: O.juntar(mais.central || F.central(), doc, null).central, resumo: mais.resumo || F.resumo(), operacional: doc, ...mais.extra });

test("O-01 sem o documento, nada muda: mesmo resultado de antes, sem campo novo no resumo da Joana", () => {
  const e = clone(BASE), a = C.montar(e), b = C.montar({ ...e, operacional: null }), c = C.montar({ ...e, operacional: { v: "OUTRO/9", agentes: [] } });
  assert.deepEqual(a, b); assert.deepEqual(a, c);
  assert.equal(dev(a, "D1").monitor.novaOrdem, null); assert.equal(a.resumo.operacional, null);
  assert.ok(!("novaOrdem" in C.resumoParaJoana(a).desenvolvedores[0])); assert.doesNotMatch(C.resumoParaJoana(a).texto, /Nova ordem/);
});

test("O-02 pode_emitir_agora = true e nada aberto: 🔵 disponível por afirmação da Central, mesmo com o registro do agente desligado", () => {
  const r = monta(F.doc()), d = dev(r, "D3");
  assert.equal(d.monitor.situacao.chave, "disponivel"); assert.match(d.monitor.situacao.provas[0], /^Central \(estado_operacional\): pode receber ordem agora/);
  assert.equal(d.monitor.novaOrdem.chave, "pode"); assert.equal(d.disponibilidade.chave, "disponivel");
  assert.equal(d.monitor.situacao.provaEm, H(3), "a evidência é a última conclusão própria, estável entre leituras");
  assert.deepEqual(r.resumo.operacional.podem, ["D3"]); assert.match(C.resumoParaJoana(r).texto, /Nova ordem: pode agora/);
});

test("O-03 a Central segura (cota, intervalo, sem janela): 🟡 com o motivo dela, nunca 🔵", () => {
  for (const motivo of ["quantidade autorizada na janela já usada (2 de 2)", "intervalo do canal até 12:10 (Bahia)", "sem janela aberta"]) {
    const x = F.doc(); Object.assign(x.agentes.find((a) => a.agente === "desenvolvedor-3"), { pode_emitir_agora: false, motivo });
    const d = dev(monta(x), "D3"); assert.equal(d.monitor.situacao.chave, "aguardando"); assert.equal(d.monitor.motivo.texto, motivo); assert.equal(d.disponibilidade.chave, "indisponivel");
  }
});

test("O-04 bloqueio pela política: 🔴 com o motivo da Central, mesmo que a ordem impedida já tenha vencido", () => {
  const d = dev(monta(F.doc()), "D2");
  assert.equal(d.monitor.situacao.chave, "impedido"); assert.match(d.monitor.motivo.texto, /bloqueado pela política/); assert.equal(d.monitor.motivo.em, H(100));
  assert.equal(d.impedimentos.length, 0); assert.equal(d.impedimentosVencidos[0].evidencia.regra, "V4");
});

test("O-05 em curso: 🟢 só com registro do próprio desenvolvedor; acionada sem recebimento é 🟡", () => {
  const a = dev(monta(F.doc()), "D1"); assert.equal(a.monitor.situacao.chave, "trabalhando"); assert.equal(a.monitor.atual.ordem, "ORD-FICT-OP1"); assert.equal(a.monitor.novaOrdem.chave, "nao");
  const x = F.doc(), o = x.ordens_abertas.find((y) => y.codigo === "ORD-FICT-OP1"); o.estado = "acionada"; o.ultima_fase = { fase: "acionamento", em: H(0.2), por: "central" };
  x.novidades.fases = x.novidades.fases.filter((f) => f.codigo !== "ORD-FICT-OP1" || !["recebida", "execucao"].includes(f.fase));
  const b = dev(monta(x), "D1"); assert.equal(b.monitor.situacao.chave, "aguardando"); assert.match(b.monitor.motivo.texto, /ORD-FICT-OP1 acionada, ainda sem recebimento/);
});

test("O-06 ordens vencidas não contam como trabalho, atribuição nem conflito; dentro do prazo contam", () => {
  const r = monta(F.doc()), d = dev(r, "D3");
  assert.equal(d.ordens.pendentes, 0); assert.equal(d.ordens.vencidas, 1); assert.equal(d.monitor.demandasAtribuidas.length, 0); assert.equal(r.conflitos.length, 0);
  assert.match(d.monitor.dicas.join(" "), /1 ordem\(ns\) emitida\(s\) passaram do prazo/);
  const x = F.doc(); x.ordens_abertas.find((y) => y.codigo === "ORD-FICT-OP3").vencida = false;
  const e = dev(monta(x), "D3"); assert.equal(e.monitor.situacao.chave, "aguardando"); assert.match(e.monitor.motivo.texto, /1 ordem\(ns\) dentro do prazo/);
});

test("O-07 impedimento de ordem ainda no prazo continua atual (o tempo, sozinho, não vence impedimento)", () => {
  const x = F.doc(), c = F.central(); const a = x.agentes.find((y) => y.agente === "desenvolvedor-3"); assert.equal(a.pode_emitir_agora, true);
  c.ordens.push(F.ordem("ORD-FICT-OP9", "desenvolvedor-3", "impedida", 30, [["impedimento", 29, "d3-hml", "falta acesso fictício"]]));
  x.ordens_abertas.push(F.aberta("ORD-FICT-OP9", "desenvolvedor-3", "impedida", 30, false, ["impedimento", 29, "d3-hml"]));
  const d = dev(monta(x, { central: c }), "D3"); assert.equal(d.monitor.situacao.chave, "impedido"); assert.equal(d.impedimentos[0].motivo, "falta acesso fictício");
});

test("O-08 D4 a D8: o documento não os cobre, e o painel diz isso; nada de disponível nem parado", () => {
  const r = monta(F.doc(), { extra: { repositorio: [{ repo: "x/y", ramo: "claude/d5-exemplo", sha: "abcdef1", em: H(0.1) }] } });
  for (const ap of ["D4", "D5", "D6", "D7", "D8"]) { const d = dev(r, ap); assert.equal(d.monitor.novaOrdem.chave, "fora"); assert.equal(d.monitor.situacao.chave, "sem_info"); assert.equal(d.naCentral, false); }
  assert.deepEqual(r.resumo.operacional.fora, ["D4", "D5", "D6", "D7", "D8"]); assert.equal(dev(r, "D5").monitor.ultimaAtualizacao.fonte, "repositório");
});

test("O-09 leitura vencida (mais de 15 min) não decide nada e é dita como vencida", () => {
  const x = F.doc(); x.lido_em = H(16 / 60); const d = dev(monta(x), "D3");
  assert.equal(d.monitor.novaOrdem.chave, "antiga"); assert.notEqual(d.monitor.situacao.chave, "disponivel");
  const y = F.doc(); y.lido_em = H(14 / 60); assert.equal(dev(monta(y), "D3").monitor.novaOrdem.chave, "pode");
});

test("O-10 entrega aguardando aprovação continua 🟡, com a dica de que a Central aceita nova ordem", () => {
  const s = F.resumo(); s.tarefas.push({ id: "TSK-FICT-E", estado: "aguardando_aprovacao", executor: "desenvolvedor-3", titulo: "Entrega fictícia" });
  const d = dev(monta(F.doc(), { resumo: s }), "D3"); assert.equal(d.monitor.situacao.chave, "aguardando"); assert.equal(d.monitor.motivo.tipo, "aprovacao"); assert.match(d.monitor.dicas.join(" "), /aceita uma nova ordem/);
});

test("O-11 junção: fase nova entra uma vez, ordem nova aparece, conclusão fecha a ordem com a linha de entrega; a entrada não é alterada", () => {
  const c = F.central(), antes = clone(c), x = F.doc();
  const j1 = O.juntar(c, x, null), j2 = O.juntar(j1.central, x, x);
  assert.deepEqual(c, antes); assert.deepEqual(j2.central, j1.central, "repetir a mesma leitura (folga do cursor) não duplica"); assert.deepEqual(j2.rever, []);
  const op1 = j1.central.ordens.find((o) => o.codigo === "ORD-FICT-OP1"); assert.equal(op1.texto, "finalidade: tela nova ficticia"); assert.equal(op1.atividade.length, 4);
  const y = F.doc(); y.ordens_abertas = y.ordens_abertas.filter((o) => o.codigo !== "ORD-FICT-OP1");
  y.novidades.fases = [{ codigo: "ORD-FICT-OP1", para: "dev1-claude", tarefa: "TSK-FICT-ALFA", fase: "conclusao", por: "dev1-claude", em: H(0.01), detalhe: "pronto" }];
  y.novidades.entregas_confirmadas = [{ codigo: "ORD-FICT-OP1", para: "dev1-claude", tarefa: "TSK-FICT-ALFA", tipo: "executar", em: H(0.01), finalidade: "tela-nova-ficticia", entrega: { repo: "exemplo/ficticio", ramo: "entrega/x", commit: "a".repeat(40) } }];
  const soFase = O.juntar(j1.central, { ...y, novidades: { ...y.novidades, entregas_confirmadas: [] } }, x);
  assert.deepEqual([soFase.rever, soFase.central.ordens.find((o) => o.codigo === "ORD-FICT-OP1").estado], [[], "concluida"], "a fase de conclusão basta para fechar");
  const j3 = O.juntar(j1.central, y, x); assert.deepEqual(j3.rever, []);
  const r = C.montar({ agora: F.AGORA, central: j3.central, resumo: F.resumo(), operacional: y }); assert.equal(dev(r, "D1").monitor.ultimaEntrega.entrega.ramo, "entrega/x"); assert.notEqual(dev(r, "D1").monitor.situacao.chave, "trabalhando");
});

test("O-12 junção: quando o documento não basta, pede a leitura completa e diz por quê", () => {
  const x = F.doc(), c = O.juntar(F.central(), x, null).central;
  const semFase = clone(x); semFase.ordens_abertas = semFase.ordens_abertas.filter((o) => o.codigo !== "ORD-FICT-OP3"); assert.match(O.juntar(c, semFase, x).rever[0], /ORD-FICT-OP3 saiu da lista/);
  const dec = clone(x); dec.decisoes_pendentes = [{ id: 7 }]; assert.match(O.juntar(c, dec, x).rever[0], /decisões/);
  const teto = clone(x); teto.novidades.fases = Array.from({ length: 80 }, (_, i) => ({ codigo: "ORD-FICT-OP1", para: "dev1-claude", fase: "execucao", por: "dev1-claude", em: H(0.05 + i / 1000) })); assert.match(O.juntar(c, teto, x).rever[0], /teto/);
  const cheia = clone(semFase); while (cheia.ordens_abertas.length < 40) cheia.ordens_abertas.push(F.aberta("ORD-FICT-Z" + cheia.ordens_abertas.length, "dev1-claude", "pendente", 3, true, ["emitida", 3, "joana"]));
  assert.deepEqual(O.juntar(c, cheia, x).rever, [], "lista cheia não prova que a ordem saiu");
  assert.throws(() => O.juntar(c, { v: "OUTRO" }, null), /formato não reconhecido/);
});

test("O-13 o cursor volta com 60 s de folga; canais e alertas acompanham o documento", () => {
  assert.equal(O.proximoDesde({ cursor: "2027-01-10T15:00:00Z" }), "2027-01-10T14:59:00.000Z");
  const x = F.doc(); x.agentes.find((a) => a.agente === "desenvolvedor-3").canal.ativo = false; x.alertas_24h = [{ tipo: "sem_recebida", agente: "dev1-claude", em: H(1), detalhe: "x" }];
  const c = O.juntar(O.juntar(F.central(), x, null).central, x, x).central; assert.equal(c.canais.find((k) => k.agente === "desenvolvedor-3").ativo, false); assert.equal(c.alertas.length, 1);
});

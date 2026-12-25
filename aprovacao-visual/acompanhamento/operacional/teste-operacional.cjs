// estado_operacional (D1, e8b99c1) no monitoramento. Uso: node --test aprovacao-visual/acompanhamento/operacional/teste-operacional.cjs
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

test("O-04 bloqueio pela política: 🔴 com o motivo da Central, e a validade vencida da ordem não encerra o impedimento", () => {
  const d = dev(monta(F.doc()), "D2");
  assert.equal(d.monitor.situacao.chave, "impedido"); assert.match(d.monitor.motivo.texto, /bloqueado pela política/); assert.equal(d.monitor.motivo.em, H(100));
  assert.equal(d.impedimentosVencidos.length, 0); assert.equal(d.impedimentos.length, 1);
  const f = d.impedimentos[0].fatos; assert.deepEqual([f.validade.chave, f.impedimento.chave, f.acionamento.chave, f.acionamento.outraFinalidade], ["vencida", "aberto", "ocupada", false]);
  const x = F.doc(), c = F.central(); x.ordens_abertas = x.ordens_abertas.filter((o) => o.codigo !== "ORD-FICT-OP2"); c.ordens = c.ordens.filter((o) => o.codigo !== "ORD-FICT-OP2");
  assert.equal(dev(monta(x, { central: c }), "D2").monitor.situacao.chave, "impedido", "o bloqueio vale mesmo sem ordem impedida");
});

test("O-05 em curso: 🟢 só com registro do próprio desenvolvedor; acionada sem recebimento é 🟡", () => {
  const a = dev(monta(F.doc()), "D1"); assert.equal(a.monitor.situacao.chave, "trabalhando"); assert.equal(a.monitor.atual.ordem, "ORD-FICT-OP1"); assert.equal(a.monitor.novaOrdem.chave, "nao");
  const x = F.doc(), o = x.ordens_abertas.find((y) => y.codigo === "ORD-FICT-OP1"); o.estado = "acionada"; o.ultima_fase = { fase: "acionamento", em: H(0.2), por: "central" };
  x.novidades.fases = x.novidades.fases.filter((f) => f.codigo !== "ORD-FICT-OP1" || !["recebida", "execucao"].includes(f.fase));
  const b = dev(monta(x), "D1"); assert.equal(b.monitor.situacao.chave, "aguardando"); assert.match(b.monitor.motivo.texto, /ORD-FICT-OP1 acionada, ainda sem recebimento/);
});

test("O-06 ordens vencidas sem ninguém receber não contam como trabalho, atribuição nem conflito; dentro do prazo contam", () => {
  const r = monta(F.doc()), d = dev(r, "D3");
  assert.equal(d.ordens.pendentes, 0); assert.equal(d.ordens.vencidas, 1); assert.equal(d.monitor.demandasAtribuidas.length, 0);
  assert.match(d.monitor.dicas.join(" "), /1 ordem\(ns\) emitida\(s\) passaram do prazo[\s\S]*não quer dizer que o desenvolvedor esteja liberado/);
  assert.deepEqual(r.conflitos.map((c) => c.desenvolvedores), [["D1", "D2"]], "a ordem impedida do D2, mesmo vencida, continua atribuída a ele");
  const x = F.doc(); x.ordens_abertas.find((y) => y.codigo === "ORD-FICT-OP3").vencida = false;
  const e = dev(monta(x), "D3"); assert.equal(e.monitor.situacao.chave, "aguardando"); assert.match(e.monitor.motivo.texto, /1 ordem\(ns\) dentro do prazo/);
});

test("O-07 impedimento de ordem no prazo continua atual e listado; geral é só o que a Central ou a sessão manual dizem do desenvolvedor", () => {
  const x = F.doc(), c = F.central(); const a = x.agentes.find((y) => y.agente === "desenvolvedor-3"); assert.equal(a.pode_emitir_agora, true);
  c.ordens.push(F.ordem("ORD-FICT-OP9", "desenvolvedor-3", "impedida", 30, [["impedimento", 29, "d3-hml", "falta acesso fictício"]]));
  x.ordens_abertas.push(F.aberta("ORD-FICT-OP9", "desenvolvedor-3", "impedida", 30, false, ["impedimento", 29, "d3-hml"]));
  const d = dev(monta(x, { central: c }), "D3"); assert.equal(d.monitor.situacao.chave, "disponivel"); assert.equal(d.impedimentos[0].motivo, "falta acesso fictício");
  a.pode_emitir_agora = false; a.motivo = "sem janela aberta"; const e = dev(monta(x, { central: c }), "D3"); assert.equal(e.monitor.situacao.chave, "aguardando"); assert.equal(e.monitor.motivo.texto, "sem janela aberta");
  assert.equal(dev(C.montar({ agora: F.AGORA, central: c, resumo: F.resumo() }), "D3").monitor.situacao.chave, "impedido", "sem a resposta da Central, tudo como antes");
  a.pode_emitir_agora = true; const sessoes = [{ dev: "D3", sessao_id: "manual-d3-ficticia", tipo: "inicio", em: H(2), texto: "t" }, { dev: "D3", sessao_id: "manual-d3-ficticia", tipo: "impedimento", em: H(1), texto: "parado por acesso" }].map((y) => ({ formato: "SESSAO-MANUAL/1", ...y }));
  assert.equal(dev(monta(x, { central: c, extra: { sessoes } }), "D3").monitor.situacao.chave, "impedido", "sessão manual impedida vale para o desenvolvedor");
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

test("O-10 entrega aguardando aprovação não esconde a disponibilidade confirmada pela Central; sem a confirmação, 🟡", () => {
  const s = F.resumo(); s.tarefas.push({ id: "TSK-FICT-E", estado: "aguardando_aprovacao", executor: "desenvolvedor-3", titulo: "Entrega fictícia" });
  const d = dev(monta(F.doc(), { resumo: s }), "D3"); assert.equal(d.monitor.situacao.chave, "disponivel"); assert.equal(d.monitor.motivo.tipo, "aprovacao"); assert.match(d.monitor.motivo.texto, /1 entrega aguardando aprovação/);
  const x = F.doc(); x.agentes.find((a) => a.agente === "desenvolvedor-3").pode_emitir_agora = false; assert.equal(dev(monta(x, { resumo: s }), "D3").monitor.situacao.chave, "aguardando");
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
  assert.throws(() => O.juntar(c, { v: "OUTRO" }, null), /formato não reconhecido/);
});

test("O-13 canais e alertas acompanham o documento", () => {
  const x = F.doc(); x.agentes.find((a) => a.agente === "desenvolvedor-3").canal.ativo = false; x.alertas_24h = [{ tipo: "sem_recebida", agente: "dev1-claude", em: H(1), detalhe: "x" }];
  const c = O.juntar(O.juntar(F.central(), x, null).central, x, x).central; assert.equal(c.canais.find((k) => k.agente === "desenvolvedor-3").ativo, false); assert.equal(c.alertas.length, 1);
});

/* ---- 25/12, correção pedida pelo Renato: validade, impedimento e novo acionamento são três respostas separadas ---- */
const impedida = (vencida, motivo = "falta acesso fictício", por = "d3-hml", ocupa = true) => {
  const x = F.doc(), c = F.central();
  c.ordens.push(F.ordem("ORD-FICT-OP9", "desenvolvedor-3", "impedida", 30, [["impedimento", 29, por, motivo]], "TSK-FICT-BETA"));
  x.ordens_abertas.push(F.aberta("ORD-FICT-OP9", "desenvolvedor-3", "impedida", 30, vencida, ["impedimento", 29, por], null, "TSK-FICT-BETA"));
  x.tarefas = [{ id: "TSK-FICT-BETA", chaves_ocupadas: ocupa === null ? null : ocupa ? [{ codigo: "ORD-FICT-OP9", para: "desenvolvedor-3", finalidade: "auditar", situacao: "impedida" }] : [] }];
  return { x, c };
};

test("O-14 impedimento de uma finalidade não é geral: com a Central confirmando, 🔵 para outras atividades, com o impedimento à vista", () => {
  const { x, c } = impedida(true), r = monta(x, { central: c }), d = dev(r, "D3"), f = d.impedimentos[0].fatos;
  assert.equal(d.monitor.situacao.chave, "disponivel"); assert.equal(d.monitor.situacao.sub, "para outras finalidades"); assert.notEqual((d.atividade || {}).tipo, "impedida", "a ordem impedida não é a atividade atual"); assert.equal(d.impedimentosVencidos.length, 0);
  assert.equal(d.monitor.motivo.tipo, "impedimento"); assert.match(d.monitor.motivo.texto, /só na finalidade da ordem ORD-FICT-OP9: falta acesso fictício/); assert.equal(d.impedimentos.length, 1);
  assert.equal(d.estado.rotulo, "1 ordem impedida"); assert.match(d.estado.explicacao, /não para o desenvolvedor/);
  assert.deepEqual([f.validade.chave, f.impedimento.chave, f.acionamento.chave, f.acionamento.outraFinalidade], ["vencida", "aberto", "ocupada", true]);
  assert.match(f.validade.texto, /^vencida em \d/); assert.match(f.acionamento.texto, /mesma finalidade só depois da baixa[\s\S]*outra finalidade pode agora/);
  assert.equal(d.monitor.novaOrdem.chave, "pode"); assert.match(d.monitor.novaOrdem.texto, /só para outra finalidade: ORD-FICT-OP9 ainda impedida$/); assert.deepEqual(d.monitor.novaOrdem.ocupadas, ["ORD-FICT-OP9"]);
  assert.ok(d.monitor.demandasAtribuidas.some((a) => a.chave === "tarefa:TSK-FICT-BETA"), "continua atribuída");
  assert.match(d.impedimentos[0].nota, /Validade: vencida[\s\S]*Impedimento: em aberto[\s\S]*Novo acionamento: /);
});

test("O-15 as três respostas não dependem uma da outra: no prazo, sem informação de validade e sem resposta da Central", () => {
  const a = impedida(false), f = dev(monta(a.x, { central: a.c }), "D3").impedimentos[0].fatos; assert.deepEqual([f.validade.chave, f.impedimento.chave], ["no_prazo", "aberto"]);
  const b = impedida(true); b.x.ordens_abertas.pop(); b.x.ordens_abertas_resumo.ha_mais = true; b.x.ordens_abertas = b.x.ordens_abertas.slice(0, 1); delete b.x.agentes.find((y) => y.agente === "desenvolvedor-3").pode_emitir_agora;
  const d = dev(monta(b.x, { central: b.c }), "D3"), g = d.impedimentos[0].fatos;
  assert.deepEqual([g.validade.texto, g.impedimento.chave, g.acionamento.outraFinalidade], ["não informada", "aberto", null]); assert.match(g.acionamento.texto, /outra finalidade: não informado/); assert.equal(d.monitor.situacao.chave, "aguardando", "sem a confirmação da Central, não é disponível");
});

test("O-16 causa encerrada com evidência, sem baixa na Central: disponível para outras; a finalidade segue ocupada", () => {
  const { x, c } = impedida(true), s = F.resumo(); s.tarefas.push({ id: "TSK-FICT-BETA", estado: "concluida", titulo: "Tarefa fictícia" });
  const d = dev(monta(x, { central: c, resumo: s }), "D3"), i = d.impedimentosVencidos[0];
  assert.deepEqual([i.evidencia.regra, i.fatos.validade.chave, i.fatos.impedimento.chave, i.fatos.acionamento.chave], ["V1", "vencida", "causa_encerrada", "ocupada"]);
  assert.equal(d.monitor.situacao.chave, "disponivel"); assert.deepEqual(d.monitor.novaOrdem.ocupadas, ["ORD-FICT-OP9"]); assert.equal(d.monitor.motivo, null);
});

test("O-22 finalidade ocupada, livre ou a conferir: só o que a Central respondeu em chaves_ocupadas; ordem sem baixa não vira \"sem ordem aberta\"", () => {
  const f = (ocupa) => { const { x, c } = impedida(true, undefined, undefined, ocupa); return dev(monta(x, { central: c }), "D3"); };
  assert.equal(f(true).impedimentos[0].fatos.acionamento.chave, "ocupada");
  const l = f(false); assert.equal(l.impedimentos[0].fatos.acionamento.chave, "livre"); assert.match(l.impedimentos[0].fatos.acionamento.texto, /já não ocupa a finalidade/); assert.deepEqual(l.monitor.novaOrdem.ocupadas, []); assert.doesNotMatch(l.monitor.novaOrdem.texto, /só para outra/);
  const n = f(null); assert.equal(n.impedimentos[0].fatos.acionamento.chave, "a_conferir"); assert.match(n.impedimentos[0].fatos.acionamento.texto, /conferir na Central/); assert.deepEqual(n.monitor.novaOrdem.ocupadas, ["ORD-FICT-OP9"], "sem resposta, não promete a finalidade");
  const e = dev(monta(F.doc()), "D3").estado; assert.equal(e.rotulo, "sem ordem em curso"); assert.match(e.explicacao, /1 vencida\(s\) sem recebimento/);
});

test("O-17 ordem recebida e vencida não é dada como livre nem como \"dentro do prazo\"", () => { for (const estado of ["recebida", "acionada"]) {
  const x = F.doc(), c = F.central();
  c.ordens.push(F.ordem("ORD-FICT-OP8", "desenvolvedor-3", estado, 30, [["recebida", 29, "d3-hml"]]));
  x.ordens_abertas.push(F.aberta("ORD-FICT-OP8", "desenvolvedor-3", estado, 30, true, ["recebida", 29, "d3-hml"]));
  const d = dev(monta(x, { central: c }), "D3"); assert.equal(d.ordens.vencidas, 1, "só a que ninguém recebeu"); assert.notEqual(d.monitor.situacao.chave, "disponivel"); assert.equal(d.monitor.demandasAtribuidas.length, 1);
  x.agentes.find((a) => a.agente === "desenvolvedor-3").pode_emitir_agora = false;
  assert.match(dev(monta(x, { central: c }), "D3").monitor.motivo.texto, /1 ordem\(ns\) recebida\(s\) e vencida\(s\), sem encerramento/);
} });

test("O-18 resumo da Joana: uma linha por ordem impedida com as três respostas; campo aditivo, só com o estado_operacional", () => {
  const { x, c } = impedida(true), s = C.resumoParaJoana(monta(x, { central: c })), l = s.desenvolvedores.find((y) => y.dev === "D3");
  assert.equal(l.impedimentos[0].ordem, "ORD-FICT-OP9"); assert.equal(l.impedimentos[0].validade.chave, "vencida"); assert.ok(!("impedimentos" in s.desenvolvedores.find((y) => y.dev === "D7")));
  assert.match(s.texto, /Ordem impedida ORD-FICT-OP9: validade vencida em .* · impedimento em aberto.* · novo acionamento: mesma finalidade só depois da baixa/);
  assert.ok(C.resumoParaJoana(C.montar(clone(BASE))).desenvolvedores.every((y) => !("impedimentos" in y)));
});

/* ---- contrato real do D1 (e8b99c1): cursor JO2, ha_mais, abertas em páginas ---- */
const TETO = (n) => Array.from({ length: n }, (_, i) => ({ id: 500 + i, codigo: "ORD-FICT-OP1", para: "dev1-claude", fase: "execucao", por: "dev1-claude", em: H(0.05 + i / 1000) }));

test("O-19 só o formato /2 é aceito; tarefas perguntadas: até 5, das impedidas mais recentes, sem repetir e sem código fora do padrão", () => {
  assert.equal(O.valido(F.doc()), true); assert.equal(O.valido({ ...F.doc(), v: "JOANA-OPERACIONAL/1" }), false);
  const o = (n, estado, t) => ({ codigo: "O" + n, estado, criada_em: H(n), tarefa: t }), T = (n) => "TSK-20270101-FICT0" + n;
  assert.deepEqual(O.tarefasImpedidas({ ordens: [o(9, "impedida", T(9)), o(1, "impedida", T(1)), o(2, "impedida", T(1)), o(3, "pendente", T(3)), o(4, "impedida", T(4)), o(5, "impedida", T(5)), o(6, "impedida", T(6)), o(7, "impedida", T(7)), o(8, "impedida", "x&y")] }), [1, 4, 5, 6, 7].map(T));
  assert.deepEqual(O.tarefasImpedidas(null), []);
});

test("O-20 ha_mais não pede leitura completa nem conclui sumiço; cursor parado e cursor à frente do banco pedem", () => {
  const c = O.juntar(F.central(), F.doc(), null).central, x = { ...F.doc(), ha_mais: true }; x.novidades.fases = TETO(80);
  x.ordens_abertas = x.ordens_abertas.filter((o) => o.codigo !== "ORD-FICT-OP3");
  assert.deepEqual(O.juntar(c, x, null, "JO2~outro").rever, []); assert.match(O.juntar(c, { ...x, ha_mais: false }, null).rever[0], /ORD-FICT-OP3 saiu da lista/);
  assert.match(O.juntar(c, x, null, x.cursor).rever[0], /não avançou/);
  const f = F.doc(); f.continuidade.avisos = [{ tipo: "gravacao_em_curso", texto: "" }]; assert.deepEqual(O.juntar(c, f, null).rever, []);
  f.continuidade.avisos.push({ tipo: "cursor_futuro", texto: "" }); assert.match(O.juntar(c, f, null).rever[0], /recomeçou/);
});

test("O-21 repetição por id entra uma vez; mesmo segundo com ids diferentes continuam duas; precisão de hora diferente não duplica", () => {
  const x = F.doc(), em = H(0.02).replace(".000Z", ".123456+00:00"), f = (id) => ({ id, codigo: "ORD-FICT-OP1", para: "dev1-claude", fase: "execucao", por: "dev1-claude", em });
  x.novidades.fases = [f(1), f(2)]; const conta = (c) => c.ordens.find((o) => o.codigo === "ORD-FICT-OP1").atividade.filter((a) => Math.floor(Date.parse(a.em) / 1000) === Math.floor(Date.parse(em) / 1000)).length;
  const a = O.juntar(F.central(), x, null).central; assert.equal(conta(a), 2); const b = O.juntar(a, x, null).central; assert.equal(conta(b), 2); assert.deepEqual(b, a);
  const c = F.central(); c.ordens.push(F.ordem("ORD-FICT-OP1", "dev1-claude", "em_execucao", 0.21, [["execucao", 0.02, "dev1-claude"]])); x.novidades.fases = [f(1)]; assert.equal(conta(O.juntar(c, x, null).central), 1);
});

test("O-23 abertas em páginas: o que ficou fora de uma página que já chegou às vencidas está vencido; antes disso, nada se afirma", () => {
  const { x, c } = impedida(true); x.ordens_abertas.pop(); x.ordens_abertas_resumo = { total: 60, ha_mais: true, abertas_apos: "1-9" };
  const f = dev(monta(x, { central: c }), "D3").impedimentos[0].fatos; assert.deepEqual([f.validade.chave, f.validade.texto], ["vencida", "vencida"]);
  assert.deepEqual(O.juntar(c, x, null).rever, [], "mais nova que a última linha da página: não sumiu");
  const y = clone(x); y.ordens_abertas = y.ordens_abertas.filter((o) => o.codigo !== "ORD-FICT-OP2"); assert.match(O.juntar(c, y, null).rever[0], /ORD-FICT-OP2 saiu da lista/, "mais antiga que a última linha: deveria estar na página");
  const z = clone(x); z.ordens_abertas = z.ordens_abertas.slice(0, 1); assert.deepEqual(O.juntar(c, z, null).rever, []); assert.equal(dev(monta(z, { central: c }), "D3").impedimentos[0].fatos.validade.chave, "nao_informada");
});

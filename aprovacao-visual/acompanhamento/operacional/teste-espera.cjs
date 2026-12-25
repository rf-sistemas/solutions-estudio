// Espera de recebimento, retomada automática e falta de resposta (parecer do D5 sobre 857bb3a, P-1 a P-6). Casos PN-01 a PN-13; PN-14 e TL-01 a TL-04 estão em
// teste/acompanhamento-e2e.mjs. Uso: node --test aprovacao-visual/acompanhamento/operacional/teste-espera.cjs        Só dados fictícios.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const C = require("../acompanhamento-core.js"), O = require("./estado-operacional.js"), { cenario, iso, COD, TAR, F } = require("./exemplo-espera.js");
const painel = (x, mais = {}) => C.montar({ agora: x.agora, central: x.central, resumo: F.resumo(), ...mais });
const D1 = (p) => p.desenvolvedores[0];
const antiga = (min, op, mais) => D1(painel(cenario(min, op), mais));
const nova = (min, op, mais) => { const x = cenario(min, op); return D1(painel({ ...x, central: O.juntar(x.central, x.doc, null).central }, { operacional: x.doc, ...mais })); };
const DUAS = [["antiga", antiga], ["nova", nova]];
const seguro = (d, q) => { assert.notEqual(d.monitor.situacao.chave, "disponivel", q); assert.notEqual(d.disponibilidade.chave, "disponivel", q); if (d.monitor.novaOrdem) assert.equal(d.monitor.novaOrdem.chave, "nao", q); };

test("PN-01 espera correta aos 1, 6, 14 e 19 min: 🟡, tempo do acionamento, tentativa 1 de 2 e previsão da retomada", () => {
  for (const m of [1, 6, 14, 19]) {
    const d = nova(m), e = d.monitor.espera; assert.equal(d.monitor.situacao.chave, "aguardando"); assert.equal(e.minutos, m);
    assert.deepEqual([e.chave, e.tentativa], ["acionada", 1]); assert.match(d.monitor.motivo.texto, /^há .* · tentativa 1 de 2 · ordem ORD-FICT-ESP acionada, ainda sem recebimento registrado; se nada chegar até 12:20, a Central aciona a mesma ordem de novo/); seguro(d, m);
    assert.equal(d.estado.rotulo, "aguardando recebimento");
  }
});

test("PN-02 leitura antiga: a mesma espera, Aguardando em vez de Sem informação, mesmo com impedimento anterior de outra finalidade", () => {
  for (const m of [1, 6, 14, 19]) { const a = antiga(m), b = nova(m); assert.equal(a.monitor.situacao.chave, "aguardando"); assert.deepEqual(a.monitor.espera, b.monitor.espera); assert.equal(a.monitor.motivo.texto, b.monitor.motivo.texto); assert.equal(a.monitor.situacao.sub, "há " + C.duracao(m * 60000)); seguro(a, m); }
  const imp = [{ codigo: "ORD-FICT-ANT", validade: -100, fases: [[-300, "emitida", "joana"], [-290, "impedimento", "dev1-claude", "falta acesso fictício"]] }];
  assert.equal(antiga(6, { outras: imp }).monitor.situacao.chave, "aguardando"); assert.equal(antiga(6, { outras: imp }).impedimentos.length, 1);
  const depois = [{ codigo: "ORD-FICT-POS", validade: 480, fases: [[1, "emitida", "joana"], [3, "impedimento", "central", "central: teto"]] }]; assert.equal(antiga(6, { outras: depois }).monitor.situacao.chave, "impedido", "impedimento mais novo que o acionamento continua valendo");
  const fila = { fases: ["emitida"] }; assert.equal(antiga(6, fila).monitor.situacao.chave, "aguardando", "na fila, dentro do prazo"); assert.equal(antiga(6, fila).monitor.espera, undefined); assert.equal(antiga(500, fila).monitor.situacao.chave, "sem_info", "na fila e vencida: nunca foi acionada");
});

test("PN-03 alerta sem recebimento depois de 5 min, nas duas leituras; antes não", () => {
  for (const [q, f] of DUAS) {
    assert.equal(f(4.9).monitor.alerta, null, q); const al = f(5.1).monitor.alerta; assert.equal(al.chave, "sem_recebimento", q); assert.equal(al.minutos, 5); assert.match(al.nota, /Não acionar nem emitir outra/);
  }
  const p = painel(cenario(14)); assert.deepEqual(p.resumo.alertas, ["D1"]); assert.match(C.resumoParaJoana(p).texto, /⚠ há 14 min · tentativa 1 de 2 · ordem ORD-FICT-ESP acionada, ainda sem recebimento/);
  assert.deepEqual(Object.values(C.resumoParaJoana(p).desenvolvedores[0].espera).slice(0, 2), [COD, "acionada"]);
});

test("PN-04 última fase retomada: sem indicação de nova ordem, mesmo com a Central respondendo que pode", () => {
  for (const pode of [true, false]) {   // contrato de hoje e contrato corrigido
    const d = nova(20.5, { pode }), p = painel(cenario(20.5, { pode }), { operacional: cenario(20.5, { pode }).doc }); seguro(d); assert.equal(d.monitor.situacao.chave, "aguardando"); assert.equal(d.monitor.espera.chave, "retomando");
    assert.match(d.monitor.novaOrdem.texto, /ainda espera recebimento, com recuperação automática: não emitir nem acionar outra/); assert.equal(!!d.monitor.novaOrdem.centralDizPode, pode); assert.deepEqual(p.resumo.operacional.podem, []);
    assert.doesNotMatch(C.resumoParaJoana(p).texto, /pode agora/); assert.doesNotMatch(d.monitor.dicas.join(" "), /aceita uma nova ordem/);
  }
  seguro(antiga(20.5));
  const re = { fases: ["emitida", "acionada", "retomada", "redisparo", "desistiu", [50, "retomada", "joana", "reabrir"]] }; for (const [q, f] of DUAS) { const d = f(51, re); assert.equal(d.monitor.situacao.chave, "aguardando", q); assert.match(d.monitor.espera.texto, /^há 1 min · tentativa 1 de 2 · ordem ORD-FICT-ESP reaberta, ainda sem novo acionamento/); seguro(d, q); }
});

test("PN-05 ordens acionadas ao mesmo tempo: nada de nova ordem, e as duas aparecem no alerta", () => {
  const outras = [{ codigo: "ORD-FICT-SEG", validade: 480, fases: [[20.2, "emitida", "joana"], [20.3, "acionamento", "central", "canal chamado (acionamento 9)"]] }];
  for (const [q, f] of DUAS) { const d = f(23, { outras }); seguro(d, q); assert.equal(d.monitor.alerta.chave, "simultaneas", q); assert.match(d.monitor.alerta.texto, /2 ordens acionadas ao mesmo tempo: .*ORD-FICT-(ESP|SEG).*ORD-FICT-(ESP|SEG)/); }
  const rec = [{ ...outras[0], fases: [...outras[0].fases, [22, "recebida", "dev1-claude", "", "session_AAAAAAAAAAAA"]] }]; const d = nova(23, { outras: rec }); assert.equal(d.monitor.situacao.chave, "trabalhando"); assert.equal(d.monitor.alerta.chave, "simultaneas"); seguro(d);
  assert.notEqual((nova(6).monitor.alerta || {}).chave, "simultaneas", "uma ordem só não alerta");
});

test("PN-06 redisparo da mesma ordem: tentativa 2 de 2, e o tempo continua do primeiro acionamento", () => {
  for (const [q, f] of DUAS) { const d = f(24), e = d.monitor.espera; assert.deepEqual([e.chave, e.tentativa, e.minutos], ["acionada", 2, 24], q); assert.equal(e.desde, iso(0)); assert.match(d.monitor.motivo.texto, /^há 24 min · tentativa 2 de 2 · .*; se nada chegar até 12:41, a Central registra impedimento/); assert.equal(d.monitor.alerta.minutos, 24); seguro(d, q); }
});

test("PN-07 segunda tentativa sem recebimento: 🔴, decisão do Renato, e agente_parado não é entrega aguardando aprovação", () => {
  const resumo = { ...F.resumo(), tarefas: [{ id: TAR, executor: "dev1-claude", estado: "em_execucao", titulo: "Tarefa fictícia" }], decisoes: [{ id: 1, tarefa: TAR, motivo: "agente_parado", criado_em: iso(41) }] };
  for (const [q, f] of DUAS) {
    const d = f(42, {}, { resumo }); assert.equal(d.monitor.situacao.chave, "impedido", q); assert.match(d.monitor.motivo.texto, /^precisa da decisão do Renato: a ordem ORD-FICT-ESP não foi recebida em 2 tentativas/); assert.equal(d.entregas.length, 0, q); assert.equal(d.estado.rotulo, "sem resposta"); seguro(d, q);
    assert.match(d.monitor.dicas.join(" "), /1 pedido\(s\) de decisão por agente parado/); assert.equal(f(42, {}, { resumo: { ...resumo, decisoes: [{ id: 2, tarefa: TAR, motivo: "aprovacao", criado_em: iso(41) }] } }).entregas.length, 1, "entrega de verdade continua");
  }
  const x = cenario(42), semDetalhe = (c) => { for (const a of c.ordens[0].atividade) a.detalhe = ""; return c; }; assert.equal(D1(painel({ ...x, central: semDetalhe(x.central) }, { operacional: x.doc })).monitor.situacao.chave, "impedido", "sem o detalhe, a sequência de fases basta");
  const volta = [{ codigo: "ORD-FICT-VOL", validade: 480, fases: [[50, "emitida", "joana"], [51, "recebida", "dev1-claude"], [55, "conclusao", "dev1-claude", "pronto"]] }]; assert.equal(nova(60, { outras: volta }).monitor.situacao.chave, "disponivel", "se o desenvolvedor respondeu depois, volta a valer a regra por finalidade");
  const teto = { fases: ["emitida", "acionada", "retomada", [21, "impedimento", "central", "central: teto da janela atingido (12 acionamentos)"]] }; assert.equal(nova(30, teto).monitor.semResposta, undefined, "teto não é falta de resposta"); assert.equal(nova(30, teto).monitor.situacao.chave, "disponivel");
  const parou = { fases: ["emitida", "acionada", [2, "recebida", "dev1-claude"], [50, "impedimento", "central", 'central: ordem X parada em "recebida" há mais de 45 min; não foi disparada de novo']] }; assert.match(nova(60, parou).monitor.motivo.texto, /foi recebida e parou/);
});

test("PN-08 falha HTTP 503: dita como falha, não como acionada; vale pela fase ou pelo ultimo_resultado", () => {
  const f503 = { fases: ["emitida", "acionada", "falha503"], ultimo: "falhou" };
  for (const [q, f] of DUAS) { const d = f(2, f503); assert.equal(d.monitor.situacao.chave, "aguardando", q); assert.equal(d.monitor.espera.chave, "falhou"); assert.match(d.monitor.motivo.texto, /acionamento da ordem ORD-FICT-ESP falhou \(o canal respondeu 503\), sem sessão confirmada/); assert.doesNotMatch(d.monitor.motivo.texto, /acionada, ainda/);
    assert.equal(d.monitor.alerta.chave, "acionamento_falhou"); assert.equal(d.estado.rotulo, "acionamento falhou"); seguro(d, q); }
  assert.equal(nova(2, { fases: ["emitida", "acionada"], ultimo: "falhou" }).monitor.espera.chave, "falhou", "só com ultimo_resultado");
  const rede = { fases: ["emitida", "acionada", [0.03, "acionamento_falhou", "central", "canal respondeu 0: falha de rede"]] }; assert.match(antiga(2, rede).monitor.espera.texto, /falha de rede no canal/);
  const depois = { fases: ["emitida", "acionada", "falha503", "retomada", "redisparo"] }; for (const [q, f] of DUAS) assert.deepEqual([f(22, depois).monitor.espera.chave, f(22, depois).monitor.espera.tentativa], ["acionada", 2], q + ": o redisparo aceito encerra a falha");
});

test("PN-09 recebimento tardio encerra a espera e o alerta", () => {
  const op = { fases: ["emitida", "acionada", [14.3, "recebida", "dev1-claude", "", "session_AAAAAAAAAAAA"]] };
  for (const [q, f] of DUAS) { assert.ok(f(14, op).monitor.espera, q); const d = f(15, op); assert.equal(d.monitor.espera, undefined, q); assert.equal(d.monitor.situacao.chave, "trabalhando"); assert.equal(d.monitor.alerta, null); }
  const tarde = { fases: ["emitida", "acionada", "retomada", "redisparo", [24, "recebida", "dev1-claude", "", "session_AAAAAAAAAAAA"]] }; assert.equal(nova(25, tarde).monitor.situacao.chave, "trabalhando"); assert.equal(nova(25, tarde).monitor.alerta, null);
});

test("PN-10 dois recebimentos da mesma ordem sem reabertura no meio: alerta; reabertura, repetição da mesma sessão ou troca do número da execução não alertam", () => {
  const rec = (m, s) => [m, "recebida", "dev1-claude", "", s], b = ["emitida", "acionada", "retomada", "redisparo"], A = "session_AAAAAAAAAAAA", B = "session_BBBBBBBBBBBB";
  for (const [q, f] of DUAS) { const d = f(26, { fases: [...b, rec(23, A), rec(25, B)] }); assert.equal(d.monitor.alerta.chave, "duas_sessoes", q); assert.equal(d.monitor.situacao.chave, "trabalhando"); assert.equal(d.monitor.sessoesNaOrdem.chave, "comprovada"); }
  const x = cenario(26, { fases: [...b, rec(23), rec(25)] }), so = D1(painel({ ...x, central: O.juntar(F.central(), x.doc, null).central }, { operacional: x.doc })); assert.equal(so.monitor.sessoesNaOrdem.chave, "possivel", "o documento não traz a sessão"); assert.match(so.monitor.alerta.texto, /recebida 2 vezes: podem ser duas sessões/);
  assert.equal(antiga(26, { fases: [...b, rec(25, "111"), rec(25, "222")] }).monitor.alerta.chave, "duas_sessoes", "no mesmo instante");
  assert.equal(antiga(26, { fases: ["emitida", "acionada", rec(3, "111"), "retomada", "redisparo"] }).monitor.alerta.chave, "duas_sessoes", "acionada de novo depois de recebida");
  const quieto = (fases, m) => assert.equal(antiga(26, { fases }).monitor.alerta, null, m);
  quieto([...b, rec(23, A), rec(25, A)], "a mesma sessão repetiu"); quieto([...b, rec(23, A), rec(25, "cse_AAAAAAAAAAAA")], "mesma sessão, outro prefixo");
  quieto([...b, rec(23, "111"), [24, "execucao", "dev1-claude", "", "222"]], "número da execução muda a cada fase");
  quieto(["emitida", "acionada", rec(3, A), [8, "impedimento", "dev1-claude", "falta acesso", A], [15, "retomada", "joana", "reabrir"], [16, "acionamento", "central", "canal"], rec(18, B)], "reabertura assinada no meio");
});

test("PN-11 ordem esquecida: aos 81 min, sem a Central agir, é destacada nas duas leituras", () => {
  const op = { fases: ["emitida", "acionada", "retomada"] };
  for (const [q, f] of DUAS) { assert.equal(f(22, op).monitor.espera.chave, "retomando", q); const d = f(81, op); assert.equal(d.monitor.espera.chave, "esquecida", q); assert.equal(d.monitor.alerta.curto, "esquecida?"); assert.match(d.monitor.alerta.texto, /há 1 h 21 min[\s\S]*pode ter ficado esquecida/); assert.equal(d.monitor.situacao.chave, "aguardando"); seguro(d, q); }
  assert.equal(nova(81, { fases: ["emitida", "acionada"] }).monitor.espera.chave, "esquecida", "acionada e nunca retomada");
});

test("PN-12 ordem vencida sem recebimento não libera o desenvolvedor; só um registro posterior dele tira a espera", () => {
  for (const fases of [["emitida", "acionada"], ["emitida", "acionada", "retomada"]]) for (const [q, f] of DUAS) {
    const d = f(81, { fases, validade: 30 }); assert.equal(d.monitor.situacao.chave, "aguardando", q); assert.match(d.monitor.motivo.texto, /a validade venceu, e isso não libera o desenvolvedor/); seguro(d, q); assert.equal(d.ordens.pendentes, 1, q); assert.ok(!d.ordens.vencidas, "continua à espera, não é vencida sem ninguém ter sido chamado");
    const outras = [{ codigo: "ORD-FICT-VOL", validade: 480, fases: [[50, "emitida", "joana"], [51, "recebida", "dev1-claude"], [55, "conclusao", "dev1-claude", "pronto"]] }]; assert.equal(f(81, { fases, validade: 30, outras }).monitor.espera, undefined, q);
  }
  const x = [{ codigo: "ORD-FICT-VOL", validade: 480, fases: [[50, "emitida", "joana"], [51, "recebida", "dev1-claude"], [55, "conclusao", "dev1-claude", "pronto"]] }]; assert.ok(nova(81, { fases: ["emitida", "acionada", "retomada"], outras: x }).monitor.espera, "no prazo, a Central ainda pode recuperar");
});

test("PN-13 leitura incremental igual à completa em cada momento, sem linha repetida", () => {
  const fases = ["emitida", "acionada", "falha503", "retomada", "redisparo", [23, "recebida", "dev1-claude", "", "session_AAAAAAAAAAAA"], [25, "recebida", "dev1-claude", "", "session_BBBBBBBBBBBB"]];
  for (const lista of [fases, ["emitida", "acionada", "retomada", "redisparo", "desistiu"]]) {
    let c = cenario(-1, { fases: lista }).central, ant = null, desde = -Infinity;
    for (const m of [0.5, 6, 14, 20.5, 21.5, 24, 26, 42]) {
      const x = cenario(m, { fases: lista, desde }), j = O.juntar(c, x.doc, ant); O.juntar(j.central, x.doc, x.doc); assert.deepEqual(j.rever, []); c = O.juntar(j.central, x.doc, x.doc).central; ant = x.doc; desde = m - 3;   // folga: repete linhas já vistas
      const inc = D1(painel({ agora: x.agora, central: c }, { operacional: x.doc })), com = D1(painel(x, { operacional: x.doc }));
      assert.equal(c.ordens[0].atividade.length, x.central.ordens[0].atividade.length, "min " + m); assert.deepEqual([inc.monitor.situacao.chave, inc.monitor.espera, inc.monitor.semResposta, (inc.monitor.alerta || {}).chave], [com.monitor.situacao.chave, com.monitor.espera, com.monitor.semResposta, (com.monitor.alerta || {}).chave], "min " + m);
    }
  }
});

test("V-1 ordem vencida: a Central registrará o impedimento; nenhum texto prevê novo acionamento", () => {
  const v503 = ["emitida", "acionada", "falha503"], casos = [[8, ["emitida", "acionada"], /se nada chegar até 12:20, a Central registrará o impedimento; a validade venceu/], [8, v503, /respondeu 503[\s\S]*até 12:20, a Central registrará o impedimento/],
    [20.5, ["emitida", "acionada", "retomada"], /vencida sem recebimento; a Central registrará o impedimento/], [24, ["emitida", "acionada", "retomada", "redisparo"], /até 12:41, a Central registrará o impedimento/],
    [81, ["emitida", "acionada", "retomada"], /já deveria ter registrado o impedimento e não registrou: conferir/], [8, ["emitida", "acionada", [2, "impedimento", "central", "central: x"], [6, "retomada", "joana", "reabrir"]], /a Central registrará o impedimento/]];
  for (const [m, fases, certo] of casos) for (const [q, f] of DUAS) for (const pode of [true, false]) {
    const d = f(m, { fases, validade: 5, pode, ultimo: fases === v503 ? "falhou" : "aceito" }), t = JSON.stringify([d.monitor, d.estado, d.atividade, d.disponibilidade.motivos.filter((y) => y.fonte === "Central"), d.impedimentos]);   // o motivo escrito pela Central sai como veio
    assert.match(d.monitor.motivo.texto, certo, q + " " + m);
    assert.doesNotMatch(t, /de 2 ·|de novo|vai acionar|aguardando a Central acionar|em retomada|recuperação automática/, q + " " + m); assert.equal(d.monitor.situacao.chave, "aguardando"); seguro(d, q);
    const p = f(m, { fases, ultimo: fases === v503 ? "falhou" : "aceito" }).monitor.motivo.texto; assert.doesNotMatch(p, /registrará/, "no prazo, o texto aprovado não muda");
  }
  const x = cenario(8, { fases: ["emitida", "acionada"], validade: 5 }); x.doc.ordens_abertas[0].expira_em = null; x.central.ordens[0].expira_em = null; x.doc.ordens_abertas = [{ ...x.doc.ordens_abertas[0], codigo: "ORD-FICT-OUT" }]; x.doc.ordens_abertas_resumo.ha_mais = true;
  assert.match(D1(painel(x, { operacional: x.doc })).monitor.motivo.texto, /a Central registrará o impedimento/, "vencida fora da página, sem a data");
});

test("OBS-1 validade mínima da Central na hora prevista da retomada: sem 25 min restantes, o painel não anuncia novo acionamento", () => {
  const ac = ["emitida", "acionada"], v503 = [...ac, "falha503"], ret = [...ac, "retomada"], reab = [...ac, [2, "impedimento", "central", "central: x"], [6, "retomada", "joana", "reabrir"]];
  // acionada às 12:00 → retomada prevista 12:20 → novo acionamento 12:21 e segundos: precisa valer até 12:46 e segundos
  const ver = (m, fases, validade, avisa, certo) => { for (const [q, f] of DUAS) for (const pode of [true, false]) {
    const d = f(m, { fases, validade, pode, ultimo: fases === v503 ? "falhou" : "aceito" }), t = JSON.stringify([d.monitor, d.estado, d.atividade, d.disponibilidade.motivos.filter((y) => y.fonte === "Central")]), n = [q, m, validade].join(" ");
    assert.equal(/tentativa 1 de 2|de novo \(|mesma ordem de novo|aguardando a Central acionar|em retomada|recuperação automática/.test(t), avisa, n); assert.match(d.monitor.motivo.texto, certo, n); assert.equal(d.monitor.situacao.chave, "aguardando", n); seguro(d, n); assert.doesNotMatch(d.monitor.motivo.texto, /validade venceu/);
  } };
  const nao = /a Central registrará o impedimento; a validade que resta não chega aos 25 min/;
  for (const v of [22, 30, 45, 46]) ver(8, ac, v, false, nao);
  for (const v of [47, 60, 480]) ver(8, ac, v, true, /até 12:20, a Central aciona a mesma ordem de novo$/);
  ver(2, v503, 40, false, nao); ver(2, v503, 60, true, /aciona a mesma ordem de novo/);
  ver(20.5, ret, 46, false, nao); ver(20.5, ret, 47, true, /vai acionar a mesma ordem de novo/);
  ver(8, reab, 32, false, nao); ver(8, reab, 34, true, /aguardando a Central acionar/);
  for (const [q, f] of DUAS) assert.match(f(24, { validade: 47 }).monitor.motivo.texto, /tentativa 2 de 2 · .*até 12:41, a Central registra impedimento$/, q + ": segunda tentativa não muda");
  // ciclo de 2 em 2 min: acionada em minuto ímpar (12:01) → 12:21 → retomada 12:22 → acionamento 12:23 e segundos → precisa valer até 12:48 e segundos
  const impar = [[0.9, "emitida", "joana"], [1, "acionamento", "central", "canal"]]; ver(8, impar, 48, false, nao); ver(8, impar, 49, true, /aciona a mesma ordem de novo/);
});

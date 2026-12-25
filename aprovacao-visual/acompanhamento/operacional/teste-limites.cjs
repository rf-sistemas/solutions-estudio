// Limites de validade e prazos de retomada vindos da Central (CENTRAL-LIMITES/1, CONTRATO-LIMITES.md): LM-01 a LM-08. Só dados fictícios.
// Uso: node --test aprovacao-visual/acompanhamento/operacional/teste-limites.cjs
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs"), { join } = require("node:path");
const C = require("../acompanhamento-core.js"), O = require("./estado-operacional.js"), { cenario, limitesHml, iso, AG, F } = require("./exemplo-espera.js");
const D1 = (x, central, operacional) => C.montar({ agora: x.agora, central, resumo: F.resumo(), ...(operacional ? { operacional } : {}) }).desenvolvedores[0];
const antiga = (m, op) => { const x = cenario(m, op); return D1(x, x.central); };
const nova = (m, op) => { const x = cenario(m, op); return D1(x, O.juntar(x.central, x.doc, null).central, x.doc); };
const DUAS = [["antiga", antiga], ["nova", nova]];
const com = (m, agente = {}, ciclo = {}, doc = {}) => { const l = { ...limitesHml(m), ...doc }; return { ...l, ciclo: ciclo && { ...l.ciclo, ...ciclo }, agentes: l.agentes.map((a) => (a.agente === AG ? { ...a, ...agente } : a)) }; };
const ANUNCIA = /aciona a mesma ordem de novo|vai acionar|aguardando a Central acionar|em retomada|recuperação automática|tentativa \d de \d/;
const tudo = (d) => JSON.stringify([d.monitor, d.estado, d.atividade, d.disponibilidade.motivos.filter((y) => y.fonte === "Central")]);
const calado = (d, falta, n) => { assert.doesNotMatch(tudo(d), ANUNCIA, n); assert.doesNotMatch(d.monitor.motivo.texto, /registra(rá)? (o )?impedimento/, n); assert.match(d.monitor.motivo.texto, /novo acionamento não confirmado: a Central não informou /, n);
  if (falta) assert.deepEqual(d.monitor.espera.semPrevisao, falta, n); assert.equal(d.monitor.situacao.chave, "aguardando", n); assert.equal(d.monitor.novaOrdem ? d.monitor.novaOrdem.chave : "nao", "nao", n); };
const AC = ["emitida", "acionada"], RET = [...AC, "retomada"], REAB = [...AC, [2, "impedimento", "central", "central: x"], [6, "retomada", "joana", "reabrir"]];

test("LM-01 o prazo de retomada é o da Central: 20, 33 ou 45 min mudam a previsão sem mudar código", () => {
  for (const [q, f] of DUAS) for (const [p, h] of [[20, "12:20"], [33, "12:33"], [45, "12:45"]]) { const d = f(8, { fases: AC, limites: com(8, { prazo_sessao_min: p }) }); assert.match(d.monitor.motivo.texto, new RegExp("até " + h + ", a Central aciona a mesma ordem de novo$"), q); assert.equal(d.monitor.espera.previsao, iso(p)); }
  assert.match(nova(24, { limites: com(24, { prazo_sessao_min: 30 }) }).monitor.motivo.texto, /tentativa 2 de 2 · .*até 12:51, a Central registra impedimento/, "vale o prazo atual, não o escrito na retomada anterior");
});

test("LM-02 a validade mínima é a da Central, por desenvolvedor, e sai no texto", () => {
  for (const [q, f] of DUAS) { const v = (min, validade) => f(8, { fases: AC, validade, limites: com(8, { validade_min_min: min }) }).monitor.motivo.texto;
    assert.match(v(25, 60), /mesma ordem de novo$/, q); assert.match(v(60, 60), /registrará o impedimento; a validade que resta não chega aos 60 min/, q); assert.match(v(60, 81), /60 min/, q); assert.match(v(60, 82), /mesma ordem de novo$/, q); assert.match(v(0, 22), /mesma ordem de novo$/, q + ": zero é valor informado"); }
});

test("LM-03 o número de retomadas é o da Central: 0, 1 ou 2", () => {
  const duas = ["emitida", "acionada", "retomada", "redisparo", [41, "retomada", "central", "sem sessão"], [42, "acionamento", "central", "canal (acionamento 3, retomada)"]];
  for (const [q, f] of DUAS) { const t = (m, n, fases) => f(m, { fases, limites: com(m, { retomadas_max: n }) }).monitor.motivo.texto;
    assert.match(t(8, 0, AC), /tentativa 1 de 1 · .*registra impedimento$/, q); assert.match(t(8, 2, AC), /tentativa 1 de 3/, q); assert.match(t(24, 2, duas), /tentativa 2 de 3 · .*mesma ordem de novo$/, q);
    assert.match(t(41.5, 2, duas), /tentativa 2 de 3 · .*\(tentativa 3 de 3\)/, q); assert.match(t(44, 2, duas), /tentativa 3 de 3 · .*registra impedimento$/, q); }
  assert.match(nova(60, { fases: [...duas, [58, "impedimento", "central", "sem sessão depois do reacionamento automático"]] }).monitor.motivo.texto, /não foi recebida em 3 tentativas/);
});

test("LM-04 o ciclo da Central entra na conta da validade mínima", () => {
  const t = (validade, ciclo) => nova(8, { fases: AC, validade, limites: com(8, {}, ciclo) }).monitor.motivo.texto;   // prazo 12:20; precisa sobrar 25 min no acionamento
  assert.match(t(50, {}), /mesma ordem de novo$/); assert.match(t(50, { acionamento_apos_s: 360 }), /25 min exigidos/); assert.match(t(50, { periodo_s: 900 }), /25 min exigidos/, "próxima passagem às 12:30");
  assert.match(nova(20.5, { fases: RET, validade: 50, limites: com(20.5, {}, { acionamento_apos_s: 360 }) }).monitor.motivo.texto, /25 min exigidos/);
});

test("LM-05 leitura indisponível: nenhum anúncio de acionamento nem de impedimento, e o alerta de espera continua", () => {
  const casos = [["sem o campo", () => null], ["formato desconhecido", (m) => com(m, {}, {}, { v: "CENTRAL-LIMITES/2" })], ["sem a hora da leitura", (m) => com(m, {}, {}, { lido_em: null })], ["leitura de 16 min atrás", (m) => com(m, {}, {}, { lido_em: iso(m - 16) })],
    ["relógio 16 min à frente", (m) => com(m, {}, {}, { lido_em: iso(m + 16) })], ["desenvolvedor ausente", (m) => com(m, { agente: "outro" })], ["valores vazios", (m) => com(m, { prazo_sessao_min: null, retomadas_max: null, validade_min_min: null }, null)],
    ["valores inválidos", (m) => com(m, { prazo_sessao_min: "20", retomadas_max: -1, validade_min_min: 25.5 }, { periodo_s: 0, acionamento_apos_s: "65" })]];
  for (const [n, lim] of casos) for (const [q, f] of DUAS) for (const pode of [true, false]) for (const [m, fases] of [[8, AC], [20.5, RET], [8, REAB], [24, undefined]]) {
    const d = f(m, { ...(fases ? { fases } : {}), pode, limites: lim(m) }); calado(d, null, [n, q, m].join(" ")); if (m !== 8 || fases !== REAB) assert.equal(d.monitor.alerta.chave, "sem_recebimento", n); assert.equal(d.monitor.espera.previsao, null, n);
  }
});

test("LM-06 falta um dado só: o painel diz qual, e não completa por conta própria", () => {
  const f = (a, c, fases = AC, m = 8) => nova(m, { fases, limites: com(m, a, c) });
  calado(f({ prazo_sessao_min: null }), ["o prazo de retomada"], "prazo"); calado(f({ validade_min_min: null }), ["a validade mínima"], "validade"); assert.match(f({ validade_min_min: null }).monitor.motivo.texto, /até 12:20, a Central revê a ordem; novo acionamento não confirmado: a Central não informou a validade mínima$/);
  calado(f({ retomadas_max: null }), ["o limite de retomadas"], "retomadas"); calado(f({}, null), ["o ciclo de acionamento"], "ciclo"); calado(f({ validade_min_min: null }, {}, REAB), ["a validade mínima"], "reaberta");
  const x = cenario(8, { fases: AC }); delete x.central.ordens[0].expira_em; calado(D1(x, x.central), ["a validade da ordem"], "ordem sem a data lida");
  x.central.ordens[0].expira_em = null; calado(D1(x, x.central), ["a validade da ordem"], "ordem sem validade: também não prevê (Renato, 25/12)");
});

test("LM-07 vale a leitura mais nova, sem misturar duas", () => {
  const x = cenario(8, { fases: AC }), ver = (c, d) => D1(x, { ...x.central, limites: c }, { ...x.doc, limites: d }).monitor;
  assert.match(ver(com(-2, { prazo_sessao_min: 45 }), com(8)).motivo.texto, /até 12:20/); assert.match(ver(com(8, { prazo_sessao_min: 45 }), com(-2)).motivo.texto, /até 12:45/); assert.match(ver(com(8), undefined).motivo.texto, /até 12:20/, "só a leitura completa trouxe");
  assert.deepEqual(ver(com(-2), com(8, { validade_min_min: null })).espera.semPrevisao, ["a validade mínima"], "a mais nova não sabe: não usa o número da antiga");
  assert.match(D1(cenario(8, { fases: AC, validade: 5, limites: null }), cenario(8, { fases: AC, validade: 5, limites: null }).central).monitor.motivo.texto, /se nada chegar no prazo da Central, a Central registrará o impedimento; a validade venceu/, "V-1 não depende dos limites");
});

test("LV-T3 núcleo: limites com mais de 15 min pelo relógio da tela ficam indisponíveis, com a hora da última leitura, sem mudar mais nada", () => {
  const AVISO = "indisponíveis, desatualizados há mais de 15 min (última leitura 10/01 12:08)";
  for (const [q, nov] of [["antiga", 0], ["nova", 1]]) for (const [m, op] of [[8, { fases: AC }], [8, { fases: REAB }], [20.5, { fases: RET }], [24, {}], [2, { fases: AC }]]) {
    const x = cenario(m, op), ver = (min) => C.montar({ agora: x.agora, limitesAgora: iso(min), central: nov ? O.juntar(x.central, x.doc, null).central : x.central, resumo: F.resumo(), ...(nov ? { operacional: x.doc } : {}) });
    const base = C.montar({ agora: x.agora, central: nov ? O.juntar(x.central, x.doc, null).central : x.central, resumo: F.resumo(), ...(nov ? { operacional: x.doc } : {}) });
    assert.deepEqual(ver(m + 15), base, q + ": com 15 min exatos ainda vale"); const p = ver(m + 15.1), d = p.desenvolvedores[0], j = C.resumoParaJoana(p), n = q + " " + m; calado(d, ["limites atuais"], n);
    assert.equal(p.geradoEm, base.geradoEm); assert.equal(d.monitor.espera.minutos, base.desenvolvedores[0].monitor.espera.minutos); assert.deepEqual(p.desenvolvedores.slice(1), base.desenvolvedores.slice(1)); assert.ok(d.monitor.alerta, n + ": alerta mesmo antes dos 5 min");
    assert.doesNotMatch(j.texto, ANUNCIA, n); assert.match(j.texto, /Limites da Central: indisponíveis, desatualizados há mais de 15 min \(última leitura [\d/]+ [\d:]+\); novo acionamento não confirmado/, n); if (m === 8) assert.ok(d.monitor.espera.limitesAntigos.texto.startsWith(AVISO), n); assert.equal(j.desenvolvedores[0].espera.previsao, null);
  }
  const v = cenario(8, { fases: AC, validade: 5 }), d = C.montar({ agora: v.agora, limitesAgora: iso(30), central: v.central, resumo: F.resumo() }).desenvolvedores[0]; assert.match(d.monitor.motivo.texto, /a Central registrará o impedimento; a validade venceu/, "V-1 continua"); assert.ok(d.monitor.espera.limitesAntigos);
  assert.equal(antiga(8, { fases: AC, limites: null }).monitor.espera.limitesAntigos, undefined, "nunca informados não é o mesmo que desatualizados");
});

test("FP-01 'pode agora' lido há mais de 15 min vira 'Disponibilidade não confirmada'; recusa, impedimentos e quem está em curso não mudam; leitura válida restabelece", () => {
  const ag = "desenvolvedor-3", imp = F.ordem("ORD-FICT-IMP", ag, "impedida", 30, [["impedimento", 29, "d3-hml", "falta acesso fictício"]]);
  const ver = (min, com = false) => { const c = F.central(), op = F.doc(); if (com) { c.ordens.push(imp); op.ordens_abertas.push(F.aberta("ORD-FICT-IMP", ag, "impedida", 30, true, ["impedimento", 29, "d3-hml"])); }
    return C.montar({ agora: F.AGORA, limitesAgora: iso(min), central: O.juntar(c, op, null).central, resumo: F.resumo(), operacional: op }); };
  for (const imped of [false, true]) {
    const antes = ver(0, imped), p = ver(15.1, imped), d = p.desenvolvedores[2], t = JSON.stringify(d) + C.resumoParaJoana(p).texto; assert.deepEqual(ver(15, imped), antes, "15 min exatos ainda valem"); assert.equal(antes.desenvolvedores[2].monitor.novaOrdem.chave, "pode");
    assert.equal(d.monitor.novaOrdem.chave, "nao_confirmada"); assert.equal(d.disponibilidade.chave, "a_confirmar"); assert.notEqual(d.monitor.situacao.chave, "disponivel"); assert.notEqual(d.monitor.situacao.chave, "impedido"); assert.doesNotMatch(t, /pode agora|pode receber ordem|aceita uma nova ordem/);
    assert.match(C.resumoParaJoana(p).texto, /Disponibilidade não confirmada: última leitura da Central 10\/01 12:00, há mais de 15 min/); assert.deepEqual(p.resumo.operacional.podem, []); if (imped) assert.match(d.monitor.motivo.texto, /só na finalidade da ordem ORD-FICT-IMP/);
    assert.equal(p.geradoEm, antes.geradoEm); for (const i of [0, 1, 3, 4, 5, 6, 7]) assert.deepEqual(p.desenvolvedores[i], antes.desenvolvedores[i], "D" + (i + 1)); assert.deepEqual(ver(1, imped), antes, "voltou a ser recente: tudo como antes");
  }
  const res = F.resumo(); res.agentes[2].ativo = true; const g = C.montar({ agora: F.AGORA, limitesAgora: iso(16), central: O.juntar(F.central(), F.doc(), null).central, resumo: res, operacional: F.doc() }).desenvolvedores[2]; assert.equal(g.monitor.situacao.chave, "sem_info", "agente ativo e conclusão recente não valem como confirmação da Central");
  const op = F.doc(); op.lido_em = iso(-20); assert.match(C.resumoParaJoana(C.montar({ agora: F.AGORA, central: F.central(), resumo: F.resumo(), operacional: op })).texto, /Disponibilidade não confirmada: leitura do estado_operacional vencida/);
});

test("FP-02 sem limites ou sem validade da ordem: nenhuma previsão e nenhum valor nulo em texto, em toda combinação", () => {
  const nulo = /\b(null|undefined|NaN|Invalid)\b/, faltas = ["prazo_sessao_min", "retomadas_max", "validade_min_min", "periodo_s", "acionamento_apos_s"]; let n = 0;
  const textos = (d) => { const s = []; const anda = (v) => { if (typeof v === "string") s.push(v); else if (v && typeof v === "object") Object.values(v).forEach(anda); }; anda(d); return s.join("\n"); };
  for (const [m, fases] of [[2, AC], [8, AC], [8, [...AC, "falha503"]], [20.5, RET], [8, REAB], [24, undefined], [81, RET]]) for (let k = 0; k < 32; k++) for (const validade of [480, null, undefined]) for (const [q, nov] of [["antiga", 0], ["nova", 1]]) {
    const vazio = Object.fromEntries(faltas.filter((_, i) => k & (1 << i)).map((c) => [c, null])), { periodo_s, acionamento_apos_s, ...a } = vazio, ci = Object.fromEntries(Object.entries({ periodo_s, acionamento_apos_s }).filter(([, v]) => v === null));
    const x = cenario(m, { ...(fases ? { fases } : {}), limites: k === 31 ? null : com(m, a, ci) }); if (validade !== 480) for (const o of [x.central.ordens[0], x.doc.ordens_abertas[0]]) if (validade === null) o.expira_em = null; else delete o.expira_em;
    const c = nov ? O.juntar(x.central, x.doc, null).central : x.central, p = C.montar({ agora: x.agora, central: c, resumo: F.resumo(), ...(nov ? { operacional: x.doc } : {}) }), d = p.desenvolvedores[0], id = [q, m, k, validade].join(" "); n++;
    assert.doesNotMatch(textos(d) + C.resumoParaJoana(p).texto, nulo, id);
    if ((validade !== 480 && m !== 24) || k === 31) assert.doesNotMatch(tudo(d), ANUNCIA, id);   // aos 24 min já é a última tentativa: não há outra a prever
  }
  assert.equal(n, 7 * 32 * 3 * 2);
});

test("R-1 modo operacional desligado: leitura atual com mais de 15 min não afirma mais Disponível, venha da Central, de sessão manual ou do Maestro; o resto não muda", () => {
  const FIC = require("../teste/exemplo-ficticio.js"), AG = F.AGORA, h = (n) => new Date(Date.parse(AG) - n * 3600000).toISOString(); const resumo = F.resumo(); resumo.agentes[2].ativo = true;
  const daCentral = { agora: AG, central: { ...F.central(), ordens: F.central().ordens.filter((o) => o.codigo !== "ORD-FICT-OP3") }, resumo };
  const daSessao = { agora: AG, central: F.central(), resumo: F.resumo(), sessoes: FIC.sessoes }, doMaestro = { ...daCentral, central: { ...daCentral.central, ordens: [] }, maestro: { em: h(1), agentes: [{ apelido: "D3", estado: "livre", motivos: [] }] } };
  const pag = (e, min) => C.montar({ ...e, limitesAgora: new Date(Date.parse(e.agora) + min * 60000).toISOString() }), azuis = (p) => p.desenvolvedores.filter((d) => d.monitor.situacao.chave === "disponivel").map((d) => d.apelido);
  for (const [n, e, dev] of [["Central", daCentral, "D3"], ["sessão", daSessao, "D6"], ["Maestro", doMaestro, "D3"]]) {
    const base = C.montar(e); assert.ok(azuis(base).includes(dev), n + ": antes, Disponível"); assert.deepEqual(pag(e, 15), base, n + ": 15 min exatos ainda valem");
    const p = pag(e, 15.1), j = C.resumoParaJoana(p), d = p.desenvolvedores.find((x) => x.apelido === dev); assert.deepEqual(azuis(p), [], n); assert.deepEqual(j.situacoes.disponivel, []); assert.match(d.monitor.disponibilidadeNaoConfirmada, /última leitura da Central 10\/01 12:00, há mais de 15 min/);
    assert.match(j.texto, /Disponibilidade não confirmada: última leitura da Central/); assert.ok(!p.desenvolvedores.some((x) => x.disponibilidade.chave === "disponivel"), n); assert.equal(p.geradoEm, base.geradoEm);
    p.desenvolvedores.forEach((x, i) => { const b = base.desenvolvedores[i]; if (b.monitor.situacao.chave !== "disponivel") assert.deepEqual(x.monitor, b.monitor, n + " " + x.apelido); assert.deepEqual([x.ordens, x.impedimentos, x.entregas, x.estado], [b.ordens, b.impedimentos, b.entregas, b.estado]); });
    assert.deepEqual(pag(e, 1), base, n + ": leitura recente de novo, tudo volta");
  }
  const velho = F.doc(); velho.lido_em = iso(-20); assert.deepEqual(azuis(pag({ ...daCentral, operacional: velho }, 16)), [], "estado_operacional já vencido: vale o limite da leitura atual");
});

test("LM-08 nenhum limite da Central escrito no núcleo", () => {
  const s = readFileSync(join(__dirname, "../acompanhamento-core.js"), "utf8"); assert.doesNotMatch(s, /VALIDADE_MIN|PRAZOS|prazos:|horaDoAcionamento|120000|65000/); assert.doesNotMatch(s, /"tentativa \d de \d|de 2"/);
});

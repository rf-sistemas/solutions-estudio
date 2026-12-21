// Núcleo do acompanhamento D1–D8 (D6). Uso: node --test aprovacao-visual/acompanhamento/teste/acompanhamento.test.cjs
// Só dados fictícios (teste/exemplo-ficticio.js). Nada sai da máquina.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const C = require("../acompanhamento-core.js");
const BASE = require("./exemplo-ficticio.js");
const copia = () => JSON.parse(JSON.stringify(BASE));
const dev = (r, ap) => r.desenvolvedores.find((d) => d.apelido === ap);

test("A01 sempre 8 desenvolvedores, D1 a D8, na ordem, mesmo sem nenhuma fonte", () => {
  const r = C.montar({});
  assert.deepEqual(r.desenvolvedores.map((d) => d.apelido), ["D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8"]);
  for (const d of r.desenvolvedores) { assert.equal(d.estado.chave, "fora_central"); assert.equal(d.tempo.tipo, "sem_registro"); assert.ok(d.especialidade); }
  assert.match(dev(r, "D5").estado.explicacao, /não quer dizer que esteja parado/);
});

test("A02 D1 em atividade: tempo conta da 1ª fase de trabalho do próprio agente; além do prazo é conferência, não parada", () => {
  const d = dev(C.montar(copia()), "D1");
  assert.equal(d.estado.chave, "em_atividade");
  assert.equal(d.atividade.codigo, "ORD-FICT-A1");
  assert.equal(d.atividade.texto.startsWith("Montar a tela fictícia"), true, "cabeçalho DESTINATÁRIO removido");
  assert.equal(d.tempo.tipo, "em_atividade"); assert.equal(d.tempo.ms, 4.5 * 3600000);
  assert.equal(d.acimaDoPrazo, true); assert.match(d.estado.rotulo, /além do prazo/); assert.match(d.estado.explicacao, /não indica parada/);
  assert.equal(d.papel, "executor"); assert.ok(d.fontes.includes("Registro de Agentes (D7)"));
  assert.equal(d.ultimaAtualizacao.fonte, "Central", "a fase própria (há 4 h) é mais nova que o envio ao repositório (há 10 h)");
  assert.equal(d.ultimaAtualizacao.em, BASE.central.ordens[0].atividade[4].em);
});

test("A03 ordens: controle fica fora; pendentes, em execução, impedidas, concluídas e canceladas", () => {
  const d = dev(C.montar(copia()), "D1");
  assert.deepEqual(d.ordens, { pendentes: 0, emExecucao: 1, impedidas: 0, concluidas: 2, canceladas: 1 });
});

test("A04 progresso por demanda = concluídas ÷ (total − canceladas)", () => {
  const d = dev(C.montar(copia()), "D1");
  const alfa = d.demandas.find((x) => x.tarefa === "TSK-FICT-ALFA");
  assert.equal(alfa.total, 4); assert.equal(alfa.canceladas, 1); assert.equal(alfa.concluidas, 2); assert.equal(alfa.pct, 67);
  const so = C.montar({ central: { ordens: [{ codigo: "O1", para: "dev1-claude", estado: "cancelada", tarefa: "T", atividade: [] }] } });
  assert.equal(dev(so, "D1").demandas[0].pct, null, "só canceladas: sem porcentagem inventada");
});

test("A05 entregas aguardando aprovação: decisão de teste técnico não conta; decisão sem classe conta", () => {
  const d = dev(C.montar(copia()), "D1");
  assert.deepEqual(d.entregas.map((x) => x.tarefa), ["TSK-FICT-ENTREGA"]);
  assert.equal(d.entregas[0].decisao, 902);
  assert.equal(dev(C.montar(copia()), "D4").entregas, null, "fora da Central: não registrado, e não zero");
});

test("A06 D2 impedido: motivo do último impedimento, sem cifra e sem o prefixo 'central:'", () => {
  const d = dev(C.montar(copia()), "D2");
  assert.equal(d.estado.chave, "impedido");
  assert.equal(d.impedimentos.length, 1);
  assert.equal(d.impedimentos[0].motivo, "agente bloqueado pela política: exemplo fictício de bloqueio [cifra guardada]");
  assert.equal(d.impedimentos[0].por, "Central");
  assert.match(d.estado.explicacao, /^Motivo: agente bloqueado/);
});

test("A07 D3: ordem pendente com canal desligado = 'não entregue'; 'parado' só porque a Central marcou, com fonte", () => {
  const d = dev(C.montar(copia()), "D3");
  assert.equal(d.estado.chave, "aguardando_entrega"); assert.equal(d.naoEntregues, 1);
  assert.match(d.estado.explicacao, /canal está desligado/);
  assert.doesNotMatch(d.estado.rotulo, /parad/i);
  assert.match(d.estado.centralParado, /A Central marcou .*batimento/);
  const sem = copia(); sem.resumo.agentes[2].situacao = "disponivel";
  assert.equal(dev(C.montar(sem), "D3").estado.centralParado, undefined);
});

test("A08 fora da Central: atividade e última atualização vêm do repositório; quem não tem sinal não vira 'parado'", () => {
  const r = C.montar(copia());
  const d4 = dev(r, "D4");
  assert.equal(d4.naCentral, false); assert.equal(d4.estado.chave, "fora_central"); assert.match(d4.estado.rotulo, /ativo no repositório/);
  assert.equal(d4.atividade.ramo, "claude/d4-exemplo"); assert.equal(d4.atividade.demanda, 101);
  assert.equal(d4.ultimaAtualizacao.fonte, "repositório"); assert.equal(d4.tempo.tipo, "atualizado");
  assert.equal(d4.ordens, null);
  const d5 = dev(r, "D5");
  assert.equal(d5.tempo.tipo, "sem_registro"); assert.match(d5.estado.explicacao, /não quer dizer que esteja parado/);
  assert.equal(dev(r, "D7").papel, "infraestrutura"); assert.equal(dev(r, "D7").situacaoRegistro, "proposto");
});

test("A09 regra: nenhum rótulo diz 'parado', em nenhuma combinação de falta de sinal", () => {
  const casos = [copia(), C.montar({}) && {}, (() => { const x = copia(); x.repositorio = []; x.central.ordens = []; return x; })(),
    (() => { const x = copia(); x.agora = "2027-03-01T00:00:00Z"; return x; })()];
  for (const e of casos) for (const d of C.montar(e).desenvolvedores) {
    assert.doesNotMatch(d.estado.rotulo, /parad/i, d.apelido + ": " + d.estado.rotulo);
    if (d.tempo.tipo === "sem_atualizacao" || d.tempo.tipo === "sem_registro") assert.match(d.estado.explicacao, /não (indica|quer dizer)/, d.apelido);
  }
  const velho = copia(); velho.agora = "2027-03-01T00:00:00Z";
  const d4 = dev(C.montar(velho), "D4");
  assert.equal(d4.tempo.tipo, "sem_atualizacao"); assert.match(d4.tempo.texto, /^sem atualização registrada há \d+ dias/);
});

test("A10 retomada pela Joana/Central depois de impedimento não conta como atividade do desenvolvedor", () => {
  const e = { agora: "2027-01-10T15:00:00Z", central: { ordens: [{ codigo: "O9", para: "desenvolvedor-3", estado: "pendente", tarefa: "T9", criada_em: "2027-01-10T10:00:00Z",
    atividade: [{ fase: "emitida", em: "2027-01-10T10:00:00Z", por: "joana" }, { fase: "impedimento", em: "2027-01-10T11:00:00Z", por: "central", detalhe: "central: teto" }, { fase: "retomada", em: "2027-01-10T12:00:00Z", por: "joana" }, { fase: "execucao", em: "2027-01-10T12:30:00Z", por: "joana" }] }], canais: [] } };
  const d = dev(C.montar(e), "D3");
  assert.notEqual(d.estado.chave, "em_atividade"); assert.equal(d.estado.chave, "pendente");
  assert.equal(d.ultimaAtualizacao, null, "só fases do próprio agente contam como atualização dele (Joana/Central não)");
});

test("A17 depois de impedimento e retomada, o tempo em atividade recomeça na nova sessão do agente", () => {
  const f = (fase, h, por) => ({ fase, em: new Date(Date.parse("2027-01-10T15:00:00Z") - h * 3600000).toISOString(), por });
  const e = { agora: "2027-01-10T15:00:00Z", central: { canais: [], ordens: [{ codigo: "O7", para: "dev1-claude", estado: "em_execucao", tarefa: "T7", criada_em: f("emitida", 8).em,
    atividade: [f("emitida", 8, "joana"), f("recebida", 6, "dev1-claude"), f("execucao", 5.5, "dev1-claude"), f("impedimento", 5, "central"), f("retomada", 4.8, "joana"), f("recebida", 4, "dev1-claude"), f("execucao", 3.5, "dev1-claude")] }] } };
  const d = dev(C.montar(e), "D1");
  assert.equal(d.estado.chave, "em_atividade"); assert.equal(d.tempo.ms, 4 * 3600000);
});

test("A11 batimento automático é mostrado à parte e não conta como atualização de trabalho", () => {
  const d = dev(C.montar(copia()), "D2");
  assert.ok(d.batimento && d.batimento.automatico);
  assert.notEqual(d.ultimaAtualizacao && d.ultimaAtualizacao.em, d.batimento.em);
});

test("A12 demandas da Joana: etapa X de 5, desconhecida sem porcentagem, concluídas por último, quem cita", () => {
  const r = C.montar(copia());
  assert.deepEqual(r.demandas.map((d) => d.id), [103, 101, 102]);
  const d101 = r.demandas.find((d) => d.id === 101);
  assert.equal(d101.passo, 3); assert.equal(d101.de, 5); assert.equal(d101.pct, 60); assert.deepEqual(d101.desenvolvedores, ["D4", "D7"]);
  assert.equal(r.demandas.find((d) => d.id === 103).pct, null);
  assert.equal(r.demandas.find((d) => d.id === 102).pct, 100);
});

test("A13 resumo geral bate com os cartões", () => {
  const r = C.montar(copia());
  const { emAtividade, comImpedimento, impedimentos, entregasAguardando, ordensPendentes, ordensConcluidas, foraDaCentral, comprovados, semDados, indisponiveis } = r.resumo;
  assert.deepEqual({ emAtividade, comImpedimento, impedimentos, entregasAguardando, ordensPendentes, ordensConcluidas, foraDaCentral },
    { emAtividade: 1, comImpedimento: 1, impedimentos: 1, entregasAguardando: 1, ordensPendentes: 1, ordensConcluidas: 3, foraDaCentral: ["D4", "D5", "D6", "D7", "D8"] });
  assert.deepEqual(comprovados, ["D1", "D4"]); assert.deepEqual(semDados, ["D2", "D5", "D6", "D8"]);
  assert.deepEqual(indisponiveis, ["D2", "D3", "D4", "D7"]);
  assert.deepEqual(r.resumo.maestro, { simulado: true, versao: "MAESTRO-DISTRIBUICAO/1", em: BASE.maestro.em, sugestoes: 1 });
});

test("A14 limpar: cifra, tokens longos, cabeçalho e tamanho", () => {
  assert.equal(C.limpar('ok {"k":"v"} resto'), "ok [cifra guardada]");
  assert.equal(C.limpar("token " + "a".repeat(40) + " fim"), "token […] fim");
  assert.equal(C.limpar("[nota convertida] DESTINATÁRIO: DESENVOLVEDOR 1 — Fazer X"), "Fazer X");
  assert.equal(C.limpar("DESTINATÁRIO — D2 · OD017 · Complemento"), "D2 · OD017 · Complemento");
  assert.equal(C.limpar("ab ".repeat(100), 20).length, 20);
  assert.equal(C.limpar(null), "");
});

test("A15 duração e horário da Bahia", () => {
  assert.equal(C.duracao(30 * 1000), "menos de 1 min");
  assert.equal(C.duracao(45 * 60000), "45 min");
  assert.equal(C.duracao(200 * 60000), "3 h 20 min");
  assert.equal(C.duracao(26 * 3600000), "1 dia 2 h");
  assert.equal(C.duracao(null), "—");
  assert.equal(C.quando("2026-12-21T03:14:00Z"), "21/12 00:14");
  assert.equal(C.devDoRamo("claude/d6-x"), "D6"); assert.equal(C.devDoRamo("claude/d9-x"), null); assert.equal(C.devDoRamo("d6-x"), null);
  assert.equal(C.demandaCitada("D6 · Demanda nº 20, etapa 5"), 20); assert.equal(C.demandaCitada("sem número"), null);
});

test("A16 nada do registro do D7 é exigido; cadastro com id novo também casa pelo apelido", () => {
  const e = copia(); e.registro = [{ id: "d6-novo", apelido: "D6", papel: "interface", situacao: "proposto" }];
  const d6 = dev(C.montar(e), "D6");
  assert.equal(d6.papel, "interface"); assert.equal(d6.ids[0], "d6-novo");
});

test("A18 especialidades de referência do Renato (21/12) para D4, D6 e D8", () => {
  const r = C.montar({});
  assert.equal(dev(r, "D4").especialidade, "Comunicação e integração");
  assert.equal(dev(r, "D6").especialidade, "Aprovação visual e painéis");
  assert.equal(dev(r, "D8").especialidade, "Integração e validação ponta a ponta");
  assert.equal(dev(r, "D4").especialidadeRef, true); assert.equal(dev(r, "D1").especialidadeRef, false);
});

test("A19 Maestro do D1: estado, sugestão e avisos por desenvolvedor; simulação marcada", () => {
  const r = C.montar(copia());
  const d1 = dev(r, "D1");
  assert.equal(d1.maestro.estado, "livre"); assert.equal(d1.maestro.simulado, true);
  assert.deepEqual(d1.maestro.sugestoes.map((x) => x.demanda), ["DM-FICT-1"]);
  assert.ok(d1.fontes.includes("Maestro (D1)")); assert.deepEqual(d1.areas, ["backend", "mcp"]);
  assert.equal(d1.disponibilidade.chave, "disponivel"); assert.equal(d1.disponibilidade.motivos[0].fonte, "Maestro (D1 · simulação)", "simulação nunca se passa por leitura real");
  const d4 = dev(r, "D4");
  assert.equal(d4.disponibilidade.chave, "indisponivel"); assert.match(d4.disponibilidade.motivos[0].motivo, /Registro de Agentes/);
  assert.equal(d4.maestro.avisos.length, 1);
  assert.equal(dev(r, "D6").disponibilidade.chave, "a_confirmar");
  assert.equal(dev(r, "D5").maestro.estado, null, "Maestro presente, mas sem avaliação deste desenvolvedor");
  assert.equal(C.montar({}).desenvolvedores[0].maestro, null, "sem Maestro, sem bloco");
});

test("A20 Registro do D7 inteiro (REGISTRO-AGENTES/2): situação, bloqueio, tipos e especialidades", () => {
  const n = C.normalizarCadastro({ versao: "REGISTRO-AGENTES/2", id: "desenvolvedor-2", apelido: "D2", papel: "executor", situacao: "suspenso",
    ordens: { tipos: ["executar"] }, limites: { bloqueado: true }, canais: [{ id: "mcanal-v2", configurado: true, habilitado: { valor: false, fonte: "HML" } }], especialidades: ["ia"] });
  assert.deepEqual(n, { id: "desenvolvedor-2", apelido: "D2", papel: "executor", situacao: "suspenso", areas: ["ia"], tipos: ["executar"], bloqueado: true, canais: [{ id: "mcanal-v2", configurado: true, habilitado: false }] });
  const e = copia(); delete e.maestro; e.registro = [{ versao: "REGISTRO-AGENTES/2", id: "desenvolvedor-2", apelido: "D2", papel: "executor", situacao: "suspenso", limites: { bloqueado: true } }];
  const d2 = dev(C.montar(e), "D2");
  assert.equal(d2.disponibilidade.chave, "indisponivel");
  assert.deepEqual(d2.disponibilidade.motivos.map((m) => m.fonte + ": " + m.motivo), ["Registro (D7): situação suspenso", "Registro (D7): bloqueado nos limites"]);
  const e2 = copia(); delete e2.maestro;
  assert.match(dev(C.montar(e2), "D7").disponibilidade.motivos[0].motivo, /proposto: ainda não recebe ordens/);
  assert.equal(C.normalizarCadastro(null), null);
});

test("A21 comprovada × sem dados × indisponível nunca se misturam", () => {
  const r = C.montar(copia());
  const d4 = dev(r, "D4");   // envio há 1 h, mas fora do Registro: as duas coisas aparecem, cada uma com a sua fonte
  assert.equal(d4.evidencia.chave, "comprovada"); assert.equal(d4.operacional.rotulo, "Atividade comprovada"); assert.equal(d4.disponibilidade.chave, "indisponivel");
  const d5 = dev(r, "D5");   // nada em fonte nenhuma
  assert.equal(d5.evidencia.chave, "sem_dados"); assert.equal(d5.operacional.chave, "sem_dados"); assert.equal(d5.disponibilidade.chave, "sem_dados");
  const d7 = dev(r, "D7");   // envio há 20 h (antigo) e cadastro proposto
  assert.equal(d7.evidencia.chave, "antiga"); assert.equal(d7.operacional.chave, "indisponivel");
  const d6 = dev(r, "D6");   // sem envio e Maestro "a confirmar": não vira indisponível nem comprovada
  assert.equal(d6.operacional.chave, "sem_dados"); assert.equal(d6.disponibilidade.chave, "a_confirmar");
  const d3 = dev(r, "D3");   // canal desligado + marcado pela Central: indisponível com duas fontes de motivo
  assert.deepEqual(d3.disponibilidade.motivos.map((m) => m.fonte), ["Central", "Central"]);
  for (const d of r.desenvolvedores) {
    if (d.operacional.chave === "comprovada" || d.operacional.chave === "em_atividade") assert.ok(d.evidencia.chave === "comprovada", d.apelido);
    if (d.operacional.chave === "sem_dados") assert.equal(d.evidencia.chave, "sem_dados", d.apelido);
    if (d.operacional.chave === "indisponivel") assert.equal(d.disponibilidade.chave, "indisponivel", d.apelido);
  }
});

test("A22 progresso comprovado: só conclusão escrita pelo próprio agente; entrega lida da linha ENTREGA", () => {
  const d1 = dev(C.montar(copia()), "D1");
  assert.equal(d1.progressoComprovado.concluidas, 2); assert.equal(d1.progressoComprovado.total, 3); assert.equal(d1.progressoComprovado.pct, 67);
  assert.deepEqual(d1.progressoComprovado.entregas.map((x) => [x.codigo, x.ramo, x.commit]), [["ORD-FICT-A2", "claude/d1-exemplo", "abcdef1234"]]);
  const e = { agora: "2027-01-10T15:00:00Z", central: { canais: [], ordens: [{ codigo: "OX", para: "desenvolvedor-3", estado: "concluida", tarefa: "T", atividade: [{ fase: "conclusao", em: "2027-01-10T10:00:00Z", por: "central" }] }] } };
  assert.equal(dev(C.montar(e), "D3").progressoComprovado.concluidas, 0, "concluída sem registro do próprio agente não é comprovada");
  const d4 = dev(C.montar(copia()), "D4");
  assert.equal(d4.progressoComprovado.tipo, "repositorio"); assert.equal(d4.progressoComprovado.envios7d, 2);
  assert.equal(dev(C.montar(copia()), "D5").progressoComprovado.tipo, "sem_dados");
  assert.deepEqual(C.lerEntrega("x ENTREGA: repo=a/b ramo=c commit=1234567"), { repo: "a/b", ramo: "c", commit: "1234567" }); assert.equal(C.lerEntrega("sem linha"), null); assert.equal(C.lerEntrega("ENTREGA: repo=a/b ramo=c commit=pendente"), null, "commit precisa ser hash");
});

test("A23 aviso do Maestro com vários desenvolvedores (\"D4, D8\") chega a cada um; sem Maestro nada muda", () => {
  const r = C.montar(copia());
  assert.equal(dev(r, "D4").maestro.avisos.length, 1); assert.equal(dev(r, "D8").maestro.avisos.length, 1); assert.equal(dev(r, "D1").maestro.avisos.length, 0);
  const e = copia(); delete e.maestro;
  const s = C.montar(e);
  assert.equal(s.resumo.maestro, null);
  for (const d of s.desenvolvedores) assert.equal(d.maestro, null, d.apelido);
  assert.ok(!dev(s, "D6").disponibilidade.motivos.some((m) => /^Maestro/.test(m.fonte)));
});

test("A24 impedimento vencido só com evidência: tarefa encerrada (V1), ordem que cita e foi concluída (V2), condição temporária + retomada (V3); só o tempo não basta", () => {
  const T = (h) => new Date(Date.parse("2027-01-10T15:00:00Z") - h * 3600000).toISOString();
  const o = (codigo, estado, tarefa, texto, at) => ({ codigo, para: "dev1-claude", tipo: "executar", estado, tarefa, texto, criada_em: at[0][1], atualizada_em: at[at.length - 1][1],
    atividade: at.map(([fase, em, por, detalhe]) => ({ fase, em, por, detalhe: detalhe || "" })) });
  const base = (ordens, tarefas = []) => ({ agora: "2027-01-10T15:00:00Z", central: { canais: [], ordens }, resumo: { agentes: [], tarefas, decisoes: [] } });
  const im = (r) => dev(C.montar(r), "D1");
  // V1
  let d = im(base([o("I1", "impedida", "TF1", "x", [["emitida", T(30), "joana"], ["impedimento", T(29), "dev1-claude", "falta acesso"]])], [{ id: "TF1", estado: "concluida", executor: "dev1-claude" }]));
  assert.equal(d.impedimentos.length, 0); assert.equal(d.impedimentosVencidos[0].evidencia.regra, "V1");
  d = im(base([o("I1", "impedida", "TF1", "x", [["emitida", T(30), "joana"], ["impedimento", T(29), "dev1-claude", "falta acesso"]])], [{ id: "TF1", estado: "em_andamento", executor: "dev1-claude" }]));
  assert.equal(d.impedimentos.length, 1, "tarefa ainda aberta não vence o impedimento");
  // V2: outra ordem cita I2 e foi concluída pelo próprio agente DEPOIS do impedimento
  d = im(base([o("I2", "impedida", "TF2", "x", [["emitida", T(30), "joana"], ["impedimento", T(29), "dev1-claude", "falta acesso"]]),
    o("R2", "concluida", "TF2", "refazer I2 com acesso", [["emitida", T(20), "joana"], ["recebida", T(19), "dev1-claude"], ["conclusao", T(18), "dev1-claude"]])]));
  assert.equal(d.impedimentos.length, 0); assert.equal(d.impedimentosVencidos[0].evidencia.regra, "V2");
  // concluída ANTES do impedimento não prova nada
  d = im(base([o("I2", "impedida", "TF2", "x", [["emitida", T(30), "joana"], ["impedimento", T(10), "dev1-claude", "falta acesso"]]),
    o("R2", "concluida", "TF2", "refazer I2", [["emitida", T(20), "joana"], ["recebida", T(19), "dev1-claude"], ["conclusao", T(18), "dev1-claude"]])]));
  assert.equal(d.impedimentos.length, 1, "conclusão anterior ao impedimento não o vence");
  // V3: temporária da Central + o agente trabalhou depois da liberação
  const tmp = (det) => o("I3", "impedida", "TF3", "x", [["emitida", T(40), "joana"], ["impedimento", T(39), "central", det]]);
  const depois = o("W3", "em_execucao", "TF3", "outra", [["emitida", T(5), "joana"], ["recebida", T(4), "dev1-claude"]]);
  d = im(base([tmp("validade insuficiente: a ordem vence às 10:00Z"), depois]));
  assert.equal(d.impedimentosVencidos[0].evidencia.regra, "V3"); assert.match(d.impedimentosVencidos[0].evidencia.texto, /voltou a trabalhar/);
  // só o tempo: temporária, liberação passou, nenhuma retomada → continua atual, com nota
  d = im(base([tmp("intervalo mínimo do canal (30 min) desde o último acionamento")]));
  assert.equal(d.impedimentos.length, 1); assert.match(d.impedimentos[0].nota, /não há registro de retomada/);
  // trabalho só ANTES do impedimento não prova retomada
  const antes = o("W0", "concluida", "TF3", "anterior", [["emitida", T(60), "joana"], ["recebida", T(59), "dev1-claude"], ["conclusao", T(58), "dev1-claude"]]);
  d = im(base([tmp("validade insuficiente: a ordem vence às 10:00Z"), antes]));
  assert.equal(d.impedimentos.length, 1, "atividade anterior ao impedimento não o vence");
  // "libera às": trabalho ANTES da liberação não conta
  d = im(base([tmp("teto das últimas 24 h atingido (3 de 3); libera às 10/01 13:00 (Bahia)"), depois]));   // 13:00 Bahia = 16:00Z, depois de T(4)=11:00Z
  assert.equal(d.impedimentos.length, 1, "retomada antes da liberação não prova");
  // impedimento escrito pelo próprio agente não é "temporário da Central"
  d = im(base([o("I4", "impedida", "TF4", "x", [["emitida", T(40), "joana"], ["impedimento", T(39), "dev1-claude", "intervalo mínimo do canal"]]), depois]));
  assert.equal(d.impedimentos.length, 1);
  // fixture: C3 do D3 vencido por V3; o resumo não conta vencidos
  const r = C.montar(copia());
  assert.deepEqual(dev(r, "D3").impedimentosVencidos.map((x) => [x.codigo, x.evidencia.regra]), [["ORD-FICT-C3", "V3"]]);
  assert.equal(r.resumo.impedimentos, 1); assert.equal(r.resumo.impedimentosVencidos, 1);
});

test("A25 cinco situações separadas: trabalhando agora, última comprovada, disponível, impedido, sem informação atual", () => {
  const r = C.montar(copia());
  assert.deepEqual(r.resumo.quadro, { trabalhando: ["D1"], comprovada: ["D4"], impedido: ["D2"], sem_info: ["D3", "D5", "D6", "D7", "D8"] });
  assert.deepEqual(r.resumo.disponiveis, ["D1"]);
  assert.equal(dev(r, "D1").quadro.dispRotulo, "Disponível para novas ordens");
  assert.equal(dev(r, "D5").quadro.dispRotulo, "Disponibilidade não informada", "sem afirmação de fonte não se presume disponível");
  // ordem em execução, mas o último registro do agente é antigo: não é "trabalhando agora"
  const e = copia(); e.agora = "2027-01-11T15:00:00Z";
  const d1 = dev(C.montar(e), "D1");
  assert.equal(d1.estado.chave, "em_atividade"); assert.equal(d1.quadro.principal.chave, "sem_info");
  for (const d of r.desenvolvedores) assert.ok(!/parad/i.test(d.quadro.principal.rotulo + d.quadro.principal.sub), d.apelido);
});

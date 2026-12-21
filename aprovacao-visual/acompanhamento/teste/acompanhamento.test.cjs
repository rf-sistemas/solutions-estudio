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
  assert.deepEqual(r.resumo, { emAtividade: 1, comImpedimento: 1, impedimentos: 1, entregasAguardando: 1, ordensPendentes: 1, ordensConcluidas: 3, foraDaCentral: ["D4", "D5", "D6", "D7", "D8"] });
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

// Acompanhamento por demanda (D6, 21/12/2026). Uso: node --test aprovacao-visual/acompanhamento/por-demanda/teste/demandas.test.cjs
// Só dados fictícios.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const D = require("../demandas-acompanhamento.js");
const F = require("./exemplo-demandas.js");
const copia = () => JSON.parse(JSON.stringify(F));
const monta = (e, o) => D.montar(e || copia(), o);
const dem = (r, id) => r.demandas.find((x) => x.id === id);

test("P01 os dez campos pedidos existem em toda demanda, com fonte e horário", () => {
  const r = monta();
  assert.equal(r.formato, "ACOMPANHAMENTO-DEMANDAS/1");
  for (const d of r.demandas) {
    for (const k of ["responsavel", "inicio", "etapa", "tempo", "ultima", "dependencias", "entregas", "auditoria", "aprovacao", "proxima"]) assert.ok(k in d, d.id + " sem " + k);
    if (d.ultima) { assert.ok(d.ultima.fonte); assert.ok(Date.parse(d.ultima.em)); }
    assert.ok(d.proxima.texto && d.proxima.regra);
    assert.match(d.proxima.nota, /não emite ordem/);
  }
});

test("P02 sem percentual em lugar nenhum: etapa é a da fonte (passo X de 5)", () => {
  const r = monta();
  const json = JSON.stringify(r) + JSON.stringify(D.resumoParaJoana(r));
  assert.ok(!/"pct"|\d+\s?%/.test(json), "não pode haver percentual");
  const d = dem(r, 101);
  assert.deepEqual([d.etapa.rotulo, d.etapa.passo, d.etapa.de, d.etapa.fonte], ["Em teste", 3, 5, "demanda (status)"]);
  assert.equal(dem(r, 103).etapa.passo, null, "status fora da lista não ganha passo inventado");
});

test("P03 responsável atual só com ordem ou sessão aberta; auditor aberto é revisão", () => {
  const r = monta();
  assert.deepEqual([dem(r, 101).responsavel.tipo, dem(r, 101).responsavel.devs], ["atual", ["D4"]]);
  assert.deepEqual(dem(r, 101).responsavel.revisao, ["D5"]);
  assert.match(dem(r, 101).responsavel.nota, /revisão com D5/);
  assert.deepEqual([dem(r, 104).responsavel.tipo, dem(r, 104).responsavel.devs], ["atual", ["D1"]]);
  assert.equal(dem(r, 107).responsavel.tipo, "atual");          // D2 com ordem impedida (aberta)
  assert.equal(dem(r, 106).responsavel.tipo, "ultimo");         // D6 entregou; nada aberto
  assert.match(dem(r, 106).responsavel.nota, /nenhuma ordem ou sessão aberta/);
  assert.equal(dem(r, 108).responsavel.tipo, "indicado");
  assert.deepEqual(dem(r, 108).responsavel.devs, ["D2", "D3"]);
  assert.equal(dem(r, 109).responsavel.tipo, "coordenacao");
  assert.equal(dem(r, 105).responsavel.tipo, "nenhum");
  // só auditor com sessão aberta → ele mesmo (não some)
  const e = copia(); e.sessoes = e.sessoes.filter((s) => s.dev !== "D4");
  assert.deepEqual(dem(monta(e), 101).responsavel.devs, ["D5"]);
});

test("P04 citação solta de Dn no histórico não vira indicação; só distribuição/atribuição", () => {
  const e = copia(); e.demandas.push({ id: 120, titulo: "x", status: "registrada", criado_em: "2027-01-10T10:00:00Z", atualizado_em: "2027-01-10T10:00:00Z",
    eventos: [{ quando: "2027-01-10T10:00:00Z", por: "joana", texto: "Não interromper D2 nem iniciar escopo novo." }] });
  assert.equal(dem(monta(e), 120).responsavel.tipo, "nenhum");
});

test("P05 início, tempo em execução e última atualização vêm das evidências", () => {
  const r = monta();
  const d = dem(r, 104);
  assert.equal(d.inicio.trabalho, "2027-01-10T09:48:00.000Z");  // 1ª fase de trabalho escrita pelo próprio agente (recebida), não a emissão
  assert.match(d.inicio.fonteTrabalho, /ORD-FICT-D104.*D1/);
  assert.equal(d.tempo.tipo, "em_execucao");
  assert.equal(d.ultima.em, "2027-01-10T13:30:00.000Z"); assert.match(d.ultima.fonte, /andamento/);
  const n = dem(r, 105);
  assert.equal(n.tempo.tipo, "sem_inicio"); assert.equal(n.inicio.trabalho, null);
  assert.match(dem(r, 102).tempo.texto, /^durou/);
});

test("P06 esquecida: só sem registro de NENHUMA fonte acima do limite (configurável)", () => {
  assert.deepEqual(monta().contagem.esquecidas, [105]);
  const curta = monta(copia(), { esquecidaH: 24 }).contagem.esquecidas.sort();
  assert.deepEqual(curta, [105, 106, 108]);
  assert.ok(!monta(copia(), { esquecidaH: 24 }).contagem.esquecidas.includes(102), "encerrada nunca é esquecida");
  // um commit recente citando a demanda tira o sinal
  const e = copia(); e.repositorio.push({ repo: "x/y", ramo: "claude/d6-z", sha: "1111111", em: "2027-01-10T14:00:00Z", titulo: "D6 · Demanda 105 · começo" });
  assert.ok(!dem(monta(e), 105).sinais.esquecida);
});

test("P07 atrasada só com prazo da fonte; sem prazo = 'não calculável'", () => {
  const r = monta();
  assert.deepEqual(r.contagem.atrasadas.sort(), [104, 110]);
  assert.match(dem(r, 104).atraso.itens[0].texto, /prazo de execução do D1: 2 h/);
  assert.match(dem(r, 110).atraso.itens[0].texto, /prazo da demanda/);
  assert.match(dem(r, 106).atraso.texto, /não calculável/);
  // sem prazo do agente, a mesma ordem não atrasa
  const e = copia(); e.resumo.agentes.forEach((a) => delete a.prazo_execucao_min);
  assert.ok(!dem(monta(e), 104).sinais.atrasada);
  // sessão com sinal combinado vencido atrasa
  const s = copia(); s.sessoes.push({ formato: "SESSAO-MANUAL/1", sessao_id: "m-111", dev: "D7", tipo: "inicio", em: "2027-01-10T12:00:00Z", demanda: 111, proximo_sinal_min: 30, texto: "teste" });
  s.demandas.push({ id: 111, titulo: "s", status: "em_desenvolvimento", criado_em: "2027-01-10T11:00:00Z", atualizado_em: "2027-01-10T11:00:00Z" });
  assert.ok(dem(monta(s), 111).sinais.atrasada);
});

test("P08 sem responsável e próxima ação de designar; condição de início no histórico muda a ação", () => {
  const r = monta();
  assert.deepEqual(r.contagem.semResponsavel.sort(), [103, 105]);
  assert.match(dem(r, 105).proxima.texto, /designar um responsável/);
  const e = copia(); e.demandas.find((x) => x.id === 105).eventos.push({ quando: "2026-12-31T13:00:00Z", por: "joana", texto: "Executar somente após a validação da demanda 104." });
  assert.match(dem(monta(e), 105).proxima.texto, /condição para iniciar/);
  assert.ok(!monta().contagem.semResponsavel.includes(106), "aguardando validação não é sem responsável");
});

test("P09 dependências e impedimentos: atual (Central/sessão) separado do registro no histórico", () => {
  const r = monta();
  const d = dem(r, 107);
  assert.ok(d.sinais.impedida);
  assert.equal(d.dependencias[0].atual, true); assert.equal(d.dependencias[0].tipo, "impedimento");
  assert.match(d.dependencias[0].texto, /credencial/);
  assert.match(d.proxima.texto, /resolver o impedimento/);
  const a = dem(r, 101);
  assert.ok(a.dependencias.some((x) => x.atual && x.tipo === "dependencia" && x.quem === "D5"));
  assert.ok(!a.sinais.impedida, "aguardando não é impedimento");
});

test("P10 entregas: conclusão da Central/sessão e envio ao ramo (rotulado), mais nova primeiro", () => {
  const r = monta();
  const e = dem(r, 106).entregas;
  assert.equal(e[0].dev, "D6"); assert.match(e[0].nota, /não é aprovação/);
  assert.equal(dem(r, 102).entregas[0].fonte, "sessão manual manual-d6-ficticia");
  assert.equal(dem(r, 102).entregas[0].entrega.commit, "1234abc");
});

test("P11 auditoria e correções: não apto sem correção depois = correção pendente; correção posterior limpa", () => {
  const r = monta();
  const d = dem(r, 107);
  assert.equal(d.auditoria.ultima.resultado, "não apto"); assert.equal(d.auditoria.ultima.dev, "D5");
  assert.ok(d.sinais.correcaoPendente);
  assert.equal(dem(r, 106).auditoria.ultima.resultado, "apto"); assert.equal(dem(r, 106).auditoria.ultima.dev, "D3");
  const e = copia(); e.repositorio.push({ repo: "x/y", ramo: "claude/d8-fila-107", sha: "c0c0c0c", em: "2027-01-10T12:00:00Z", titulo: "D8 · Demanda 107 · correções do parecer do D5" });
  const c = dem(monta(e), 107);
  assert.ok(!c.sinais.correcaoPendente); assert.equal(c.auditoria.correcoes[0].dev, "D8");
  // correção ANTES do parecer não conta
  const f = copia(); f.repositorio.push({ repo: "x/y", ramo: "claude/d8-fila-107", sha: "c0c0c0d", em: "2027-01-09T10:00:00Z", titulo: "D8 · Demanda 107 · correção antiga" });
  assert.ok(dem(monta(f), 107).sinais.correcaoPendente);
});

test("P12 aprovação pendente: status da fonte, pedido no histórico; aprovação posterior encerra o pedido", () => {
  const r = monta();
  assert.deepEqual(r.contagem.aguardandoAprovacao, [106]);
  const e = copia(); const d = e.demandas.find((x) => x.id === 104);
  d.eventos.push({ quando: "2027-01-10T12:00:00Z", por: "joana", texto: "Entrega parcial enviada; aguardando aprovação do Renato." });
  assert.ok(dem(monta(e), 104).aprovacao.pendente);
  d.eventos.push({ quando: "2027-01-10T13:00:00Z", por: "joana", texto: "Renato aprovou a entrega parcial." });
  const x = dem(monta(e), 104);
  assert.ok(!x.aprovacao.pendente); assert.match(x.aprovacao.texto, /última aprovação/);
  // "validada" não é aprovação (ex.: "após conclusão validada da comunicação")
  const g = copia(); g.demandas.find((y) => y.id === 108).eventos.push({ quando: "2027-01-09T09:00:00Z", por: "joana", texto: "Só depois da conclusão validada da comunicação." });
  assert.equal(dem(monta(g), 108).aprovacao.ultima, null);
});

test("P13 conversa pelo Estúdio: mensagem do solicitante sem resposta vira 'responder'", () => {
  const r = monta();
  const d = dem(r, 109);
  assert.ok(d.semResposta); assert.match(d.proxima.texto, /responder a mensagem/);
  const e = copia(); e.demandas.find((x) => x.id === 109).eventos.push({ quando: "2027-01-10T14:30:00Z", por: "joana:estudio", texto: "Respondido." });
  const c = dem(monta(e), 109);
  assert.ok(!c.semResposta); assert.match(c.proxima.texto, /encerrar ou encaminhar/);
});

test("P14 etapa da fonte desatualizada é apontada (não corrigida por conta própria)", () => {
  const e = copia(); e.repositorio.push({ repo: "x/y", ramo: "claude/d7-a", sha: "2222222", em: "2027-01-10T14:00:00Z", titulo: "D7 · Demanda nº 108 · começo" });
  const d = dem(monta(e), 108);
  assert.equal(d.etapa.rotulo, "Registrada");
  assert.match(d.etapa.nota, /atualizar o status/);
  assert.equal(d.responsavel.tipo, "ultimo");
});

test("P15 ordem: problemas primeiro, encerradas no fim; contagem só das abertas", () => {
  const r = monta();
  const pos = (id) => r.demandas.findIndex((x) => x.id === id);
  assert.ok(Object.values(r.demandas[0].sinais).some(Boolean), "a primeira tem sinal");
  assert.ok(pos(107) < pos(104) && pos(104) < pos(101) && pos(106) < pos(101), "com sinal antes de sem sinal");
  assert.equal(r.demandas[r.demandas.length - 1].encerrada, true);
  assert.equal(r.contagem.abertas + r.contagem.encerradas, r.contagem.total);
});

test("P16 resumo para a Joana: texto e JSON, só abertas no texto, sem percentual", () => {
  const j = D.resumoParaJoana(monta());
  assert.equal(j.formato, "ACOMPANHAMENTO-DEMANDAS/1");
  assert.match(j.texto, /Demanda 107 · Fila fictícia com apontamentos \[impedida, correção pendente\]/);
  assert.ok(!/Demanda 102 ·/.test(j.texto), "encerrada fica fora do texto");
  assert.equal(j.demandas.length, 10);
  assert.ok(j.demandas.every((x) => !("pct" in x)));
});

test("P17 entradas incompletas não quebram (sem central, sem sessões, eventos como número, datas ruins)", () => {
  const r = D.montar({ agora: "2027-01-10T15:00:00Z", demandas: [{ id: 1, titulo: "só o registro", status: "registrada", eventos: 3, atualizado_em: "lixo" }, { titulo: "sem id" }] });
  assert.equal(r.demandas.length, 1);
  assert.equal(r.demandas[0].responsavel.tipo, "nenhum");
  assert.equal(r.demandas[0].ultima, null);
  assert.ok(!r.demandas[0].sinais.esquecida, "sem nenhum horário não se afirma esquecida");
  assert.deepEqual(D.montar({}).demandas, []);
});

test("P18 só leitura: a entrada não é alterada", () => {
  const e = copia(); const antes = JSON.stringify(e);
  monta(e); D.resumoParaJoana(monta(e));
  assert.equal(JSON.stringify(e), antes);
});

test("P19 contraprovas de regra: fase escrita pela Central não é início; conclusão só com ordem concluída; nova auditoria apta limpa a pendência", () => {
  const e = copia();
  e.central.ordens.push({ codigo: "ORD-FICT-X105", para: "dev1-claude", tipo: "executar", estado: "pendente", texto: "Demanda 105 — tentativa", criada_em: "2027-01-10T12:00:00Z",
    atividade: [{ fase: "emitida", em: "2027-01-10T12:00:00Z", por: "joana" }, { fase: "recebida", em: "2027-01-10T12:01:00Z", por: "central" }] });
  e.central.ordens.push({ codigo: "ORD-FICT-X108", para: "desenvolvedor-2", tipo: "executar", estado: "em_execucao", texto: "Demanda 108 — reaberta", criada_em: "2027-01-10T11:00:00Z",
    atividade: [{ fase: "recebida", em: "2027-01-10T11:00:00Z", por: "desenvolvedor-2" }, { fase: "conclusao", em: "2027-01-10T12:00:00Z", por: "desenvolvedor-2", detalhe: "ENTREGA: repo=x/y ramo=claude/d2-a commit=abcdef1" }] });
  e.repositorio.push({ repo: "x/y", ramo: "claude/d5-auditoria-107", sha: "d5d5d5e", em: "2027-01-10T13:00:00Z", titulo: "D5 · Demanda 107 · nova auditoria: APTO" });
  e.demandas.push({ id: 130, titulo: "validação sem trabalho", status: "aguardando_validacao", criado_em: "2027-01-10T10:00:00Z", atualizado_em: "2027-01-10T10:00:00Z",
    eventos: [{ quando: "lixo", por: "joana", texto: "data inválida" }] });
  const r = monta(e);
  const a = dem(r, 105);
  assert.equal(a.responsavel.tipo, "atual"); assert.equal(a.inicio.trabalho, null, "recebida escrita pela Central não conta");
  assert.equal(dem(r, 108).entregas.length, 0, "conclusão em ordem não concluída não é entrega");
  assert.ok(!dem(r, 107).sinais.correcaoPendente, "auditoria apta posterior");
  const v = dem(r, 130);
  assert.equal(v.responsavel.tipo, "validacao"); assert.ok(!v.sinais.semResponsavel);
  assert.equal(v.eventos, 0, "evento sem data válida é ignorado");
  assert.ok(dem(monta(), 101).dependencias.some((x) => x.tipo === "registro" && /aguardando a entrega/.test(x.texto)), "registro de dependência no histórico");
});

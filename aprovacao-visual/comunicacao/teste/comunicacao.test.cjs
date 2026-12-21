// Núcleo do monitoramento da comunicação da Joana. Uso: node --test aprovacao-visual/comunicacao/teste/comunicacao.test.cjs
const { test } = require("node:test"), assert = require("node:assert/strict"), C = require("../comunicacao-core.js");
const T0 = Date.parse("2026-12-21T20:00:00Z"), t = (s) => new Date(T0 + s * 1000).toISOString();
const M = (seq, s, tipo = "mensagem_solicitante") => ({ seq, tipo, autor: "solicitante", em: t(s) }), R = (seq, s, x = {}) => ({ seq, tipo: "resposta_joana", autor: "joana", em: t(s), ...x });
const an = (eventos, x = {}) => C.analisar({ agora: t(x.agora ?? 600), protocolos: [{ protocolo: "DEM-1", projeto: "p", eventos }], ...x, ...(x.agora !== undefined ? { agora: t(x.agora) } : {}) });
const de = (a, seq) => a.mensagens.find((m) => m.seq === seq);
const med = (toque, vis, x = {}) => ({ protocolo: "DEM-1", toque_em: t(toque), registro_ms: 400, resposta_visivel_ms: vis, ...x });

test("C-01 servidor e tela separados: total do aparelho − servidor, sem comparar relógios", () => {
  const m = de(an([M(1, 0), R(2, 2)], { medidas: [med(-0.2, 3000, { seq_mensagem: 1, seq_resposta: 2 })] }), 1);
  assert.deepEqual([m.servidor_ms, m.tela_ms, m.total_ms, m.situacao], [2000, 1000, 3000, "no_prazo"]);
});
test("C-02 sem medição: tela e total vazios, meta conferida só pelo servidor", () => {
  const m = de(an([M(1, 0), R(2, 2)]), 1); assert.deepEqual([m.tela_ms, m.total_ms, m.base, m.situacao], [null, null, "servidor", "no_prazo"]);
});
test("C-03 meta de 15 s é máxima: 15,000 s está dentro; 15,001 s está fora", () => {
  assert.equal(de(an([M(1, 0), R(2, 15)]), 1).situacao, "no_prazo"); assert.equal(de(an([M(1, 0), R(2, 15.001)]), 1).situacao, "atrasada");
});
test("C-04 causa do atraso: servidor, tela, os dois, e a soma", () => {
  const f = (srv, total) => { const m = de(an([M(1, 0), R(2, srv)], { medidas: [med(0, total * 1000, { seq_mensagem: 1 })] }), 1); return [m.situacao, m.causa]; };
  assert.deepEqual(f(20, 21), ["atrasada", "servidor"]); assert.deepEqual(f(2, 19), ["atrasada", "tela"]); assert.deepEqual(f(20, 40), ["atrasada", "servidor e tela"]); assert.deepEqual(f(9, 16), ["atrasada", "servidor"]);
});
test("C-05 mensagem aberta: aguardando → atrasada agora → sem resposta (15 s e 120 s)", () => {
  for (const [s, e] of [[15, "aguardando"], [16, "atraso_em_curso"], [120, "atraso_em_curso"], [121, "sem_resposta"]]) assert.equal(de(an([M(1, 0)], { agora: s }), 1).situacao, e, s + " s");
});
test("C-06 recebimento, trecho, análise e parcial não são resposta", () => {
  for (const x of [{ natureza: "recebimento" }, { natureza: "trecho" }, { natureza: "analise" }, { parcial: true }]) assert.equal(de(an([M(1, 0), R(2, 2, x)]), 1).situacao, "sem_resposta");
  assert.equal(de(an([M(1, 0), { seq: 2, tipo: "recebimento_confirmado", autor: "sistema", em: t(1) }]), 1).situacao, "sem_resposta");
});
test("C-07 a resposta é da última mensagem; a anterior fica 'sem resposta própria' e não alerta (caso real 16/17/18)", () => {
  const a = an([M(16, 0), M(17, 8000), R(18, 8002.6)], { agora: 9000 }); assert.equal(de(a, 16).situacao, "superada"); assert.equal(de(a, 17).servidor_ms, 2600); assert.equal(a.alertas, 0);
});
test("C-08 duas mensagens em sequência e duas respostas: uma para cada; separadas por mais de 60 s, não", () => {
  const a = an([M(1, 0), M(2, 1), R(3, 2), R(4, 3)]); assert.deepEqual([de(a, 1).resposta_seq, de(a, 2).resposta_seq], [3, 4]);
  const b = an([M(1, 0), M(2, 100), R(3, 102), R(4, 180)]); assert.deepEqual([de(b, 1).resposta_seq, de(b, 2).resposta_seq], [null, 3]);
});
test("C-09 vínculo exato do servidor vale mais que a ordem", () => {
  const a = an([M(1, 0), M(2, 1), R(3, 4)], { servidor: { mensagens: [{ protocolo: "DEM-1", seq: 1, resposta_seq: 3 }] } });
  assert.deepEqual([de(a, 1).vinculo, de(a, 1).resposta_seq, de(a, 2).resposta_seq], ["exato", 3, null]);
});
test("C-10 falha: da função (classificada) e da cadeia; resposta posterior encerra a falha", () => {
  const srv = { mensagens: [{ protocolo: "DEM-1", seq: 1, falha: "o modelo recusou (429)", tentativas: 3 }] };
  const a = an([M(1, 0)], { servidor: srv, agora: 5 }); assert.equal(de(a, 1).situacao, "falha"); assert.equal(de(a, 1).motivo, "o modelo recusou (429)"); assert.equal(a.alertas, 1);
  const b = an([M(1, 0), R(2, 90)], { servidor: srv }); assert.equal(de(b, 1).situacao, "atrasada"); assert.match(de(b, 1).nota, /falha antes/); assert.equal(b.alertas, 0);
  const imp = { seq: 2, tipo: "impedimento", autor: "maestro", em: t(3) };
  assert.equal(de(an([M(1, 0), imp]), 1).situacao, "falha"); assert.equal(de(an([M(1, 0), imp, { seq: 3, tipo: "andamento", autor: "maestro", em: t(9) }]), 1).situacao, "sem_resposta");
});
test("C-11 resposta gravada que não apareceu na conversa é alerta da tela", () => {
  const a = an([M(1, 0), R(2, 2)], { naoExibidas: [{ protocolo: "DEM-1", seq: 2, desde: t(20) }] }); assert.deepEqual([de(a, 1).situacao, de(a, 1).causa, a.alertas], ["nao_exibida", "tela", 1]);
});
test("C-12 fora da conversa durante a espera: não vira atraso de tela nem entra na mediana de tela", () => {
  const a = an([M(1, 0), R(2, 2)], { medidas: [med(0, 60000, { seq_mensagem: 1, fora_ms: 55000 })] }), m = de(a, 1);
  assert.equal(m.situacao, "no_prazo"); assert.match(m.nota, /saiu da conversa/); assert.equal(C.resumir(a.mensagens).tela.n, 0);
});
test("C-13 medição 1.0.0 do D7 (sem sequência): casa pelo toque mais próximo e nunca serve a duas mensagens", () => {
  const a = an([M(1, 0), R(2, 2), M(3, 100), R(4, 102)], { medidas: [med(99.8, 2600)] }); assert.equal(de(a, 1).total_ms, null); assert.equal(de(a, 3).total_ms, 2600);
  const b = an([M(1, 0), R(2, 2), M(3, 5), R(4, 7)], { medidas: [med(4.8, 2600)] }); assert.equal(b.mensagens.filter((m) => m.total_ms !== null).length, 1);
});
test("C-14 medição incompatível é descartada, não corrigida", () => { const m = de(an([M(1, 0), R(2, 10)], { medidas: [med(0, 3000, { seq_mensagem: 1 })] }), 1); assert.equal(m.tela_ms, null); assert.match(m.nota, /descartada/); });
test("C-15 relógio do aparelho 5 min adiantado: a espera aberta é corrigida", () => {
  const md = med(299.8, 3000, { seq_mensagem: 1 }), a = an([M(1, 0), R(2, 2), M(3, 50)], { medidas: [md], agora: 360 }), m = de(a, 3);
  assert.equal(m.situacao, "aguardando"); assert.ok(Math.abs(m.aberta_ms - 10000) < 500, String(m.aberta_ms)); assert.ok(a.relogio_ms > 299000);
});
test("C-16 não enviada e queda da rota contam como alerta; queda encerrada não", () => {
  assert.equal(an([], { pendentes: [{ em: t(0), projeto: "p" }], rota: { quedas: [{ de: t(1), ate: null, erro: "x" }, { de: t(0), ate: t(1), erro: "x" }] } }).alertas, 2);
});
test("C-17 período: o que pede atenção aparece mesmo fora dele", () => {
  const a = an([M(1, 0), R(2, 2), M(3, 10)], { agora: 7200 }); assert.deepEqual(C.recortar(a, 60000).map((m) => m.seq), [3]);
});
test("C-18 resumo e filtros batem com a lista", () => {
  const a = an([M(1, 0), R(2, 2), M(3, 100), R(4, 130), M(5, 200), M(6, 300), R(7, 301), M(8, 310)], { agora: 700 }), r = C.resumir(a.mensagens);
  assert.deepEqual([r.mensagens, r.respondidas, r.no_prazo, r.atrasadas, r.sem_resposta, r.superadas], [5, 3, 2, 1, 1, 1]); assert.equal(r.servidor.mediana, 2000); assert.equal(r.servidor.pior, 30000);
  assert.deepEqual(C.filtrar(a.mensagens, "sem_resposta").map((m) => m.seq), [8, 5]);
});
test("C-19 duração por extenso", () => assert.deepEqual([1400, 14960, 136000, 3900000, null].map(C.duracao), ["1,4 s", "15 s", "2 min 16 s", "1 h 5 min", "—"]));

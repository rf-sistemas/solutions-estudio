// Núcleo do monitoramento da comunicação da Joana. Uso: node --test aprovacao-visual/comunicacao/teste/comunicacao.test.cjs
const { test } = require("node:test"), assert = require("node:assert/strict"), C = require("../comunicacao-core.js");
const T0 = Date.parse("2026-12-21T20:00:00Z"), t = (s) => new Date(T0 + s * 1000).toISOString();
const M = (seq, s, tipo = "mensagem_solicitante") => ({ seq, tipo, autor: "solicitante", em: t(s) }), R = (seq, s, x = {}) => ({ seq, tipo: "resposta_joana", autor: "joana", em: t(s), ...x });
const ra = (seq, s, de_, x = {}) => R(seq, s, { responde_a: de_, ...x }), Ac = (seq, s, resposta, estado = resposta ? "respondida" : "enviada") => ({ ...M(seq, s), acompanhamento: { estado, ...(resposta ? { resposta } : {}) } });
const an = (eventos, x = {}) => C.analisar({ agora: t(x.agora ?? 600), protocolos: [{ protocolo: "DEM-1", projeto: "p", eventos }], ...x, ...(x.agora !== undefined ? { agora: t(x.agora) } : {}) });
const de = (a, seq) => a.mensagens.find((m) => m.seq === seq);
const med = (toque, vis, x = {}) => ({ protocolo: "DEM-1", toque_em: t(toque), registro_ms: 400, resposta_visivel_ms: vis, ...x });

test("C-01 servidor e tela separados: total do aparelho − servidor, sem comparar relógios", () => {
  const m = de(an([M(1, 0), ra(2, 2, 1)], { medidas: [med(-0.2, 3000, { seq_mensagem: 1, seq_resposta: 2 })] }), 1);
  assert.deepEqual([m.servidor_ms, m.tela_ms, m.total_ms, m.situacao], [2000, 1000, 3000, "no_prazo"]);
});
test("C-02 sem medição: tela e total vazios, meta conferida só pelo servidor", () => {
  const m = de(an([M(1, 0), ra(2, 2, 1)]), 1); assert.deepEqual([m.tela_ms, m.total_ms, m.base, m.situacao], [null, null, "servidor", "no_prazo"]);
});
test("C-03 meta de 15 s é máxima: 15,000 s está dentro; 15,001 s está fora", () => {
  assert.equal(de(an([M(1, 0), ra(2, 15, 1)]), 1).situacao, "no_prazo"); assert.equal(de(an([M(1, 0), ra(2, 15.001, 1)]), 1).situacao, "atrasada");
});
test("C-04 causa do atraso: servidor, tela, os dois, e a soma", () => {
  const f = (srv, total) => { const m = de(an([M(1, 0), ra(2, srv, 1)], { medidas: [med(0, total * 1000, { seq_mensagem: 1 })] }), 1); return [m.situacao, m.causa]; };
  assert.deepEqual(f(20, 21), ["atrasada", "servidor"]); assert.deepEqual(f(2, 19), ["atrasada", "tela"]); assert.deepEqual(f(20, 40), ["atrasada", "servidor e tela"]); assert.deepEqual(f(9, 16), ["atrasada", "servidor"]);
});
test("C-05 mensagem aberta: aguardando → atrasada agora → sem resposta (15 s e 120 s)", () => {
  for (const [s, e] of [[15, "aguardando"], [16, "atraso_em_curso"], [120, "atraso_em_curso"], [121, "sem_resposta"]]) assert.equal(de(an([M(1, 0)], { agora: s }), 1).situacao, e, s + " s");
});
test("C-06 recebimento, trecho, análise e parcial não são resposta", () => {
  for (const x of [{ natureza: "recebimento" }, { natureza: "trecho" }, { natureza: "analise" }, { parcial: true }]) assert.equal(de(an([M(1, 0), R(2, 2, x)]), 1).situacao, "sem_resposta");
  assert.equal(de(an([M(1, 0), { seq: 2, tipo: "recebimento_confirmado", autor: "sistema", em: t(1) }]), 1).situacao, "sem_resposta");
});
const ver = (a, ...seqs) => seqs.map((q) => { const m = de(a, q); return [m.resposta_seq, m.vinculo, m.situacao]; });
test("C-07 duas mensagens e uma resposta, sem prova: nenhuma recebe a resposta nem tempo; ao menos uma ficou sem resposta própria", () => {
  const a = an([M(16, 0), M(17, 1), R(18, 3)], { agora: 200 }); assert.deepEqual(ver(a, 16, 17), [[null, "incerto", "incerta_falta"], [null, "incerto", "incerta_falta"]]);
  assert.deepEqual([de(a, 16).servidor_ms, de(a, 16).faixa_ms, de(a, 17).candidatas], [null, [3000, 3000], [18]]); assert.equal(a.alertas, 1, "um alerta por conjunto"); assert.equal(C.filtrar(C.recortar(a, 1000), "atencao").length, 2, "as duas aparecem no filtro, mesmo fora do período"); assert.deepEqual([a.conjuntos[0].mensagens, a.conjuntos[0].faltam], [[16, 17], 1]);
  assert.equal(an([M(16, 0), M(17, 1), R(18, 3)], { agora: 100 }).alertas, 0, "até 120 s a outra resposta ainda pode chegar"); assert.equal(an([M(16, 0), M(17, 1), R(18, 3), M(19, 190)], { agora: 200 }).alertas, 0, "a conversa seguiu");
});
test("C-08 duas mensagens e duas respostas sem prova: não falta resposta, mas a ordem não é inventada", () => {
  const a = an([M(1, 0), M(2, 1), R(3, 2), R(4, 3)]); assert.deepEqual(ver(a, 1, 2), [[null, "incerto", "incerta"], [null, "incerto", "incerta"]]); assert.equal(a.alertas, 0); assert.equal(C.resumir(a.mensagens).respondidas, 0);
});
test("C-09 vínculo informado pela função do D1 é comprovado; o da ordem não é", () => {
  const a = an([M(1, 0), M(2, 1), R(3, 4)], { servidor: { mensagens: [{ protocolo: "DEM-1", seq: 1, resposta_seq: 3 }] } });
  assert.deepEqual([de(a, 1).vinculo, de(a, 1).comprovado, de(a, 1).resposta_seq, de(a, 2).situacao], ["funcao", true, 3, "sem_resposta"]);
  const b = de(an([M(1, 0), R(2, 2)]), 1); assert.deepEqual([b.vinculo, b.comprovado, b.classe], ["ordem", false, "estimada"]);
});
test("C-10 falha: da função (classificada) e da cadeia; resposta posterior encerra a falha", () => {
  const srv = { mensagens: [{ protocolo: "DEM-1", seq: 1, falha: "o modelo recusou (429)", tentativas: 3 }] };
  const a = an([M(1, 0)], { servidor: srv, agora: 5 }); assert.equal(de(a, 1).situacao, "falha"); assert.equal(de(a, 1).motivo, "o modelo recusou (429)"); assert.equal(a.alertas, 1);
  const b = an([M(1, 0), ra(2, 90, 1)], { servidor: srv }); assert.equal(de(b, 1).situacao, "atrasada"); assert.match(de(b, 1).nota, /falha antes/); assert.equal(b.alertas, 0);
  const imp = { seq: 2, tipo: "impedimento", autor: "maestro", em: t(3) };
  assert.equal(de(an([M(1, 0), imp]), 1).situacao, "falha"); assert.equal(de(an([M(1, 0), imp, { seq: 3, tipo: "andamento", autor: "maestro", em: t(9) }]), 1).situacao, "sem_resposta");
});
test("C-11 resposta gravada que não apareceu na conversa é alerta da tela", () => {
  const a = an([M(1, 0), ra(2, 2, 1)], { naoExibidas: [{ protocolo: "DEM-1", seq: 2, desde: t(20) }] }); assert.deepEqual([de(a, 1).situacao, de(a, 1).causa, a.alertas], ["nao_exibida", "tela", 1]);
});
test("C-12 fora da conversa durante a espera: não vira atraso de tela nem entra na mediana de tela", () => {
  const a = an([M(1, 0), ra(2, 2, 1)], { medidas: [med(0, 60000, { seq_mensagem: 1, fora_ms: 55000 })] }), m = de(a, 1);
  assert.equal(m.situacao, "no_prazo"); assert.match(m.nota, /saiu da conversa/); assert.equal(C.resumir(a.mensagens).tela.n, 0);
});
test("C-13 medição 1.0.0 do D7 (sem sequência): casa pelo toque mais próximo e nunca serve a duas mensagens", () => {
  const a = an([M(1, 0), ra(2, 2, 1), M(3, 100), ra(4, 102, 3)], { medidas: [med(99.8, 2600)] }); assert.equal(de(a, 1).total_ms, null); assert.equal(de(a, 3).total_ms, 2600);
  const b = an([M(1, 0), ra(2, 2, 1), M(3, 5), ra(4, 7, 3)], { medidas: [med(4.8, 2600)] }); assert.equal(b.mensagens.filter((m) => m.total_ms !== null).length, 1);
});
test("C-14 medição incompatível é descartada, não corrigida", () => { const m = de(an([M(1, 0), ra(2, 10, 1)], { medidas: [med(0, 3000, { seq_mensagem: 1 })] }), 1); assert.equal(m.tela_ms, null); assert.match(m.nota, /descartada/); });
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
  const a = an([M(1, 0), ra(2, 2, 1), M(3, 100), ra(4, 130, 3), M(5, 200), M(6, 300), R(7, 301), M(8, 310)], { agora: 700 }), r = C.resumir(a.mensagens);
  assert.deepEqual([r.mensagens, r.respondidas, r.no_prazo, r.atrasadas, r.sem_resposta, r.superadas], [5, 2, 1, 1, 1, 0]); assert.deepEqual(r.vinculos, { comprovadas: 2, estimadas: 0, indeterminadas: 2, sem_confirmada: 1 }); assert.equal(r.servidor.mediana, 16000); assert.equal(r.servidor.pior, 30000);
  assert.deepEqual(C.filtrar(a.mensagens, "sem_resposta").map((m) => m.seq), [8, 6, 5]);
});
test("C-19 duração por extenso", () => assert.deepEqual([1400, 14960, 136000, 3900000, null].map(C.duracao), ["1,4 s", "15 s", "2 min 16 s", "1 h 5 min", "—"]));

/* ---------- vínculo mensagem ↔ resposta (achados C-3, C-3b e C-5 do D8, dbdacd9) ---------- */
test("V-01 responde_a: cada mensagem com a sua resposta, mesmo fora de ordem", () => {
  const a = an([M(1, 0), M(2, 1), ra(3, 3, 2), ra(4, 9, 1)]); assert.deepEqual(ver(a, 1, 2), [[4, "responde_a", "no_prazo"], [3, "responde_a", "no_prazo"]]); assert.deepEqual([de(a, 1).servidor_ms, de(a, 2).servidor_ms], [9000, 2000]);
});
test("V-02 fora de ordem, enquanto a outra não chega: aguardando até a meta; depois, sem resposta própria", () => {
  const ev = [M(1, 0), M(2, 1), ra(3, 3, 2)]; assert.equal(de(an(ev, { agora: 10 }), 1).situacao, "aguardando"); const b = an(ev, { agora: 20 }); assert.equal(de(b, 1).situacao, "superada"); assert.equal(b.alertas, 0);
});
test("V-03 C-3: a 2ª mensagem não é dada como respondida pela resposta da 1ª", () => {
  const ev = [M(1, 0), M(2, 1), ra(3, 3, 1)], a = an(ev, { agora: 5 }); assert.deepEqual(ver(a, 1, 2), [[3, "responde_a", "no_prazo"], [null, null, "aguardando"]]);
  const b = an(ev, { agora: 200 }); assert.equal(de(b, 2).situacao, "sem_resposta"); assert.equal(b.alertas, 1);
});
test("V-04 C-3b: servidor fecha a 2ª com a resposta da 1ª → alerta na hora; some quando a conversa segue", () => {
  const ev = [Ac(1, 0, 3), Ac(2, 1, 3), ra(3, 3, 1)], a = an(ev, { agora: 4 }), m = de(a, 2); assert.deepEqual([m.situacao, m.causa, m.fechada_por, m.fechada_dona, a.alertas], ["sem_propria", "servidor", 3, 1, 1]);
  const b = an([...ev, Ac(4, 60, 5), ra(5, 62, 4)], { agora: 70 }); assert.equal(de(b, 2).situacao, "superada"); assert.equal(b.alertas, 0);
  assert.equal(de(an([Ac(1, 0, 3), Ac(2, 1, 3), ra(3, 3, 2)], { agora: 4 }), 1).situacao, "superada", "resposta da última cobre a anterior: não é perda");
  const c = an([...ev, R(4, 6)], { agora: 7 }); assert.deepEqual(ver(c, 2), [[null, "ordem", "estimada"]], "resposta sem vínculo logo depois: só estimativa"); assert.equal(c.alertas, 0);
  const d = an([Ac(1, 0, 3), Ac(2, 1, 3), ra(3, 3, 2), M(4, 10), R(5, 12)]); assert.deepEqual(ver(d, 1, 4), [[null, null, "superada"], [null, "ordem", "estimada"]], "a mensagem já coberta não disputa a resposta seguinte");
});
test("V-05 acompanhamento.resposta: comprova quando só uma mensagem aponta a resposta; duas apontando a mesma, não", () => {
  assert.deepEqual(ver(an([Ac(1, 0, 4), Ac(2, 1, 3), R(3, 3), R(4, 4)]), 1, 2), [[4, "acompanhamento", "no_prazo"], [3, "acompanhamento", "no_prazo"]]);
  const b = an([Ac(1, 0, 3), Ac(2, 1, 3), R(3, 3)], { agora: 200 }); assert.deepEqual(ver(b, 1, 2).map((x) => x[1]), ["incerto", "incerto"]); assert.equal(b.alertas, 1);
});
test("V-06 mensagem que o servidor diz pendente não recebe resposta por ordem; 'tratada' não vira 'sem resposta'", () => {
  const a = an([Ac(1, 0, 3), Ac(2, 1, null, "recebida_tecnicamente"), R(3, 3)], { agora: 200 }); assert.deepEqual(ver(a, 1, 2), [[3, "acompanhamento", "no_prazo"], [null, null, "sem_resposta"]]);
  assert.equal(de(an([Ac(1, 0, null, "enviada"), R(2, 3)], { agora: 200 }), 1).situacao, "sem_resposta");
  const t_ = an([Ac(1, 0, null, "tratada")], { agora: 200 }); assert.equal(de(t_, 1).situacao, "tratada"); assert.equal(t_.alertas, 0);
});
test("V-07 respostas duplicadas: vale a primeira, a repetida é contada e não serve a outra mensagem", () => {
  const a = an([M(1, 0), M(2, 1), ra(3, 3, 1), ra(4, 5, 1)], { agora: 200 }); assert.deepEqual([de(a, 1).resposta_seq, de(a, 1).respostas_extra, de(a, 2).situacao], [3, [4], "sem_resposta"]);
  const b = an([M(1, 0), ra(2, 2, 1), ra(2, 2, 1), ra(2, 2, 1)]); assert.deepEqual([de(b, 1).resposta_seq, de(b, 1).respostas_extra], [2, []], "o mesmo registro lido de novo não é resposta repetida"); const c = de(an([M(1, 0), R(2, 2), R(3, 9)]), 1); assert.deepEqual([c.estimativa.resposta_seq, c.respostas_extra], [2, [3]]);
});
test("V-08 resposta atrasada, depois de outra mensagem já respondida, volta para a mensagem certa", () => {
  const a = an([M(1, 0), M(2, 100), ra(3, 102, 2), ra(4, 130, 1)]); assert.deepEqual(ver(a, 1, 2), [[4, "responde_a", "atrasada"], [3, "responde_a", "no_prazo"]]); assert.equal(de(a, 1).servidor_ms, 130000);
  const b = an([M(1, 0), ra(2, 2, 1), M(3, 10), ra(4, 11, 1)], { agora: 12 }); assert.equal(de(b, 3).situacao, "aguardando", "repetida da 1ª não responde a 3ª");
});
test("V-09 vínculo inválido ou de mensagem ausente não é aproveitado para outra; fontes em conflito são ditas", () => {
  for (const alvo of [99, 5]) assert.equal(de(an([M(1, 0), ra(3, 3, alvo), M(5, 4)], { agora: 10 }), 1).classe, "sem_confirmada");
  const a = an([M(1, 0), M(2, 1), ra(3, 3, 1), ra(4, 4, 2)], { servidor: { mensagens: [{ protocolo: "DEM-1", seq: 1, resposta_seq: 4 }] } }); assert.deepEqual([de(a, 1).resposta_seq, de(a, 1).conflito, de(a, 2).resposta_seq, de(a, 2).conflito], [3, 4, 4, null]);
});
test("V-10 definitiva:false e recebimento técnico do D4 v5.4 não são resposta", () => {
  assert.equal(de(an([M(1, 0), R(2, 2, { definitiva: false })], { agora: 200 }), 1).situacao, "sem_resposta"); assert.equal(de(an([M(1, 0), ra(2, 2, 1, { natureza: "resposta_definitiva", definitiva: true })]), 1).resposta_seq, 2);
});
test("V-11 anexos: contam por mensagem e não mudam o vínculo", () => {
  const a = an([M(1, 0), { ...M(2, 1), anexos: 2 }, ra(3, 3, 1), ra(4, 6, 2)]); assert.deepEqual([de(a, 1).anexos, de(a, 2).anexos, de(a, 2).resposta_seq, C.resumir(a.mensagens).com_anexo], [0, 2, 4, 1]);
});
const srv = (x) => ({ mensagens: [{ protocolo: "DEM-1", seq: 1, resposta_seq: 2, tentativas: 1, ...x }] });
test("V-12 servidor, processamento e exibição só se separam com evidência", () => {
  const md = [med(-0.2, 3000, { seq_mensagem: 1, seq_resposta: 2 })], a = de(an([M(1, 0), R(2, 2)], { medidas: md, servidor: srv({ modelo_ms: 1500 }) }), 1);
  assert.deepEqual([a.so_servidor_ms, a.processamento_ms, a.exibicao_min_ms, a.exibicao_max_ms], [500, 1500, 600, 1000]);
  for (const s of [srv({}), srv({ modelo_ms: 1500, tentativas: 2 }), srv({ modelo_ms: 2500 }), undefined, { mensagens: [{ protocolo: "DEM-1", seq: 1, modelo_ms: 1500, tentativas: 1 }] }]) assert.equal(de(an([M(1, 0), s && s.mensagens[0].resposta_seq ? ra(2, 2, 1) : R(2, 2)], { servidor: s }), 1).processamento_ms, null);
  assert.equal(de(an([M(1, 0), ra(2, 2, 1)]), 1).exibicao_max_ms, null); assert.equal(de(an([M(1, 0), ra(2, 2, 1)], { medidas: [med(0, 3000, { seq_mensagem: 1, registro_ms: null })] }), 1).exibicao_min_ms, null);
});
test("V-13 causa do atraso distingue processamento de servidor", () => {
  const f = (modelo) => de(an([M(1, 0), ra(2, 20, 1)], { servidor: srv({ modelo_ms: modelo }) }), 1).causa; assert.equal(f(15000), "processamento"); assert.equal(f(3000), "servidor"); assert.equal(f(undefined), "servidor");
});
test("V-14 C-5: a tela mede as duas pela 1ª resposta; a 2ª mensagem não herda essa medição", () => {
  const a = an([M(14, 0), M(15, 0.2), ra(17, 2, 14), ra(18, 3, 15)], { medidas: [med(0.1, 2500, { seq_mensagem: 14, seq_resposta: 17 }), med(-0.1, 2400, { seq_mensagem: 14, seq_resposta: 17 })] });
  assert.equal(de(a, 14).total_ms, 2400, "a medição do toque mais próximo"); assert.equal(de(a, 15).total_ms, null);
  const b = de(an([M(14, 0), M(15, 0.2), ra(17, 2, 14), ra(18, 3, 15)], { medidas: [med(0.1, 2500, { seq_mensagem: 15, seq_resposta: 17 })] }), 15); assert.equal(b.total_ms, null); assert.match(b.nota, /outra mensagem/);
});
test("V-16 medição sem a sequência da resposta só vale se a mensagem esperava sozinha", () => {
  const md = [med(0, 2600)], f = (ev, x) => de(an(ev, { medidas: x || md }), 1).total_ms;
  assert.equal(f([M(1, 0), ra(2, 2, 1)]), 2600); assert.equal(f([M(1, 0), M(2, 1), ra(3, 2, 1), ra(4, 3, 2)]), null); assert.equal(f([M(1, 0), M(2, 1), ra(3, 2, 1), ra(4, 3, 2)], [med(0, 2600, { seq_mensagem: 1, seq_resposta: 3 })]), 2600);
  assert.equal(f([M(1, 0), ra(2, 2, 1), M(3, 5), ra(4, 6, 3)]), 2600, "a seguinte veio depois da resposta");
});
test("V-15 resposta de conjunto incerto que não apareceu alerta uma vez só; filtro reúne o que não tem prova", () => {
  const a = an([M(1, 0), M(2, 1), R(3, 2), R(4, 3)], { naoExibidas: [{ protocolo: "DEM-1", seq: 4, desde: t(5) }] }); assert.deepEqual([de(a, 1).situacao, de(a, 2).situacao, de(a, 2).nao_exibida_em, a.alertas], ["incerta", "nao_exibida", t(3), 1]);
  const b = an([M(1, 0), R(2, 2), M(3, 10), ra(4, 12, 3)]); assert.deepEqual(C.filtrar(b.mensagens, "sem_prova").map((m) => m.seq), [1]); assert.equal(C.resumir(b.mensagens).vinculos.comprovadas, 1);
});

/* ---------- item 6: sem vínculo comprovado ---------- */
test("E-01 estimada por ordem: rótulo 'Vínculo não comprovado', nenhum campo oficial preenchido, tempo só na estimativa", () => {
  const m = de(an([M(1, 0), R(2, 2)], { medidas: [med(0, 2600, { seq_mensagem: 1, seq_resposta: 2 })] }), 1);
  assert.equal(C.SITUACOES[m.situacao].rotulo, "Vínculo não comprovado"); for (const k of ["resposta_seq", "resposta_em", "servidor_ms", "tela_ms", "total_ms", "exibicao_max_ms", "processamento_ms", "causa", "base"]) assert.equal(m[k], null, k);
  assert.deepEqual([m.estimativa.resposta_seq, m.estimativa.servidor_ms, m.estimativa.total_ms], [2, 2000, 2600]);
});
test("E-02 meta oficial, tempos e respondidas só contam o comprovado; a estimativa fica à parte", () => {
  const a = an([M(1, 0), ra(2, 2, 1), M(3, 10), R(4, 12), M(5, 20), R(6, 60)]), r = C.resumir(a.mensagens);
  assert.deepEqual([r.respondidas, r.no_prazo, r.atrasadas, r.servidor.n, r.servidor.pior], [1, 1, 0, 1, 2000]); assert.deepEqual([r.estimativa.n, r.estimativa.mediana, r.estimativa.ate_meta], [2, 21000, 1]);
});
test("E-03 os quatro grupos são separados e somam o total", () => {
  const a = an([M(1, 0), ra(2, 2, 1), M(3, 10), R(4, 12), M(5, 20), M(6, 21), R(7, 23), M(8, 30)], { pendentes: [{ em: t(40), projeto: "p" }] }), r = C.resumir(a.mensagens);
  assert.deepEqual(r.vinculos, { comprovadas: 1, estimadas: 1, indeterminadas: 2, sem_confirmada: 2 }); assert.equal(Object.values(r.vinculos).reduce((x, y) => x + y), r.mensagens);
  assert.deepEqual(C.CLASSES.map((c) => C.filtrar(a.mensagens, c).map((m) => m.seq)), [[1], [3], [6, 5], [null, 8]]);
});
test("E-04 estimativa não é resposta: não encerra falha nem faz a conversa 'seguir'", () => {
  const f = { mensagens: [{ protocolo: "DEM-1", seq: 1, falha: "o modelo recusou (429)" }] }, a = an([M(1, 0), R(2, 9)], { servidor: f }); assert.deepEqual([de(a, 1).situacao, de(a, 1).classe, a.alertas], ["falha", "estimada", 1]);
  const b = an([Ac(1, 0, null), M(2, 5), R(3, 7)], { agora: 200 }); assert.equal(de(b, 1).situacao, "sem_resposta"); assert.equal(b.alertas, 1);
  assert.equal(de(an([M(1, 0), R(2, 9), M(3, 20), ra(4, 22, 3)], { servidor: f }), 1).situacao, "falha_superada");
});
test("E-05 duas ou mais possíveis: indeterminada, sem estimativa; resposta estimada que não apareceu ainda alerta", () => {
  const a = an([M(1, 0), M(2, 1), R(3, 3)]); assert.ok(a.mensagens.every((m) => m.classe === "indeterminada" && m.estimativa === null && C.SITUACOES[m.situacao].rotulo === "Vínculo não comprovado"));
  const b = an([M(1, 0), R(2, 2)], { naoExibidas: [{ protocolo: "DEM-1", seq: 2, desde: t(20) }] }); assert.deepEqual([de(b, 1).situacao, de(b, 1).nao_exibida_em, de(b, 1).servidor_ms, b.alertas], ["nao_exibida", t(2), null, 1]);
});

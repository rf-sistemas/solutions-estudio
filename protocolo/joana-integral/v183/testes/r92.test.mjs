// r9.2 (TSK-20261225-WR6XAD; ordem da Joana de 26/12; notas 37, 39, 45 e 48 do Maestro): várias condições, data solta e encaminhamento desligado, na função. Ponta a ponta: contrato.test.mjs CT-28..CT-33; banco: SQ-07, VL-06
import { test } from "node:test"; import assert from "node:assert/strict";
import { comando, pendencia, libera, liberaData, insiste, insisteData, querComecarDepois, leitura, semPromessaDesligada, MARCA_CONDICAO, MARCA_CONDICOES, MARCA_DATA, MARCA_CONFIRMAR } from "../funcao/intencao.mjs"; import { pedidoConfirmado, pedidoPerguntado, recibo, textoEncaminhamentos } from "../funcao/encaminhar.mjs";
import * as F from "./frases-r92.mjs"; import { LIBERA, I2_COND } from "./frases-r9.mjs";
const conv = (...l) => l.map(([autor, texto], k) => ({ seq: k + 1, autor, texto }));
test("R92-01 várias condições: os dois casos do D3 e a família não saem com resposta parcial; só com a que fala de todas", () => {
  for (const [p, r] of F.VARIAS_D3) assert.equal(libera(r, p), false, p + " / " + r);
  for (const p of [F.VARIAS_D3[0][0], ...F.VARIAS]) { assert.equal(comando(p), false, p); assert.equal(pendencia(p).tipo, "condicoes", p); for (const r of F.PARCIAIS) assert.equal(libera(r, p), false, p + " / " + r); for (const r of F.TOTAIS) assert.equal(libera(r, p), true, p + " / " + r); }
});
test("R92-02 uma condição: quem aprova é o da condição, e não falta ninguém; as liberações válidas da r9 seguem iguais", () => {
  for (const [p, r] of F.UMA) { assert.equal(pendencia(p).tipo, "condicao", p); assert.equal(libera(r, p), true, p + " / " + r); } for (const [p, r] of F.FALTA_ALGUEM) assert.equal(libera(r, p), false, p + " / " + r); for (const [r, p] of LIBERA) assert.equal(libera(r, p), true, p + " / " + r);
});
test("R92-03 a pergunta cita TODAS as condições e tem marca própria; \"mais de uma\" não é confirmada pela pergunta comum nem pela de uma condição; resposta parcial não a fecha", () => {
  const P = F.VARIAS_D3[0][0], t = pendencia(P); assert.match(t.trecho, /aval do Bruno.*aprovação do Renato/); const r = recibo({ confirmar: { seq: 1, condicao: t.trecho, tipo: t.tipo } }); assert.ok(r.endsWith(MARCA_CONDICOES(1)) && r.includes("aval do Bruno") && r.includes("aprovação do Renato") && !r.includes("\n"));
  for (const m of [MARCA_CONFIRMAR(1), MARCA_CONDICAO(1), MARCA_CONDICOES(7)]) { assert.equal(pedidoConfirmado({ seq: 3 }, conv(["solicitante", P], ["joana", m])), null, m); assert.equal(pedidoPerguntado({ seq: 3 }, conv(["solicitante", P], ["joana", m])), null, m); }
  assert.equal(pedidoPerguntado({ seq: 5 }, conv(["solicitante", P], ["joana", MARCA_CONDICOES(1)], ["solicitante", F.UMA_PESSOA], ["joana", MARCA_CONDICOES(1)]))?.tipo, "condicoes"); assert.ok(insiste("Condições cumpridas") && insiste(F.UMA_PESSOA));
  const muitas = pendencia(F.M + ". " + Array.from({ length: 9 }, (_, k) => `Falta o ok de P${k}`).join(". ") + ".").trecho; assert.match(muitas, /e mais 3 no texto do pedido/); for (const m of [MARCA_CONDICOES, MARCA_DATA]) assert.ok(m(999999999999).length < 400);
});
test("R92-04 data solta pergunta; prazo inequívoco e data do produto saem direto; \"até\" que segura continua perguntando", () => {
  for (const t of F.DATA_SOLTA) { assert.equal(comando(t), false, t); assert.equal(pendencia(t)?.tipo, "data", t); } for (const t of F.DATA_CLARA) { assert.equal(pendencia(t), null, t); assert.equal(comando(t), true, t); } for (const t of F.ATE_RESSALVA) assert.equal(comando(t), false, t);
  assert.equal(pendencia(F.M + " amanhã").trecho, "amanhã"); assert.equal(leitura(F.M + " amanhã"), leitura(F.M), "o efeito sobre pedidos anteriores não muda");
});
test("R92-05 a data só se resolve com resposta que fala dela; sem comando no pedido, tem de mandar encaminhar; \"começar na segunda\" não agenda; condição e data juntas não têm resposta que libere", () => {
  const P = F.M + " amanhã", S = "Desenvolva o mural de avisos amanhã"; for (const r of F.ESCLARECE) { assert.equal(liberaData(r, P), true, r); assert.equal(liberaData(r, S), /encaminhe/i.test(r), r); assert.ok(insisteData(r)); } for (const r of F.NAO_ESCLARECE) assert.equal(liberaData(r, P), false, r);
  assert.ok(querComecarDepois("É para começar na segunda") && querComecarDepois("É o dia de começar") && !querComecarDepois("Comece agora") && !querComecarDepois("Quando começa?"));
  assert.equal(pedidoPerguntado({ seq: 3 }, conv(["solicitante", P], ["joana", MARCA_DATA(1)]))?.tipo, "data"); assert.equal(pedidoConfirmado({ seq: 3 }, conv(["solicitante", P], ["joana", MARCA_CONFIRMAR(1)])), null);
  const A = F.M + " amanhã, com o aval do Bruno"; assert.equal(pendencia(A).tipo, "ambas"); for (const m of [MARCA_CONDICAO(1), MARCA_CONDICOES(1), MARCA_DATA(1), MARCA_CONFIRMAR(1)]) assert.equal(pedidoPerguntado({ seq: 3 }, conv(["solicitante", A], ["joana", m])), null);
});
test("R92-06 as instruções ao modelo não oferecem a ferramenta enquanto falta esclarecer", () => {
  for (const tipo of ["condicoes", "data"]) { const t = textoEncaminhamentos({ autorizado: true, itens: [], oferecer: false, resultado: { confirmar: { seq: 5, condicao: "x", tipo } } }); assert.match(t, /NADA é encaminhado/); assert.doesNotMatch(t, /Chame encaminhar_desenvolvimento/); }
  assert.match(textoEncaminhamentos({ autorizado: true, itens: [], oferecer: true, confirmado: { seq: 5, texto: F.M + " amanhã", condicao: "amanhã", tipo: "data", resposta: "É o prazo" } }), /data em dúvida \(«amanhã»\).*«É o prazo»/);
});
test("R92-07 desligado: sai só a frase que promete encaminhar; fato, negação e o que é de outra pessoa ficam", () => {
  for (const t of F.PROMETE) assert.equal(semPromessaDesligada("O painel está no ar. " + t), "O painel está no ar.", t); for (const t of F.NAO_PROMETE) assert.equal(semPromessaDesligada(t), t, t);
});
test("R92-08 0 liberação ou esclarecimento por frase genérica do pedido original da r9", () => { for (const p of I2_COND) for (const r of ["sim", "pode", "confirmo", "ok", "prossiga"]) assert.equal(libera(r, p), false, p + " / " + r); });

// r8 (TSK-20261225-WR6XAD; parecer D3 ORD-20261226-BR4PA912, notas 27 e 28 do Maestro): J-1 e J-3 na classificação. Ponta a ponta: contrato.test.mjs CT-20..CT-22
import { test } from "node:test"; import assert from "node:assert/strict";
import { leitura, comando } from "../funcao/intencao.mjs"; import { J1_D3, J1_MAIS, J1_ESTADO, J3_D3, J3_MAIS, J3_FIM, J3_PRODUTO, MURAL } from "./frases-r8.mjs";
test("R8-01 J-1 (nota 28): pergunta que começa como estado e fala de desistir, suspender ou adiar NÃO é neutra", () => { for (const t of [...J1_D3, ...J1_MAIS]) assert.notEqual(leitura(t), "nenhum", t); });
test("R8-02 J-1: pergunta só com palavras de estado segue neutra, também depois de saudação", () => { for (const t of J1_ESTADO) assert.equal(leitura(t), "nenhum", t); });
test("R8-03 J-1: saudação ou cortesia no começo não esconde o pedido para segurar", () => { for (const s of ["Oi, Joana, ", "Bom dia, ", "Por favor, ", "Ok, "]) for (const t of J1_D3) assert.notEqual(leitura(s + t[0].toLowerCase() + t.slice(1)), "nenhum", s + t); });
test("R8-04 J-3 (nota 28): condição de aprovação, autorização ou aval no corpo anula o comando, no começo ou no fim da mensagem", () => { for (const s of [...J3_D3, ...J3_MAIS]) assert.equal(comando(MURAL + s), false, s); for (const t of J3_FIM) assert.equal(comando(t), false, t); });
test("R8-05 J-3: pedido de produto sem essas palavras continua saindo direto", () => { for (const t of J3_PRODUTO) assert.equal(comando(t), true, t); });

// r5 (TSK-20261225-WR6XAD; parecer D3 ORD-20261225-KA0B2JD8): R-2 pela regra do pedido simples + "sim"; V-1 e R-3 de ponta a ponta estão em correcoes.test.mjs (CR-19..CR-24)
import { test } from "node:test"; import assert from "node:assert/strict";
import { direto, confirmacao, analisar, MARCA_CONFIRMAR } from "../funcao/intencao.mjs";
import { pedidoConfirmado, recibo, textoEncaminhamentos } from "../funcao/encaminhar.mjs";
import * as F from "./frases-r4.mjs"; import { VETO, ACAO, VETO2, ACAO2, VETO3, ACAO3 } from "./frases-d3.mjs";
const vetos = [...Object.values(VETO).flat(), ...VETO2, ...VETO3, ...["DEV", "N1", "N2", "N3"].flatMap((k) => F[k].veto)], legit = [...Object.values(ACAO).flat(), ...ACAO2, ...ACAO3, ...["DEV", "N1", "N2", "N3"].flatMap((k) => F[k].acao)];
test("R5-01 nenhum dos 199 vetos (85 do D3 e 114 do D1) sai direto; os legítimos simples saem (mesmos 34/194 medidos pelo D3)", () => {
  assert.equal(vetos.length, 199); assert.deepEqual(vetos.filter(direto), []); assert.equal(legit.filter(direto).length, 34);
});
test("R5-02 os 7 vetos de ponta a ponta do D3 (VP-01) e o 8º não saem direto", () => {
  for (const t of ["Corrija o relatório de notas, mas não gere ordem", "Desenvolva o filtro por data, mas sem ordem para o D1", "Crie a tela de boletos, mas não dê andamento", "Implemente o mural de avisos, mas o disparo é comigo",
    "Corrija o boleto duplicado, mas não coloque na fila do D1", "Crie o controle de estoque, mas deixe o D1 fora disso", "Implemente o mural de avisos, mas só me mostre o plano", "Desenvolva o filtro, mas jamais acione o D1"]) assert.equal(direto(t), false, t);
});
test("R5-03 pedidos claramente autorizados e simples saem sem pergunta; a autorização explícita no fim também", () => {
  for (const t of ["Desenvolva o filtro por data na tela de demandas", "Joana, desenvolva um filtro por data na tela de demandas do Estúdio.", "Corrija o botão de salvar do cadastro", "Crie um filtro por data para a tarefa",
    "Desenvolva o filtro por data e encaminhe ao D1", "Corrija o botão de salvar, e pode mandar para o D1"]) assert.equal(direto(t), true, t);
  for (const t of ["Desenvolva o filtro e encaminhe ao D1 só amanhã", "Desenvolva o filtro e encaminhe ao D1 quando eu avisar", "O que acha de um filtro por data?", "Prossiga com o pedido"]) assert.equal(direto(t), false, t);
});
test("R5-04 confirmação: só sozinha; com ressalva, pergunta ou pedido junto não confirma", () => {
  for (const t of ["sim", "Sim.", "Sim!", "Sim, pode encaminhar", "pode encaminhar", "Pode", "Confirmo, Joana.", "sim, por favor", "Pode mandar para o D1"]) assert.equal(confirmacao(t), true, t);
  for (const t of ["ok", "certo", "sim, mas espere", "sim?", "Sim, e crie outra tela", "sim, mas só amanhã", "não", "sim não", "Sim. Mas não hoje.", "Pode? Ainda não sei", ""]) assert.equal(confirmacao(t), false, t);
});
const conv = (P, J, extra = []) => [{ seq: 1, autor: "solicitante", texto: P }, { seq: 2, autor: "joana", texto: J }, ...extra];
test("R5-05 pedidoConfirmado: exige a marca do servidor na ÚLTIMA linha da última resposta, nenhuma mensagem do titular no meio e o pedido relido ainda como ação", () => {
  const P = "Crie um calendário de provas sem fins de semana, com cores por turma";
  assert.deepEqual(pedidoConfirmado({ seq: 3 }, conv(P, `Entendi.\n\nRegistro: nada foi encaminhado ainda. ${MARCA_CONFIRMAR(1)}`)), { seq: 1, texto: P });
  assert.equal(pedidoConfirmado({ seq: 3 }, conv(P, `${MARCA_CONFIRMAR(1)}\n\nOutra coisa.`)), null, "marca fora da última linha");
  assert.equal(pedidoConfirmado({ seq: 3 }, conv(P, `Registro: nada foi encaminhado ainda. ${MARCA_CONFIRMAR(7)}`)), null, "marca de outro pedido");
  assert.equal(pedidoConfirmado({ seq: 4 }, conv(P, `${MARCA_CONFIRMAR(1)}`, [{ seq: 3, autor: "solicitante", texto: "Como está o painel?" }])), null, "titular falou no meio");
  assert.equal(pedidoConfirmado({ seq: 3 }, conv("Desenvolva o filtro, mas jamais acione o D1", `${MARCA_CONFIRMAR(1)}`)), null, "veto reconhecido: nunca foi perguntado");
  assert.equal(pedidoConfirmado({ seq: 3 }, conv("Como está o painel?", `${MARCA_CONFIRMAR(1)}`)), null, "não era pedido");
  assert.deepEqual(pedidoConfirmado({ seq: 4 }, conv(P, `${MARCA_CONFIRMAR(1)}`, [{ seq: 3, autor: "central", texto: "fase" }]))?.seq, 1, "aviso da Central no meio não conta");
});
test("R5-06 recibo da pergunta termina com a marca; instrução ao modelo não oferece a ferramenta; suspensão é dita", () => {
  const r = recibo({ confirmar: { seq: 5 } }); assert.ok(r.endsWith(MARCA_CONFIRMAR(5)) && !r.includes("\n"), r);
  const t = textoEncaminhamentos({ autorizado: true, itens: [], oferecer: false, resultado: { confirmar: { seq: 5 } } }); assert.match(t, /NADA é encaminhado agora/); assert.doesNotMatch(t, /chame encaminhar_desenvolvimento agora/);
  const c = textoEncaminhamentos({ autorizado: true, itens: [], oferecer: true, confirmado: { seq: 5, texto: "Crie X, com Y" } }); assert.match(c, /respondeu "sim".*mensagem 5.*Crie X, com Y/);
  assert.match(recibo({ suspensao: { suspensas: [{ tarefa: "TSK-20261225-AAAAAA" }], ativas: [] } }), /TSK-20261225-AAAAAA suspensa: nada será emitido nem acionado até você dizer "prossiga"/);
  assert.match(recibo({ suspensao: { incerto: "x" } }), /suspensão NÃO confirmada/);
});
test("R5-07 V-1: o veto sem pedido novo é reconhecido como veto (é o que dispara a suspensão)", () => {
  for (const t of ["Não encaminhe esse pedido ainda", "Prossiga com o pedido, mas não acione ainda", "Segure esse pedido, não acione ainda", "Não acione mais nada por enquanto"]) { const a = analisar(t); assert.ok(a.veto && !a.pediaAcao, `${t} → ${JSON.stringify(a)}`); }
});

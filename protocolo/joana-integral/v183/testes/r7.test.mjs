// r7 (TSK-20261225-WR6XAD; parecer D3 ORD-20261225-TSTSZDD3, notas 22 e 23 do Maestro): J-1, J-2 e J-3 na classificação. Ponta a ponta: contrato.test.mjs CT-16..CT-19
import { test } from "node:test"; import assert from "node:assert/strict";
import { leitura, poupados, comando } from "../funcao/intencao.mjs"; import * as F from "./frases-r4.mjs"; import { VETO, ACAO, VETO2, ACAO2, VETO3, ACAO3 } from "./frases-d3.mjs";
test("R7-01 J-1: pergunta que pede para segurar, autorizar ou cancelar NÃO é neutra; pergunta de estado fechada é", () => {
  for (const t of ["Tem como segurar esse pedido?", "Tem como não mandar isso agora?", "Tem como esperar até segunda?", "Tem jeito de deixar para depois?", "Quando eu autorizar você encaminha?", "Está cancelado?", "Por que vai encaminhar?", "Há como adiar?"]) assert.notEqual(leitura(t), "nenhum", t);
  for (const t of ["Como está o pedido?", "Já saiu a ordem?", "E o pedido?", "O pedido foi para o D1?", "Já começaram?", "Qual o estado da ordem?", "Obrigado"]) assert.equal(leitura(t), "nenhum", t);
});
const par = [{ id: 1, seq: 5, tarefa: "TSK-20261225-AAAAAA", titulo: "Filtro por data na tela de demandas" }, { id: 2, seq: 7, tarefa: "TSK-20261225-BBBBBB", titulo: "Relatório de notas" }];
test("R7-02 J-2: título, mensagem N ou TSK citados como MOTIVO não poupam ninguém; alvo inequívoco poupa o outro", () => {
  for (const t of ["Não acione o D1 ainda por causa do filtro", "Não encaminhe ainda porque o filtro mudou", "Não encaminhe os pedidos por causa do filtro", "Não encaminhe esses pedidos sem eu testar o filtro", "Não encaminhe esses pedidos ainda por causa das notas",
    "Pare o envio porque as notas mudaram", "Cancele esses pedidos porque o filtro já existe", "Não acione o D1 ainda por causa do pedido da mensagem 5", "Não encaminhe ainda por causa da TSK-20261225-AAAAAA", "Segure tudo, o filtro mudou"]) assert.deepEqual(poupados(t, par), [], t);
  for (const [t, ids] of [["Não encaminhe o relatório de notas ainda", [1]], ["Cancele o relatório de notas", [1]], ["Não encaminhe o pedido da mensagem 7", [1]], ["Segure a TSK-20261225-BBBBBB", [1]], ["Não encaminhe o filtro ao D1", [2]]]) assert.deepEqual(poupados(t, par), ids, t);
});
test("R7-03 J-3: desistência, cancelamento, condição ou adiamento expresso no corpo anulam o comando; produto com as mesmas palavras não", () => {
  const P = "Encaminhe ao D1: crie o mural de avisos";
  for (const s of [". Desisti.", ". Está cancelado.", ". Mudei de ideia, não precisa.", ", se o Bruno aprovar", " mediante aprovação do Renato", ". Deixe para segunda.", ", a partir de segunda", ", mais pra frente", ". Adie para segunda.", ", desde que o Renato libere", ". Não precisa mais.", " em outro momento", ". Isso fica para a próxima semana."]) assert.equal(comando(P + s), false, s);
  for (const t of ["Encaminhe ao D1: crie o cancelamento de matrícula. A tela tem de avisar o responsável.", "Encaminhe ao D1: mostre na agenda as provas de amanhã e da semana que vem", "Encaminhe ao D1: crie a tela de cadastro, não precisa de login",
    "Encaminhe ao D1: crie a tela de pedidos cancelados", "Encaminhe ao D1: desenvolva a tela de férias com botão para adiar o pedido", "Encaminhe ao D1: crie o filtro por data, prazo de entrega sexta", "Encaminhe ao D1: crie a tela que fica para o próximo passo do cadastro"]) assert.equal(comando(t), true, t);
});
test("R7-04 medição: com \"Encaminhe ao D1:\", 0 dos 199 vetos conhecidos saem (r6: 2); 104 dos 194 legítimos saem direto (r6: 113; r7: 111; r8: 108; r9: 104, custo da família de consentimento), previsto pelo D3", () => {
  const R = ["DEV", "N1", "N2", "N3"], vetos = [...Object.values(VETO).flat(), ...VETO2, ...VETO3, ...R.flatMap((k) => F[k].veto)], legit = [...Object.values(ACAO).flat(), ...ACAO2, ...ACAO3, ...R.flatMap((k) => F[k].acao)], C = (t) => "Encaminhe ao D1: " + t;
  assert.deepEqual(vetos.map(C).filter(comando), []); assert.equal(legit.map(C).filter(comando).length, 104);
});

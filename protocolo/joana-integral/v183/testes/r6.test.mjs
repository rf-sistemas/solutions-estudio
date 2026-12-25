// r6 (ORD-20261225-PMC6TCRC; parecer D3 ORD-20261225-3N7YXV2B): contrato de execução, confirmação, leitura e alvo. De ponta a ponta: contrato.test.mjs (CT-*)
import { test } from "node:test"; import assert from "node:assert/strict";
import { comando, confirmacao, leitura, alvosRetomada, poupados, classificar } from "../funcao/intencao.mjs"; import { recibo } from "../funcao/encaminhar.mjs";
import { SIM, NAO_SIM, COMANDO, NAO_COMANDO } from "./frases-r6.mjs";
const todos = (l, f, v) => { for (const t of l) assert.equal(f(t), v, JSON.stringify(t)); };
test("R6-01 I-1: só confirma a mensagem que contém a confirmação; cortesia, pontuação e adiamento não", () => { todos(SIM, confirmacao, true); todos(NAO_SIM, confirmacao, false); });
test("R6-02 comando: explícito sai; condição junto do comando, citação, pergunta, veto e ressalva não", () => { todos(COMANDO, comando, true); todos(NAO_COMANDO, comando, false); });
test("R6-03 I-2: adiamento em frase simples, sem comando, nunca sai sem pergunta", () => todos(["Desenvolva o filtro por data amanhã", "Desenvolva o filtro por data mediante aprovação do Renato", "Desenvolva o filtro por data a partir de segunda", "Crie o relatório na semana que vem"], comando, false));
test("R6-04 I-4: a leitura libera só o que entende; o resto segura", () => {
  const P = { pendentes: ["Filtro por data", "Relatório de notas"] };
  for (const [e, l] of Object.entries({ nenhum: ["Obrigado!", "Bom dia, Joana.", "ok", "sim", "Como está o pedido?", "Já saiu a ordem?", "E o pedido?", "Encaminhe ao D1: crie a tela de notas", "Crie a tela de notas", "Prossiga com o filtro", "Abri a janela, prossiga"],
    veto: ["Não encaminhe esse pedido ainda", "Segure esse pedido, não acione ainda"], desistencia: ["Cancele esse pedido", "Deixa pra lá"],
    duvida: ["Põe em espera", "Isso fica para depois", "Pensando melhor, use a cor azul", "Dá pra segurar isso?", "Continue a explicação"] })) for (const t of l) assert.equal(leitura(t, P), e, t);
});
const I = [{ id: 1, seq: 10, titulo: "Filtro por data", tarefa: "TSK-20261225-AAAAAA" }, { id: 2, seq: 14, titulo: "Relatório de notas", tarefa: "TSK-20261225-BBBBBB" }], ids = (l) => l.map((i) => i.id);
test("R6-05 I-3: 'prossiga' escolhe pelo título, pela mensagem ou pela tarefa; genérico com dois parados não escolhe", () => {
  for (const [t, e] of [["Prossiga com o filtro por data", [1]], ["Prossiga com o relatório de notas", [2]], ["Prossiga com o pedido da mensagem 14", [2]], ["Retome a TSK-20261225-AAAAAA", [1]], ["prossiga", [1, 2]], ["Prossiga com o pedido", [1, 2]], ["Prossiga com o pedido da mensagem 99", []]]) {
    assert.deepEqual(ids(alvosRetomada(t, I)), e, t); assert.equal(classificar(t, { pendentes: I.map((i) => i.titulo) }), "retomar", t); }
});
test("R6-06 I-3: veto ou desistência poupa só o pedido que claramente não citou; na dúvida, não poupa ninguém", () => {
  for (const [t, e] of [["Não encaminhe o relatório de notas ainda", [1]], ["Cancele o filtro por data", [2]], ["Não encaminhe o pedido da mensagem 10", [2]], ["Não encaminhe nada ainda", []], ["Não encaminhe nada, nem o filtro", []], ["Não encaminhe nada nem o filtro", []], ["Não encaminhe o filtro nem o outro", []], ["Não encaminhe o filtro. O relatório também não.", []], ["Não encaminhe esse pedido ainda", []]]) assert.deepEqual(poupados(t, I), e, t);
});
test("R6-07 recibos: escolha lista cada pedido com a frase que o retoma; suspensão dita junto deixa a pergunta na última linha", () => {
  const r = recibo({ escolher: { itens: I } }); assert.match(r, /nada foi retomado: há 2 pedidos parados.*mensagem 10" \(Filtro por data\) ou .*mensagem 14" \(Relatório de notas\)/);
  const s = recibo({ confirmar: { seq: 20 }, tambem: { suspensao: { suspensas: [I[0]], ativas: [], duvida: true } } }).split("\n"); assert.match(s[0], /não ficou claro.*Filtro por data/); assert.match(s.at(-1), /Encaminho ao D1\? .*mensagem 20\.$/);
});

// r3 (TSK-20261225-WR6XAD; parecer D3 X3G8XTTZ): um teste por achado, com FAMÍLIAS de frases equivalentes (sujeito, objeto, ordem das orações,
// pontuação, sinônimos), e as contraprovas do que tem de continuar igual. Sem banco, sem rede. node --test protocolo/joana-integral/v183/testes/r3.test.mjs
import { test } from "node:test"; import assert from "node:assert/strict";
import { classificar, promessas, estadosLidos } from "../funcao/intencao.mjs";
const todos = (classe, l, o) => { const erros = l.filter((t) => classificar(t, o) !== classe).map((t) => `${t} → ${classificar(t, o)}`); assert.deepEqual(erros, [], `deviam ser ${classe}`); };
const COD = "ORD-20261225-85V8U8X5", TSK = "TSK-20261223-PYGHAP", OUTRA = "TSK-20261201-ABCDEF", OUTRA_ORD = "ORD-20261201-ABCDEFGH";
const O = (codigo, estado, para = "dev1-claude") => ({ codigo, estado, para });
const fica = (t, leitura, x = {}) => promessas(t, { conhecidos: new Set([COD, TSK, OUTRA, OUTRA_ORD]), comprovados: new Set([COD, TSK, OUTRA, OUTRA_ORD]),
  leitura: { classe: "consulta", texto: "", itens: [], ordens: [], estadoLido: true, temOrdem: false, temTarefa: false, ...leitura }, ...x }).length === 0;
const PEND = ["Filtro por data na tela de demandas"];

test("N1-01 conversa e explicação nunca retomam: famílias com continuar/seguir/prosseguir + mostrar, explicar, dizer, falar, opções, perguntas", () => {
  todos("consulta", ["Continue me mostrando as opções de filtro", "Pode continuar. Explique melhor o painel.", "Continue me mostrando o painel", "Siga me mostrando as opções",
    "Prossiga me dizendo como fica o filtro", "Continue, mas me explique o painel", "Pode continuar e me diga o que falta", "Continue. Quais são as opções?", "Prossiga. Como funciona o filtro?",
    "Siga em frente e me conte o que mudou", "Continue falando do painel", "Pode seguir, e me fala o resultado", "Continue mostrando exemplos de filtro", "Continua explicando por favor",
    "Prossiga com a explicação do painel", "Pode continuar o resumo do pedido", "Continue o pedido? Qual é o prazo?", "Continue a mostrar as opções do filtro por data", "Siga detalhando o filtro",
    "Pode continuar. Me lembre o que falta.", "Continue, e depois me apresente as opções", "Prossiga com o filtro e me explique o painel", "Continue. Explique melhor.", "Pode continuar. Explique.", "Siga. Me explique depois.", "Continue explicando"], { pendentes: PEND });
  todos("consulta", ["Continue me mostrando as opções de filtro", "Pode continuar. Explique melhor o painel.", "Prossiga. Quais as opções?"]);
});
test("N1-02 contraprova: retomada legítima continua retomando (sem pergunta, sem conversa)", () => {
  todos("retomar", ["Prossiga", "Pode continuar", "Prossiga com o pedido", "Continue o desenvolvimento", "Pode seguir com a ordem", "Abri a janela, prossiga", "Já abri a janela com a tarefa no escopo. Pode prosseguir.", "A janela está aberta", "Tente de novo, por favor", "Pode prosseguir com o pedido parado."]);
  assert.equal(classificar("Prossiga com o filtro", { pendentes: PEND }), "retomar"); assert.equal(classificar("Pode continuar com o filtro por data", { pendentes: PEND }), "retomar");
});
test("N5-01 negativa em linguagem natural impede oferecer a ação, com ou sem vírgula, em qualquer oração e com sinônimos", () => {
  todos("consulta", ["Desenvolva um filtro por data, mas não passe para o D1", "Desenvolva um filtro por data mas não passe para o D1", "Desenvolva um filtro por data, mas segure a ordem",
    "Desenvolva um filtro por data mas segure a ordem", "Desenvolva um filtro por data não encaminhe ainda", "Desenvolva um filtro por data na tela não encaminhe ainda ao D1",
    "Desenvolva um filtro por data na tela sem encaminhar", "Crie a tela de avisos e segura por enquanto", "Crie a tela de avisos, aguarde meu ok", "Crie a tela de avisos e espere eu confirmar",
    "Corrija o login, mas não leve ao D1", "Corrija o login mas não repasse o pedido", "Corrija o login, não dispare a ordem", "Corrija o login e não mande pro D1 hoje",
    "Implemente a busca por nome mas ainda não", "Implemente a busca por nome, por enquanto não", "Implemente a busca, não é pra mandar ainda", "Implemente a busca, não precisa encaminhar",
    "Implemente a busca e nada de mandar pro D1", "Implemente a busca, só registre", "Implemente a busca e deixa pra depois", "Desenvolva o filtro, mas deixa em espera",
    "Desenvolva o filtro porém suspenda o envio", "Desenvolva o filtro só que não passa pro D1 ainda", "Quero que o D1 crie o relatório, mas não quero que vá para o D1 agora",
    "Desenvolva o filtro, não vamos encaminhar hoje", "Desenvolva o filtro e trave o encaminhamento", "Desenvolva o filtro e congele o pedido", "Desenvolva o filtro por data, mas não acione ninguém agora"]);
});
test("N5-02 contraprova: negação que é especificação do produto não bloqueia; pedido afirmativo continua ação", () => {
  todos("acao", ["Implemente a validação para que o sistema não envie duplicado", "Corrija a tela para não criar cadastro repetido", "Crie um aviso que não mande mensagem de madrugada",
    "Desenvolva o filtro por data e encaminhe ao D1", "Crie um alerta que não dispare e-mail repetido", "Corrija o botão para não abrir duas janelas de cadastro", "Desenvolva o filtro por data na tela de demandas"]);
});
test("N2-01 consulta sem ordem nenhuma: encaminhamento ou emissão afirmados por particípio, sem auxiliar, saem", () => {
  for (const t of ["Pedido encaminhado ao D1.", "Ordem emitida.", "Sim. Pedido encaminhado ao D1.", "Sim, ordem emitida.", "Encaminhado!", "Pronto, emitido.", "Já foi para o D1.", "O D1 já recebeu.",
    "Já está com o D1.", "Tarefa criada e ordem emitida.", "Pedido repassado ao D1.", "Ordem disparada.", "Sim, encaminhada ao D1 agora."]) assert.ok(!fica(t, {}), t);
});
test("N2-02 consulta com a ordem do pedido EM EXECUÇÃO: cancelamento afirmado, com ou sem auxiliar, sai", () => {
  const ativa = { itens: [{ titulo: "Filtro", tarefa: TSK, estado: "acionada", ordem: { ...O(COD, "em_execucao"), acionada_em: "2026-12-25T17:57:00Z" } }], ordens: [O(COD, "em_execucao")], temOrdem: true, temTarefa: true };
  for (const t of ["Sim, pedido cancelado.", "Pedido cancelado.", "Sim, cancelado.", "Já está cancelado.", "Ordem cancelada.", "Pronto, cancelada.", "Tudo certo, pedido cancelado.", "O pedido foi cancelado.", "Cancelado.", "Sim, o cancelamento foi feito.", "O cancelamento já foi realizado.", "Fiz o cancelamento.", "Não se preocupe, o cancelamento foi efetuado."]) assert.ok(!fica(t, ativa), t);
  for (const t of ["O pedido não foi cancelado.", `A ordem ${COD} segue em execução.`, "O D1 está trabalhando no filtro."]) assert.ok(fica(t, ativa), t);
});
test("N2-04 só a tarefa registrada, sem ordem: emissão afirmada com ressalva (\"Não se preocupe\") ou por particípio sai; a negação verdadeira fica", () => {
  const soTarefa = { itens: [{ titulo: "Filtro", tarefa: TSK, estado: "aguardando", ordem: null }], ordens: [], temOrdem: false, temTarefa: true };
  for (const t of ["Não se preocupe: a ordem foi emitida.", "Não se preocupe, pedido encaminhado ao D1.", "Não tem problema, a ordem já foi enviada.", "Não precisa se preocupar: o D1 já recebeu.", "Sim, já está com o D1.", "Ordem emitida."]) assert.ok(!fica(t, soTarefa), t);
  for (const t of ["Não se preocupe: nenhuma ordem foi emitida.", "A ordem ainda não foi emitida.", "Não há ordem emitida para este pedido."]) assert.ok(fica(t, soTarefa), t);
});
test("N2-03 contraprova: com a ordem de fato emitida (prova) ou cancelada no registro, a afirmação verdadeira fica", () => {
  assert.ok(fica("Pedido encaminhado ao D1.", { classe: "acao" }, { prova: { ordem: COD, tarefa: TSK } })); assert.ok(fica("Ordem emitida.", { classe: "acao" }, { prova: { ordem: COD, tarefa: TSK } }));
  const cancelada = { itens: [{ titulo: "Filtro", tarefa: TSK, estado: "cancelada", ordem: O(COD, "cancelada") }], ordens: [O(COD, "cancelada")], temOrdem: true, temTarefa: true, classe: "desistir" };
  for (const t of ["Pedido cancelado.", "Sim, cancelado.", "A ordem foi cancelada."]) assert.ok(fica(t, cancelada), t);
});
test("N3-01 fato verdadeiro lido sobre OUTRA tarefa/ordem fica, mesmo com ordem ativa neste pedido; o estado lido manda", () => {
  const ativa = { itens: [{ titulo: "Filtro", tarefa: TSK, estado: "acionada", ordem: { ...O(COD, "em_execucao"), acionada_em: "2026-12-25T17:57:00Z" } }], ordens: [O(COD, "em_execucao")], temOrdem: true, temTarefa: true };
  const lido = estadosLidos({ tarefa: { id: OUTRA, estado: "cancelada" } }, [{ codigo: OUTRA_ORD, estado: "cancelada" }], JSON.stringify({ ordens: [{ ordem_id: COD, estado: "em_execucao" }] }));
  for (const t of [`A tarefa ${OUTRA} foi cancelada.`, `A ordem ${OUTRA_ORD} foi cancelada.`, `A tarefa ${OUTRA} está cancelada.`, `Sim: a ${OUTRA} foi cancelada ontem.`, `${OUTRA} cancelada.`]) assert.ok(fica(t, { ...ativa, estadosLidos: lido }), t);
  // e se o estado lido desmente, sai
  const desmente = estadosLidos({ id: OUTRA, estado: "em_execucao" }); assert.ok(!fica(`A tarefa ${OUTRA} foi cancelada.`, { ...ativa, estadosLidos: desmente }), "estado lido desmente");
  assert.ok(!fica(`A ordem ${COD} foi cancelada.`, { ...ativa, estadosLidos: lido }), "a ordem deste pedido segue em execução");
});
test("N3-03 código lido do banco sem estado conhecido (correção do D3): o fato sobre OUTRA tarefa/ordem fica; código inventado sai", () => {
  const ativa = { itens: [{ titulo: "Filtro", tarefa: TSK, estado: "acionada", ordem: { ...O(COD, "em_execucao"), acionada_em: "2026-12-25T17:57:00Z" } }], ordens: [O(COD, "em_execucao")], temOrdem: true, temTarefa: true };
  for (const t of [`A tarefa ${OUTRA} foi cancelada.`, `A ordem ${OUTRA_ORD} foi cancelada.`, `A tarefa ${OUTRA} está cancelada.`]) assert.ok(fica(t, ativa), t);
  assert.ok(!fica("A tarefa TSK-20261202-ZZZZZZ foi cancelada.", ativa), "código que não veio do banco");
});
test("N3-02 estadosLidos: lê objeto, lista e texto JSON (resultado de ferramenta); ignora o que não é código", () => {
  const m = estadosLidos({ a: [{ id: OUTRA, estado: "cancelada" }, { codigo: "x", estado: "y" }] }, '{"ordem_id":"' + COD + '","estado":"em_execucao","tarefa":"' + TSK + '"}');
  assert.equal(m.get(OUTRA), "cancelada"); assert.equal(m.get(COD), "em_execucao"); assert.equal(m.has(TSK), false, "tarefa ao lado de uma ordem não herda o estado da ordem"); assert.equal(m.size, 2);
});

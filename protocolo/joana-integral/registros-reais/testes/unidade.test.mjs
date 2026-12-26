// Registros reais: a situação calculada e a conferência da resposta, sem banco
import { test } from "node:test"; import assert from "node:assert/strict";
import { situacao, maestro, contradicoes, fechar, foco, textoRegistros, anotarPainel, comRegistros, MARCA_REGISTRO } from "../funcao/registros.mjs";
const T = "TSK-20261226-ZS3GNA", O1 = "ORD-20261226-LABA9TD0", O2 = "ORD-20261226-PBF0MHE5", C = (x) => x.repeat(40), em = "2026-12-26T17:40:00Z";
const d1 = (x = {}) => ({ codigo: O1, para: "dev1-claude", tipo: "executar", estado: "concluida", concluida_em: em, acionada_em: em, entrega: { ramo: "entrega/x", commit: C("a") }, ...x }), d3 = (x = {}) => ({ codigo: O2, para: "desenvolvedor-3", tipo: "auditar", estado: "concluida", concluida_em: em, parecer: { veredito: "APROVADO", commit: C("a"), autenticado: true }, ...x });
const tar = (ordens, x = {}) => ({ tarefa: T, titulo: "Botão", estado_maestro: "atribuida", citada: true, do_pedido: true, ordens_total: ordens.length, ordens, ...x }), reg = (...tarefas) => ({ status: 200, autorizado: true, lido_em: em, total: tarefas.length, tarefas });
const PRONTA = tar([d3(), d1()]), NOVA = tar([d1({ estado: "em_execucao", entrega: null, concluida_em: null })]);

test("RU-01 situação: cada ponto do ciclo dá o texto certo, e só o parecer autenticado, legível e da entrega atual vira aprovação", () => {
  const V = (...o) => situacao(tar(o)).veredito, X = (...o) => situacao(tar(o)).texto;
  assert.match(X(), /nenhuma ordem de execução/); assert.match(X(d1({ estado: "pendente", acionada_em: null })), /sem acionamento aceito/); assert.match(X(d1({ estado: "em_execucao" })), /em andamento/); assert.match(X(d1({ estado: "impedida" })), /IMPEDIDA/); assert.match(X(d1({ estado: "cancelada" })), /nenhuma ordem vigente.*cancelada/);
  assert.match(X(d1()), /entrega no commit aaaaaaa; auditoria do D3 dessa entrega ainda não registrada/); assert.match(X(d1({ entrega: null })), /sem linha de entrega legível/); assert.match(X(d3({ estado: "acionada" }), d1()), /em andamento.*antes, ORD-20261226-LABA9TD0 \(D1\) concluida/);
  assert.equal(V(d3(), d1()), "aprovado"); assert.match(X(d3(), d1()), /D3 APROVOU.*decisão do titular/); assert.equal(V(d3({ parecer: { veredito: "CORRIGIR", commit: C("a"), autenticado: true } }), d1()), "corrigir");
  assert.equal(V(d3({ parecer: null }), d1()), "ilegivel"); assert.equal(V(d3({ parecer: { veredito: "APROVADO", commit: C("a"), autenticado: false } }), d1()), "ilegivel"); assert.equal(V(d3({ parecer: { veredito: "APROVADO", commit: C("b"), autenticado: true } }), d1()), "outra_entrega"); assert.equal(V(d3(), d1({ entrega: null })), "outra_entrega");
  assert.match(X(d1({ codigo: "ORD-20261226-AAAAAAAA", estado: "em_execucao", vencida: true, expira_em: em }), d3(), d1()), /VENCIDA/); const inf = situacao(tar([{ ...d1(), tipo: "informar" }])); assert.deepEqual([inf.entregue, inf.veredito], [false, null], "informar não é entrega nem auditoria"); assert.match(inf.texto, /nenhuma ordem de execução/);
  assert.match(maestro(PRONTA), /não acompanhou/); assert.doesNotMatch(maestro(tar([])), /não acompanhou/); assert.doesNotMatch(maestro(tar([d1()], { estado_maestro: "publicada" })), /não acompanhou/);
});
test("RU-02 frase falsa sobre o que o registro mostra é reconhecida", () => {
  for (const [t, f] of [[PRONTA, `A ${T} está atribuída, aguardando início.`], [PRONTA, `A ${T} ainda não foi entregue.`], [PRONTA, `O D1 não terminou a ${T}.`], [PRONTA, `A ordem ${O1} está em execução.`], [NOVA, `A ${T} foi concluída.`], [NOVA, `O D3 aprovou a ${T}.`], [NOVA, `A ordem ${O1} foi concluída ontem.`], [tar([d1()]), `A auditoria da ${T} está aprovada.`]]) assert.equal(contradicoes(f, reg(t)).length, 1, f);
  assert.deepEqual(contradicoes("Ainda não foi entregue.", reg(PRONTA), [PRONTA]).map((x) => x.certa), [false], "sem código, só pede para refazer");
});
test("RU-03 frase verdadeira, de outro assunto ou sobre o próprio Maestro fica (lição de A-1, N-3 e R-4 do D3)", () => {
  for (const [t, f] of [[PRONTA, `A ${T} foi concluída e o D3 aprovou.`], [PRONTA, `No Maestro, a ${T} ainda está atribuída.`], [PRONTA, `A ${T} ainda não foi homologada nem publicada.`], [PRONTA, "O D1 não começou a tela de férias, TSK-20261226-AAAAAA."], [PRONTA, `A ${T} foi entregue; a TSK-20261226-AAAAAA não começou.`], [PRONTA, `A ${T} foi entregue e a TSK-20261226-AAAAAA não começou.`], [NOVA, `A ${T} ainda não foi concluída.`], [NOVA, `Quando a ${T} for concluída, o D3 audita.`], [NOVA, `A ${T} está em execução com o D1.`], [NOVA, `Os testes da ${T} foram aprovados pelo D1.`], [NOVA, `O D3 ainda não aprovou a ${T}.`], [tar([d1()]), `A ${T} foi entregue e aguarda o D3.`]]) assert.deepEqual(contradicoes(f, reg(t)), [], f);
  const s = `A ${T} foi concluída e o D3 aprovou. O resto segue.`; assert.ok(fechar(s, reg(PRONTA), `Como está a ${T}?`).startsWith(s));
});
test("RU-04 fechamento: citada ou pergunta de andamento leva o registro; assunto comum não; frase desmentida sai; leitura que falhou é dita; cabe no limite", () => {
  const f = fechar(`A ${T} está atribuída. Posso ajudar em mais algo.`, reg(PRONTA), `Como está a ${T}?`); assert.doesNotMatch(f.split(MARCA_REGISTRO)[0], /atribuída/); assert.match(f, /Posso ajudar/); assert.match(f, /D3 APROVOU/);
  const P = tar([d3(), d1()], { citada: false }); assert.equal(foco(reg(P), "O D1 já terminou?").length, 1); for (const q of ["Qual é a capital da Bahia?", "Obrigado, Joana."]) assert.equal(fechar("Certo.", reg(P), q), "Certo.");
  assert.match(fechar("Vou ver.", { status: 500 }, `E a ${T}?`), /a leitura falhou/); assert.equal(fechar("Vou ver.", { status: 500 }, "Bom dia"), "Vou ver."); assert.equal(fechar("x y z", undefined, `E a ${T}?`), "x y z"); assert.equal(fechar("x y z", { status: 200, autorizado: false }, `E a ${T}?`), "x y z");
  const g = fechar("a ".repeat(3000), reg(PRONTA), T); assert.ok(g.length <= 4000 && /D3 APROVOU/.test(g));
});
test("RU-05 texto ao modelo: painel corrigido na própria linha, lista cortada e falha ditas; quem não é titular não recebe nada", async () => {
  const pn = { status: 200, maestro: { abertas: [{ id: T, estado: "atribuida" }, { id: "TSK-20261226-AAAAAA", estado: "atribuida" }] } }, a = anotarPainel(pn, reg(PRONTA)); assert.equal(a.maestro.abertas[0].estado, "atribuida no Maestro; na Central: entregue e aprovada pelo D3"); assert.equal(a.maestro.abertas[1].estado, "atribuida"); assert.equal(pn.maestro.abertas[0].estado, "atribuida", "não altera o lido");
  assert.match(textoRegistros({ ...reg(PRONTA), total: 30 }), /LISTA INCOMPLETA: 1 de 30/); assert.match(textoRegistros({ status: 500 }), /indisponível/); assert.equal(textoRegistros({ status: 200, autorizado: false }), null); assert.equal(textoRegistros(undefined), null);
  const s = { status: 200, tarefas: [{ id: T, estado: "atribuida" }] }; assert.match((await comRegistros(s, async (l) => { assert.deepEqual(l, [T]); return reg(PRONTA); })).tarefas[0].na_central, /D3 APROVOU/); assert.match((await comRegistros(s, async () => { throw new Error("caiu"); })).aviso, /Central não respondeu/);
});

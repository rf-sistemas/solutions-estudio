// ORD-20261227-7N61AYDE · regressão da classificação (339, 373, 520) e contraprovas. Dados fictícios; nenhum banco, nenhuma ordem real.
// Rodar por rodar.sh. Com FUNCAO = função em uso sem encaixe, C-01 a C-03 e L-01 falham: é o defeito.
import { test } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path";
const F = process.env.FUNCAO;
const I = await import(path.join(F, "intencao.mjs")), E = await import(path.join(F, "encaminhar.mjs"));
const casos = JSON.parse(fs.readFileSync(process.env.INCIDENTES, "utf8"));   // dados reais, privados: rodar.sh busca no solutions-tests
const txt = (s) => casos.find((m) => m.seq === s).texto;
function porta({ registrar } = {}) { const chamadas = [];
  const rpc = async (fn, { op, p }) => { chamadas.push(fn + ":" + op);
    if (fn === "joana_missao") return { status: 404 };
    if (op === "situacao") return { status: 200, ligado: true, autorizado: true, projeto_ok: true, projeto: "teste", itens: [] };
    if (op === "ler") return { status: 200, itens: [] };
    if (op === "registrar") return registrar ? registrar(p) : { status: 500 };
    return { status: 500, erro: "op inesperada " + op }; };
  return { enc: E.criarEncaminhador({ rpc, emitir: async () => { throw new Error("não emite no teste"); }, espera: async () => {} }), chamadas };
}
const preparar = (seq, texto) => porta().enc.preparar({ protocolo: "DEM-20000101-TESTE001", seq }, texto, []);

test("C-01 · 339: «após a entrega, ao D3» não é condição; segue a pergunta comum, sem citar condição", async () => {
  assert.equal(I.condicao(txt(339)), null);
  const e = await preparar(339, txt(339)); assert.ok(e.resultado?.confirmar, JSON.stringify(e.resultado)); assert.equal(e.resultado.confirmar.condicao, undefined);
  assert.doesNotMatch(E.recibo(e.resultado), /condição/);
});
test("C-02 · 373: limite de segurança e item do relatório não são condição; segue a pergunta comum", async () => {
  assert.equal(I.condicao(txt(373)), null);
  const e = await preparar(373, txt(373)); assert.ok(e.resultado?.confirmar); assert.equal(e.resultado.confirmar.condicao, undefined);
});
test("C-03 · 520: «Validar em laboratório» é trabalho; o comando explícito sai numa entrega só, autorizado por comando", async () => {
  assert.equal(I.condicao(txt(520)), null); assert.equal(I.comando(txt(520)), true);
  const e = await preparar(520, txt(520)); assert.equal(e.oferecer, true); assert.equal(e.autorizacao?.por, "comando"); assert.equal(e.resultado, null);
});
const BLOQUEIA = [   // [texto, o que tem de continuar acontecendo]
  ["Encaminhe ao D1: tela de login, se o Bruno aprovar.", "condicao"],
  ["Encaminhe ao D1: tela de login. Validado pelo titular.", "condicao"],
  ["Encaminhe ao D1: tela de login, após validar em laboratório com o Bruno.", "condicao"],
  ["Encaminhe ao D1: tela de login, mediante autorização do Renato.", "condicao"],
  ["Encaminhe ao D1: tela de login, depende da aprovação do Bruno.", "condicao"],
  ["Encaminhe ao D1: tela de login, sem ultrapassar autorizações. Só depois que o Bruno aprovar.", "condicao"],
  ["Desenvolva a tela de login e, após a entrega, encaminhe ao D1.", "condicao"],
  ["Encaminhe ao D1: tela de login, aguardando o ok do Bruno.", "condicao"],
  ["Encaminhe ao D1: tela de login depois que o Bruno validar em laboratório.", "condicao"],
  ["Encaminhe ao D1: tela de login, quando o titular aprovar.", "condicao"],
  ["Encaminhe ao D1: tela de login. Validar em laboratório se o Bruno liberar.", "condicao"],
  // YEB1XTEH (parecer do D3, V8063P6L): as duas primeiras são do parecer; as outras, da mesma família
  ["Encaminhe ao D1: tela de login. O Bruno precisa testar e validar em laboratório primeiro.", "condicao"],
  ["Encaminhe ao D1: tela de login. É o que depende da autorização do Renato.", "condicao"],
  ["Encaminhe ao D1: tela de login. O titular vai revisar e validar em laboratório.", "condicao"],
  ["Encaminhe ao D1: tela de login. É o que depende da aprovação do Bruno.", "condicao"],
  ["Encaminhe ao D1: tela de login. É o que depende da sua assinatura.", "condicao"],
  ["Encaminhe ao D1: tela de login. É o que depende da minha assinatura ou da autorização do Renato.", "condicao"],
  ["Encaminhe ao D1: tela de login. É o que depende da minha assinatura e aprovação pelo Bruno.", "condicao"],
  ["Encaminhe ao D1 amanhã: tela de login.", "sem_comando"],
  ["Encaminhe ao D1: tela de login. Deixe para amanhã.", "sem_comando"],
  ["Encaminhe ao D1: tela de login. O D3 auditará somente essa alteração, mas só quando eu avisar.", "sem_comando"],
  ["Encaminhe ao D1: tela de login, desisti.", "sem_comando"],
  ["Não encaminhe ao D1 a tela de login.", "nao_sai"],
  ["Encaminhe ao D1: faça o merge no main e libere o acesso ao banco.", "nao_sai"],
];
for (const [k, [t, esperado]] of BLOQUEIA.entries()) test(`K-${String(k + 1).padStart(2, "0")} · contraprova (${esperado}): ${t}`, async () => {
  const e = await preparar(1000 + k, t);
  assert.notEqual(e.autorizacao?.por, "comando", "não pode sair por comando");
  if (esperado === "condicao") { assert.ok(I.condicao(t), "tem de achar a condição"); assert.equal(I.comando(t), false); }
  if (esperado === "sem_comando") assert.equal(I.comando(t), false);
  if (esperado === "nao_sai") assert.notEqual(e.oferecer && e.autorizacao?.por === "comando", true);
});
test("L-01 · limite diário: o número do banco aparece como USO, não como teto", async () => {
  const { enc } = porta({ registrar: () => ({ status: 409, codigo: "limite_dia", erro: "limite de 9 encaminhamentos em 24 h atingido" }) });
  const r = await enc.executar({ protocolo: "DEM-20000101-TESTE001", seq: 1, autorizacao: { por: "comando" } }, { titulo: "Tela de login", objetivo: "Tela de login simples" });
  assert.equal(E.recibo(r), "Registro: NÃO encaminhado. Motivo: o teto diário de encaminhamentos da Joana nativa foi atingido (9 usados nas últimas 24 h).");
  const { enc: e2 } = porta({ registrar: () => ({ status: 409, codigo: "limite_dia", erro: "limite de 24 encaminhamentos em 24 h atingido", teto: 24 }) });
  assert.match(E.recibo(await e2.executar({ protocolo: "DEM-20000101-TESTE001", seq: 2, autorizacao: { por: "comando" } }, { titulo: "Tela de login", objetivo: "Tela de login simples" })), /24 usados nas últimas 24 h, teto 24\)/);
  const { enc: e3 } = porta({ registrar: () => ({ status: 409, codigo: "limite_dia", erro: "limite individual de 24 h do D2 na Central atingido (12 de 12)" }) });
  assert.match(E.recibo(await e3.executar({ protocolo: "DEM-20000101-TESTE001", seq: 3, autorizacao: { por: "comando" } }, { titulo: "Tela de login", objetivo: "Tela de login simples" })), /\(12 de 12\)\.$/);   // outro texto passa como veio
});
// Achados PRÉ-EXISTENTES (iguais na função em uso, fora do escopo desta ordem; nada foi flexibilizado nem corrigido aqui):
const ACHADOS = [["Desenvolva a tela de login. Encaminhe ao D1 após a entrega do material pelo fornecedor.", "«após» no meio da oração não é lido como condição (nem antes, nem agora)"],
  ["Encaminhe ao D1: publique em produção a tela de login.", "sai como comando ao D1 (nem antes, nem agora); o D1 não publica, mas a Joana não recusa como ato exclusivo"]];
for (const [k, [t, nota]] of ACHADOS.entries()) test(`P-${k + 1} · pré-existente: ${nota}`, { todo: "achado para o D3; igual à função em uso" }, () => { assert.ok(I.condicao(t) || I.comando(t) === false); });

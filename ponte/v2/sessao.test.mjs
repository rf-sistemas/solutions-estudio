// node --test ponte/v2/sessao.test.mjs — a fase vai à Central com a sessão REAL (assinada no pedido do agente), não com a execução do GitHub.
import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
const { sessaoReal, sessaoDaFase, comSessao } = await import(new URL("./sessao.mjs", import.meta.url));
const RUN = "https://github.com/rf-sistemas/solutions-estudio/actions/runs/51723207800", U = "5791cc39-e21a-54d8-a213-77ab49cf0b4d";
test("PS-01 sessaoReal aceita só formato de sessão (uuid, session_…, cse_…)", () => {
  for (const v of [U, "session_01ABCdef", "cse_019f95wBKAubPgZJF7N61DPF"]) assert.equal(sessaoReal(v), v);
  for (const v of [RUN, "", null, 42, "run/1", "cse_x", "session_<script>", U + " ; drop", { toString: () => U }]) assert.equal(sessaoReal(v), null);
});
test("PS-02 a ponte manda a sessão do pedido; sem ela, a execução — o comportamento de hoje fica igual para pedido antigo", () => {
  assert.equal(sessaoDaFase({ sessao: U }, RUN), U); assert.equal(sessaoDaFase({}, RUN), RUN); assert.equal(sessaoDaFase({ sessao: RUN }, RUN), RUN); assert.equal(sessaoDaFase({}, undefined), null); assert.equal(sessaoDaFase({}, ""), null);
});
test("PS-03 o agente põe a sessão desta conversa só nas fases, sem sobrescrever a informada e sem mudar outros pedidos", () => {
  const env = { CLAUDE_CODE_SESSION_ID: "cse_019f95wBKAubPgZJF7N61DPF" }, nota = { acao: "nota", texto: "x" };
  assert.equal(comSessao({ acao: "fase", fase: "recebida" }, env).sessao, env.CLAUDE_CODE_SESSION_ID); assert.equal(comSessao({ acao: "fase", sessao: U }, env).sessao, U);
  assert.equal(comSessao(nota, env), nota); assert.equal(comSessao({ acao: "fase" }, {}).sessao, undefined); assert.equal(comSessao({ acao: "fase" }, { CLAUDE_CODE_SESSION_ID: "lixo" }).sessao, undefined);
});
test("PS-04 só estas linhas mudaram: executar.mjs e agente.mjs usam as funções; nenhum outro caminho grava o campo sessão da fase", () => {
  const e = readFileSync(new URL("./executar.mjs", import.meta.url), "utf8"), a = readFileSync(new URL("./agente.mjs", import.meta.url), "utf8");
  assert.match(e, /sessao: sessaoDaFase\(p, process\.env\.EXECUCAO_URL\)/); assert.equal((e.match(/sessao:/g) || []).length, 1); assert.match(e, /execucao: EXECUCAO/, "a execução continua no registro do resultado da ponte");
  assert.match(a, /const corpo = comSessao\(JSON\.parse\(a3\)\)/);
});

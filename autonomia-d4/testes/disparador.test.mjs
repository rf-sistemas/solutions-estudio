// D4 · 4ª missão · item 7 e V-6 — unidade do disparador de referência (autorização, vez, recuperação) e da porta de autoria (git real).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rodada, autorizacao, vezEmMemoria } from "../coordenacao/disparador.mjs";
import { autoriaDaEntrega } from "../coordenacao/autoria.mjs";

const AGORA = new Date("2026-12-20T23:00:00Z"), T1 = "TSK-20261220-NOITE1", T2 = "TSK-20261220-NOITE2", FORA = "TSK-20261220-FORA00";
const sitAberta = (fim = "2026-12-21T07:00:00Z", escopo = [T1, T2]) => ({ aberta: { janela: "ORD-20261220-JANELA01", fim, escopo, agentes: { "dev1-claude": 8 } }, saldos: {} });
const portasFalsas = (sit, extra = {}) => {
  const log = [], args = [];
  return { log, args, situacao: async () => (typeof sit === "function" ? sit() : sit), historico: async (t) => ({ ordens: [], historico: { projeto: "sol", repositorios: ["rf-sistemas/solutions-estudio"], tarefa: t, completo: true, total: 0 } }),
    retomaveis: async () => [], emitir: async (o) => (log.push("emitir:" + o.tarefa), args.push(o), { status: 201 }), retomar: async () => ({}), vez: vezEmMemoria(() => AGORA.getTime()),
    interruptor: async () => true, ...extra };
};

test("D-1 sem janela, janela no fim ou sem escopo: a rodada não faz nada", async () => {
  for (const [sit, re] of [[{ aberta: null }, /sem janela/], [sitAberta("2026-12-20T23:05:00Z"), /termina em menos/], [sitAberta(undefined, null), /escopo/]]) {
    const p = portasFalsas(sit); const r = await rodada(p, { agora: () => AGORA });
    assert.equal(r.executou, false); assert.match(r.motivo, re); assert.deepEqual(p.log, []);
  }
});
test("D-2 autorização vigente: só as tarefas do ESCOPO andam (a de fora é ignorada)", async () => {
  const p = portasFalsas(sitAberta()); const r = await rodada(p, { agora: () => AGORA, tarefas: [T1, FORA] });
  assert.equal(r.executou, true); assert.deepEqual(r.tarefas, [T1]); assert.deepEqual(p.log, ["emitir:" + T1]);
});
test("D-3 concorrência: duas rodadas ao mesmo tempo → só uma executa; a vez é solta no fim (inclusive com erro)", async () => {
  const vez = vezEmMemoria(() => AGORA.getTime()); let soltar;
  const lenta = portasFalsas(sitAberta(), { vez, emitir: () => new Promise((ok) => (soltar = () => ok({ status: 201 }))) });
  const r1 = rodada(lenta, { agora: () => AGORA, dono: "A", tarefas: [T1] });
  await new Promise((ok) => setTimeout(ok, 5));
  const r2 = await rodada(portasFalsas(sitAberta(), { vez }), { agora: () => AGORA, dono: "B" });
  assert.equal(r2.executou, false); assert.match(r2.motivo, /outra coordenação/);
  soltar(); assert.equal((await r1).executou, true); assert.equal(vez.estado().dono, null);
  const comErro = portasFalsas(sitAberta(), { vez, emitir: async () => { throw new Error("queda"); } });
  await assert.rejects(rodada(comErro, { agora: () => AGORA, dono: "C" }), /queda/); assert.equal(vez.estado().dono, null, "finally solta a vez");
});
test("D-4 recuperação: quem caiu segurando a vez a perde quando o prazo vence; a próxima rodada assume do banco", async () => {
  let t = AGORA.getTime(); const vez = vezEmMemoria(() => t);
  assert.equal(await vez.tomar("caiu", 300), true);   // a coordenação A caiu aqui, sem soltar
  assert.equal((await rodada(portasFalsas(sitAberta(), { vez }), { agora: () => AGORA, dono: "B" })).executou, false);
  t += 301e3;
  assert.equal((await rodada(portasFalsas(sitAberta(), { vez }), { agora: () => AGORA, dono: "B" })).executou, true);
});
test("D-5 a janela fecha NO MEIO da rodada: a ação seguinte é recusada antes de sair (autorização conferida a cada ação)", async () => {
  let aberta = true; const p = portasFalsas(() => (aberta ? sitAberta() : { aberta: null }));
  const emitir = p.emitir; p.emitir = async (o) => { const r = await emitir(o); aberta = false; return r; };   // a 1ª emissão sai; a janela fecha logo depois
  const r = await rodada(p, { agora: () => AGORA });
  assert.deepEqual(p.log, ["emitir:" + T1]); assert.equal(r.recusadas.length, 1); assert.match(r.recusadas[0].motivo, /sem janela/);
});
test("D-6 autorizacao() é só leitura da situação da janela (sem efeito)", async () => {
  let n = 0; const a = await autorizacao({ situacao: async () => (n++, sitAberta()) }, { agora: () => AGORA });
  assert.equal(a.vigente, true); assert.equal(n, 1);
});

test("D-7 interruptor: desligado (ou ilegível) = nada acontece, mesmo com janela aberta", async () => {
  for (const v of [false, null, "sim"]) { const p = portasFalsas(sitAberta(), { interruptor: async () => v }); const r = await rodada(p, { agora: () => AGORA });
    assert.equal(r.executou, false); assert.match(r.motivo, /interruptor/); assert.deepEqual(p.log, []); }
  assert.equal((await rodada(portasFalsas(sitAberta(), { interruptor: async () => true }), { agora: () => AGORA })).executou, true);
});

// ---------------- v16 final (parecer D3 db9a5df) ----------------
test("G-2 interruptor AUSENTE, ou que falha ao ler, = desligado (falha fechada); contraprova: presente e true executa", async () => {
  const sem = portasFalsas(sitAberta()); delete sem.interruptor;
  const r = await rodada(sem, { agora: () => AGORA }); assert.equal(r.executou, false); assert.match(r.motivo, /ausente/); assert.deepEqual(sem.log, []);
  const erro = portasFalsas(sitAberta(), { interruptor: async () => { throw new Error("config ilegível"); } });
  assert.equal((await rodada(erro, { agora: () => AGORA })).executou, false);
  assert.equal((await rodada(portasFalsas(sitAberta()), { agora: () => AGORA })).executou, true);
});
test("G-1 exclusividade com o dono PADRÃO: duas rodadas simultâneas sem dono informado → só uma executa, e a 2ª não solta a vez da 1ª", async () => {
  const vez = vezEmMemoria(() => AGORA.getTime()); let soltar;
  const lenta = portasFalsas(sitAberta(), { vez, emitir: () => new Promise((ok) => (soltar = () => ok({ status: 201 }))) });
  const r1 = rodada(lenta, { agora: () => AGORA, tarefas: [T1] });
  await new Promise((ok) => setTimeout(ok, 5));
  const dono1 = vez.estado().dono; assert.match(dono1, /^disparador:[0-9a-f-]{36}$/, "dono único por invocação");
  const r2 = await rodada(portasFalsas(sitAberta(), { vez }), { agora: () => AGORA });
  assert.equal(r2.executou, false); assert.equal(vez.estado().dono, dono1, "a 2ª não soltou a vez da 1ª");
  soltar(); assert.equal((await r1).executou, true); assert.equal(vez.estado().dono, null);
  assert.equal(await vez.tomar("x", 300), true); assert.equal(await vez.tomar("x", 300), false, "nem o mesmo dono toma duas vezes");
});
test("G-5 o disparador emite marcado como rotina (joana_disparador) e SEM a exceção de conhecidas", async () => {
  const p = portasFalsas(sitAberta()); await rodada(p, { agora: () => AGORA, tarefas: [T1] });
  assert.equal(p.args[0].rotina, "joana_disparador"); assert.equal("conhecidas" in p.args[0], false);
});

// ---- V-6: autoria no git (repositório temporário real) ----
const repo = () => {
  const d = mkdtempSync(join(tmpdir(), "d4-autoria-")); const g = (...a) => execFileSync("git", ["-C", d, ...a], { encoding: "utf8" }).trim();
  g("init", "-q", "-b", "main"); g("config", "user.name", "Claude"); g("config", "user.email", "noreply@anthropic.com");
  const c = (msg) => { g("commit", "-q", "--allow-empty", "-m", msg); return g("rev-parse", "HEAD"); };
  return { d, g, c };
};
const D3 = { sessoes: ["session_019f95wABv4g2xZW7k3AzC19"], marcadores: ["^D3 "] };
test("V6-2 autoria real no git: entrega só do D1 = ok; com commit de sessão do D3 = conflito; commit inexistente = não verificado", () => {
  const { d, c } = repo();
  const base = c("base");
  const d1a = c("D1 entrega parte 1\n\nClaude-Session: https://claude.ai/code/session_D1aaaaaaaaaaaa");
  const ok = autoriaDaEntrega({ dir: d, base, commit: d1a, d3: D3 });
  assert.deepEqual([ok.verificado, ok.d3, ok.conferidos], [true, false, 1]);
  const d3c = c("ajuste\n\nClaude-Session: https://claude.ai/code/session_019f95wABv4g2xZW7k3AzC19");
  const d1b = c("D1 entrega parte 2");
  const r = autoriaDaEntrega({ dir: d, base, commit: d1b, d3: D3 });
  assert.equal(r.d3, true); assert.deepEqual(r.commits, [d3c.slice(0, 7)]);
  assert.equal(autoriaDaEntrega({ dir: d, base, commit: "f".repeat(40), d3: D3 }).verificado, false);
  assert.equal(autoriaDaEntrega({ dir: "/nao/existe", base, commit: d1b, d3: D3 }).verificado, false);
});

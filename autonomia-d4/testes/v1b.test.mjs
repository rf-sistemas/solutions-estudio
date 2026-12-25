// D4 · Demanda nº 20 · V-1b (proposta do D1, FS-6 do parecer D3 sobre 63a50e3) INTEGRADA na origem: o passo do D4 (proximoPasso) passa a
// conferir a entrega pelo padrão ENTREGA do D1 (E-1..E-7) quando o conferirConclusao é injetado. O diff aplicado é o do D1, literal
// (040253f:protocolo/maestro/ciclo/PROPOSTA-D4-V1b.diff); o conferirConclusao é o ORIGINAL do D1 (git archive 040253f, sem cópia) e o escopo
// é o do Registro do D7 (da249c4). FS-6: o D3 achou 38 de 400 casos que o Maestro recusa e o leitor do D4 aceitava — com a V-1b, zero.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, execSync } from "node:child_process";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { proximoPasso, lerEntrega, D1, D3 } from "../coordenacao/proximo-passo.mjs";
import { tique } from "../coordenacao/laco.mjs";
import { registrarProximoPasso } from "../mcp/central-fila.ts";
import { sha40, AUTORIA_OK } from "./apoio/vinculo.mjs";

const GIT = process.env.D4_GIT || new URL("../../", import.meta.url).pathname, D1_MAESTRO = "040253f", D7_REGISTRO = "da249c4";
const git = (...a) => execFileSync("git", ["-C", GIT, ...a], { encoding: "utf8", maxBuffer: 1 << 26 });
const tmp = mkdtempSync(join(tmpdir(), "d4-v1b-")); mkdirSync(join(tmp, "r"));
execSync(`git -C ${GIT} archive ${D1_MAESTRO} protocolo/maestro/ciclo/entrega.mjs | tar -x -C ${join(tmp, "r")}`);
const { conferirConclusao } = await import(pathToFileURL(join(tmp, "r/protocolo/maestro/ciclo/entrega.mjs")).href);
const escopo = JSON.parse(git("show", `${D7_REGISTRO}:registro-agentes/escopo.json`));
const V1B = git("show", `${D1_MAESTRO}:protocolo/maestro/ciclo/PROPOSTA-D4-V1b.diff`);

const AGORA = new Date("2026-12-21T15:00:00Z"), TSK = "TSK-20261221-V1BXXX";
const h = (n) => new Date(AGORA.getTime() + n * 3600e3).toISOString();
const ordem = (codigo, det) => ({ id: 1, codigo, para: D1, tipo: "executar", tarefa: TSK, texto: "[finalidade: execucao] x", estado: "concluida",
  criada_em: h(-3), expira_em: h(5), atividade: [{ fase: "conclusao", detalhe: det, em: h(-1) }] });
const painel = (o) => ({ ordens: [o], canais: [], historico: { projeto: "sol", repositorios: ["solutions-estudio", "ia-propria-solutions", "solutions-tests", "maestro-canal"].map((x) => "rf-sistemas/" + x) /* todos: aqui só se testa a V-1b; o S20-1 tem suíte própria */, tarefa: TSK, completo: true, total: 1 } });
const L = ({ repo = "rf-sistemas/solutions-estudio", ramo = "entrega/ord-20261221-aaaaaaaa", commit = sha40("v1b") } = {}) => `ENTREGA: repo=${repo} ramo=${ramo} commit=${commit}`;
const COD = "ORD-20261221-AAAAAAAA";
const passo = (det, opc = {}, cod = COD) => proximoPasso(painel(ordem(cod, det)), TSK, AGORA, { autoria: AUTORIA_OK, aceitarSemEd25519: true, ...opc });
const V = { conferirConclusao, escopo };

test("V1B-0 o diff aplicado é o do D1, literal: as 7 linhas da proposta estão no proximo-passo.mjs", () => {
  const novas = V1B.split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).map((l) => l.slice(1));
  assert.equal(novas.length, 7);
  const arq = execFileSync("cat", [new URL("../coordenacao/proximo-passo.mjs", import.meta.url).pathname], { encoding: "utf8" });
  assert.ok(arq.includes(novas.join("\n")), "bloco V-1b inteiro e na ordem");
});

test("V1B-1 sem a injeção nada muda (compatível com a v16 auditada): a entrega fora do padrão segue para o D3", () => {
  for (const det of [L({ ramo: "claude/d1-outro" }), L({ repo: "rf-sistemas/solutions-tests" })]) assert.equal(passo(det).etapa, "3-encaminhar-d3");
});

test("V1B-2 com o padrão do D1: cada regra fora vira 'entrega-fora-do-padrao' (pedir_decisao) com o motivo; a boa segue com o vínculo V-2", () => {
  const casos = [
    [L({ ramo: "claude/d1-outro" }), /E-6/], [L({ repo: "rf-sistemas/solutions-tests", ramo: "entrega/ord-20261221-aaaaaaaa" }), /E-4 .*classe auditoria/],
    [L({ repo: "cliente-ficticio/sistema" }), /E-4 .*fora do escopo/], [L({ ramo: "main" }), /E-5/],
    [L() + "\n" + L({ commit: sha40("outra") }), /E-2/], [L() + "\nENTREGA: repo=x ramo=y", /E-3/],
  ];
  for (const [det, re] of casos) { const p = passo(det, V); assert.equal(p.acao, "pedir_decisao", det); assert.equal(p.etapa, "entrega-fora-do-padrao"); assert.match(p.motivo, re); assert.match(p.motivo, /V-1b/); assert.equal(p.referencia, COD); }
  const ok = passo("Feito.\n" + L(), V);
  assert.equal(ok.etapa, "3-encaminhar-d3"); assert.match(ok.ordem.texto, new RegExp(`AUDITAR ENTREGA: repo=rf-sistemas/solutions-estudio ramo=entrega/ord-20261221-aaaaaaaa commit=${sha40("v1b")} execucao=${COD}`));
  assert.equal(passo(L(), { conferirConclusao }).etapa, "entrega-fora-do-padrao", "sem escopo: falha fechada (E-4)");
});

test("V1B-3 E-7 com evidência do git: commit que não é a ponta do ramo (ou ramo inexistente) para; a ponta certa segue", () => {
  const R = "rf-sistemas/solutions-estudio", ramo = "entrega/ord-20261221-aaaaaaaa";
  assert.match(passo(L(), { ...V, pontas: { [R]: { [ramo]: sha40("outro") } } }).motivo, /E-7 .*não é a ponta/);
  assert.match(passo(L(), { ...V, pontas: { [R]: {} } }).motivo, /E-7 .*não existe/);
  assert.equal(passo(L(), { ...V, pontas: { [R]: { [ramo]: sha40("v1b") } } }).etapa, "3-encaminhar-d3");
});

test("V1B-4 laço (tique): com o padrão injetado, a entrega fora vai ao humano e NADA é emitido; contraprova sem a injeção: emite o auditar", async () => {
  const det = L({ ramo: "claude/d1-outro" }), emitidas = [];
  const portas = { historico: async () => painel(ordem(COD, det)), situacao: async () => ({}), retomaveis: async () => [], autoria: async () => AUTORIA_OK.x,
    emitir: async (o) => { emitidas.push(o); return { status: 201 }; }, retomar: async () => assert.fail("retomar") };
  const com = await tique(portas, [TSK], { agora: () => AGORA, aceitarSemEd25519: true, ...V });
  assert.equal(emitidas.length, 0); assert.equal(com.paraHumano[0]?.etapa, "entrega-fora-do-padrao");
  await tique(portas, [TSK], { agora: () => AGORA, aceitarSemEd25519: true });
  assert.equal(emitidas.length, 1); assert.equal(emitidas[0].para, D3, "sem a V-1b ligada, o FS-6 reaparece");
});

test("V1B-5 MCP central_proximo_passo com padraoEntrega: escopo lido da porta; fora do padrão = decisão; escopo indisponível = falha fechada", async () => {
  const det = L({ ramo: "claude/d1-outro" });
  const o = { ...ordem(COD, det), criada_em: new Date(Date.now() - 3600e3).toISOString(), expira_em: new Date(Date.now() + 5 * 3600e3).toISOString() };
  const roda = async (extras, d = det) => { const regs = {}; registrarProximoPasso((n, _d, _s, fn) => (regs[n] = fn), async () => assert.fail("painel"), { string: () => ({ regex: () => ({}) }) },
    { historico: async () => painel({ ...o, atividade: [{ fase: "conclusao", detalhe: d, em: o.criada_em }] }), autoria: async () => AUTORIA_OK.x, ...extras }); return regs.central_proximo_passo({ tarefa: TSK }); };
  assert.equal((await roda({})).etapa, "3-encaminhar-d3", "sem a opção: como hoje");
  assert.equal((await roda({ padraoEntrega: { conferirConclusao, escopo: async () => escopo } })).etapa, "entrega-fora-do-padrao");
  assert.equal((await roda({ padraoEntrega: { conferirConclusao, escopo: async () => null } }, L())).etapa, "entrega-fora-do-padrao");
  assert.equal((await roda({ padraoEntrega: { conferirConclusao, escopo: async () => escopo } }, L())).etapa, "3-encaminhar-d3");
});

test("V1B-6 FS-6 fechado: o gerador do D3 (4dc818d, mesma semente) — nenhum caso que o padrão do D1 recusa avança no passo do D4; sem a V-1b avançam", () => {
  let x = 20261221; const rnd = (n) => { x = (x * 1103515245 + 12345) % 2147483648; return x % n; };
  const S = "0123456789abcdef".repeat(3).slice(0, 40), cod = "ORD-X";
  const base = [`ENTREGA: repo=rf-sistemas/solutions-estudio ramo=entrega/ord-x commit=${S}`, `ENTREGA: repo=rf-sistemas/maestro-canal ramo=entrega/a commit=${S}`,
    `ENTREGA: repo=rf-sistemas/solutions-tests ramo=od1 commit=${S}`, `ENTREGA: repo=rf-sistemas/ia-propria-solutions ramo=marco/x commit=${S}`];
  const ins = [" ", "\t", "\u00a0", "\u2003", "\v", "\f", "\r", "x", "=", ":", "-", ".", "/", "*", "A", "é", "", "ENTREGA:", "\n"];
  let recusados = 0, avancamSem = 0, avancamCom = 0, aceitos = 0;
  for (let i = 0; i < 400; i++) {
    let t = base[rnd(base.length)];
    for (let k = 0, m = 1 + rnd(3); k < m; k++) { const p = rnd(t.length + 1), op = rnd(3);
      t = op === 0 ? t.slice(0, p) + ins[rnd(ins.length)] + t.slice(p) : op === 1 ? t.slice(0, p) + t.slice(p + 1) : t.slice(0, p) + t.slice(p).replace(/[a-f]/, (c) => c.toUpperCase()); }
    if (rnd(4) === 0) t = "Feito.\n" + t + (rnd(2) ? "\n" + base[rnd(base.length)] : "");
    const cf = conferirConclusao(t, { lerEntrega }, { escopo, ordem: cod });
    const sem = passo(t, {}, cod), com = passo(t, V, cod), avanca = (p) => p.etapa === "3-encaminhar-d3";
    if (cf.ok) { aceitos++; assert.equal(com.etapa, sem.etapa, "o que o padrão aceita anda igual: " + JSON.stringify(t)); continue; }
    recusados++;
    if (avanca(sem)) avancamSem++;
    if (avanca(com)) avancamCom++;
  }
  assert.equal(avancamCom, 0, "com a V-1b nenhum recusado avança ao D3");
  assert.ok(avancamSem > 0, `contraprova: sem a V-1b, ${avancamSem} recusados avançavam (FS-6)`);
  console.log(`# FS-6: 400 casos · padrão aceita ${aceitos} · recusa ${recusados} · avançavam ao D3 sem a V-1b ${avancamSem} · com a V-1b 0`);
});

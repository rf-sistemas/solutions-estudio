// RUNNER-IAP/1 · testes locais do runner proposto (entrega.mjs + entrega-testes.yml). Repositório da IAP SIMULADO (git local,
// sem rede, sem dependência). Rodar: node --test entregas/m7m8-d2/runner-iap/runner-iap.test.mjs
import { test } from "node:test"; import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { execFileSync, spawnSync } from "node:child_process"; import crypto from "node:crypto";
import { conferir } from "./conferir-execucao.mjs";
const AQUI = path.dirname(new URL(import.meta.url).pathname), SCRIPT = path.join(AQUI, "entrega.mjs");
const YML = fs.readFileSync(path.join(AQUI, "entrega-testes.yml"), "utf8");
const ORDEM = "ORD-20261218-D2TESTE1", RAMO = "entrega/ord-20261218-d2teste1";
const PKG = { name: "iap-sim", version: "0.0.0", type: "module", scripts: { test: "exit 0" } };
const LOCK = { name: "iap-sim", version: "0.0.0", lockfileVersion: 3, requires: true, packages: { "": { name: "iap-sim", version: "0.0.0" } } };

/** origem (bare) + clone com o ramo da ordem e o commit da entrega; devolve { dir, commit } */
function repo(arquivos, { ramo = RAMO, semLock = false } = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "runner-iap-")), bare = path.join(base, "o.git"), w = path.join(base, "w");
  const g = (d, ...a) => execFileSync("git", ["-C", d, ...a], { encoding: "utf8" }).trim();
  execFileSync("git", ["init", "-q", "--bare", bare]); fs.mkdirSync(w); g(w, "init", "-q", "-b", "main"); g(w, "config", "user.email", "t@t"); g(w, "config", "user.name", "t");
  fs.writeFileSync(path.join(w, "README.md"), "main\n"); g(w, "add", "-A"); g(w, "commit", "-q", "-m", "main"); g(w, "remote", "add", "origin", bare); g(w, "push", "-q", "origin", "main");
  g(w, "checkout", "-q", "-b", ramo);
  const todos = { "package.json": JSON.stringify(PKG), ...(semLock ? {} : { "package-lock.json": JSON.stringify(LOCK) }), ...arquivos };
  for (const [rel, t] of Object.entries(todos)) { const f = path.join(w, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); }
  g(w, "add", "-A"); g(w, "commit", "-q", "-m", "entrega"); g(w, "push", "-q", "origin", ramo); const commit = g(w, "rev-parse", "HEAD");
  const dir = path.join(base, "entrega"); execFileSync("git", ["clone", "-q", bare, dir]); g(dir, "checkout", "-q", commit);
  g(dir, "fetch", "-q", "--no-tags", "origin", `+refs/heads/${ramo}:refs/remotes/origin/${ramo}`);
  return { dir, commit, saida: path.join(base, "saida") };
}
const rodar = (r, ordem = ORDEM, commit = r.commit) => { const x = spawnSync(process.execPath, [SCRIPT, ordem, commit, r.dir, r.saida], { encoding: "utf8", env: { PATH: process.env.PATH } });
  let res = null; try { res = JSON.parse(fs.readFileSync(path.join(r.saida, "resultado-runner.json"), "utf8")); } catch {}
  return { code: x.status, out: x.stdout + x.stderr, res }; };
const OK = { "testes/a.test.mjs": `import { test } from "node:test"; import assert from "node:assert"; test("a", () => assert.equal(1, 1)); test("b", () => {});` };

test("RI-1 entrega boa: aprovado, totais pelo JUnit, sha256 da saída e do JUnit, árvore do commit", () => {
  const r = repo(OK), x = rodar(r);
  assert.equal(x.code, 0, x.out); assert.equal(x.res.aprovado, true); assert.equal(x.res.totais.testes, 2); assert.equal(x.res.totais.falhas, 0);
  assert.match(x.res.junit_sha256, /^[0-9a-f]{64}$/); assert.match(x.res.saida_sha256, /^[0-9a-f]{64}$/); assert.match(x.res.arvore, /^[0-9a-f]{40}$/);
  assert.equal(x.res.versao, "RUNNER-IAP/1"); assert.equal(x.res.ramo, RAMO);
});
test("RI-2 NEGATIVO: teste falhando reprova (e o \"test\": \"exit 0\" do package.json não engana)", () => {
  const x = rodar(repo({ "testes/a.test.mjs": `import { test } from "node:test"; test("x", () => { throw new Error("falha"); });` }));
  assert.equal(x.code, 1); assert.equal(x.res.aprovado, false); assert.ok(x.res.motivos.some((m) => /falha/.test(m)), x.res.motivos.join("|"));
});
test("RI-3 NEGATIVO: suíte vazia é reprovação", () => {
  const x = rodar(repo({ "docs/x.md": "sem testes" })); assert.equal(x.code, 1); assert.ok(x.res.motivos.some((m) => /suíte vazia/.test(m)));
});
test("RI-4 NEGATIVO R2: commit que não está no ramo da ordem (outro ramo) é recusado", () => {
  const x = rodar(repo(OK, { ramo: "entrega/ord-20261218-outra001" })); assert.equal(x.code, 1); assert.match(x.res.motivo, /^R2/);
});
test("RI-5 NEGATIVO R1: commit diferente do checkout, ordem e commit fora do formato", () => {
  const r = repo(OK);
  assert.match(rodar(r, ORDEM, "a".repeat(40)).res.motivo, /^R1: o checkout/);
  assert.match(rodar(r, "ORD-x", r.commit).res.motivo, /^R1: ordem/);
  assert.match(rodar(r, ORDEM, "abc").res.motivo, /^R1: commit/);
});
test("RI-6 NEGATIVO R4: sem package-lock.json (dependências não travadas)", () => {
  const x = rodar(repo(OK, { semLock: true })); assert.equal(x.code, 1); assert.match(x.res.motivo, /package-lock/);
});
test("RI-7 workflow: só workflow_dispatch no main, só leitura, sem segredo/OIDC, entradas por variável, pipefail, prazo ≤ 15 min, artefato", () => {
  assert.match(YML, /^on:\n  workflow_dispatch:/m); assert.doesNotMatch(YML, /^\s+(push|pull_request|pull_request_target|workflow_run|schedule):/m);
  assert.match(YML, /^permissions:\n  contents: read\n  actions: read[^\n]*\n(?!  )/m); assert.doesNotMatch(YML, /secrets\.|id-token|GITHUB_TOKEN|: write/);
  assert.equal((YML.match(/github\.token/g) || []).length, 1, "o token do job só no passo do teto");
  assert.match(YML, /if: github\.ref == 'refs\/heads\/main'/); assert.equal((YML.match(/persist-credentials: false/g) || []).length, 2);
  assert.match(YML, /set -o pipefail/); const t = Number(YML.match(/timeout-minutes: (\d+)/)[1]); assert.ok(t <= 15);
  const L = YML.split("\n"); let blocos = 0;
  for (let i = 0; i < L.length; i++) { const m = L[i].match(/^(\s*)run: (.*)$/); if (!m) continue; blocos++;
    const corpo = [m[2]]; for (let j = i + 1; j < L.length && (L[j].trim() === "" || L[j].match(/^\s*/)[0].length > m[1].length); j++) corpo.push(L[j]);
    assert.doesNotMatch(corpo.join("\n"), /\$\{\{\s*inputs\./, "entrada interpolada direto no shell"); }
  assert.ok(blocos >= 3);
  assert.match(YML, /node codigo\/runner\/entrega\.mjs/); assert.match(YML, /upload-artifact/); assert.match(YML, /node-version: "22\.\d+\.\d+"/);
});

// ---- RN-C: teto de 20 disparos por mês ----
const mes = new Date().toISOString().slice(0, 7);
const runsArq = (n, extra = []) => { const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "teto-")), "runs.json");
  fs.writeFileSync(f, JSON.stringify({ workflow_runs: [...Array.from({ length: n }, (_, i) => ({ id: 1000 + i, event: "workflow_dispatch", created_at: `${mes}-02T10:00:00Z` })), ...extra] })); return f; };
const teto = (f, atual = "1", t = "10") => spawnSync(process.execPath, [path.join(AQUI, "teto.mjs"), f, atual, t], { encoding: "utf8" });
test("RI-8 teto mensal (10, aprovado pelo Renato): 9 usados passa; 10 para; execução atual, outros meses e outros eventos não contam; lista ilegível para (falha fechada)", () => {
  assert.equal(teto(runsArq(9)).status, 0); assert.equal(teto(runsArq(10)).status, 1);
  assert.equal(teto(runsArq(10), "1009").status, 0, "a própria execução não conta");
  assert.equal(teto(runsArq(9, [{ id: 9, event: "workflow_dispatch", created_at: "2001-01-02T00:00:00Z" }, { id: 8, event: "push", created_at: `${mes}-03T00:00:00Z` }])).status, 0);
  const ruim = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "teto-")), "r.json"); fs.writeFileSync(ruim, "{");
  assert.equal(teto(ruim).status, 1); fs.writeFileSync(ruim, "{}"); assert.equal(teto(ruim).status, 1);
  assert.match(YML, /node codigo\/runner\/teto\.mjs "\$RUNNER_TEMP\/runs\.json" "\$GITHUB_RUN_ID" 10\n/);
  assert.match(YML, /^concurrency:\n  group: entrega-testes +#[^\n]*\n  cancel-in-progress: false$/m, "concorrência GLOBAL: um disparo por vez, sem cancelar o que já roda");
  assert.ok(YML.indexOf("teto.mjs") < YML.indexOf("Entrega (o commit pedido"), "o teto vem antes de qualquer trabalho pago");
});
// ---- RN-1/RN-2: conferência do D3 sobre a execução ----
function artefato(o = {}) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "art-")); const C = "c".repeat(40), MAIN = "d".repeat(40);
  const res = { versao: "RUNNER-IAP/1", ordem: ORDEM, commit: C, aprovado: true, execucao: "https://github.com/rf-sistemas/ia-propria-solutions/actions/runs/77", ...o.res };
  fs.writeFileSync(path.join(d, "resultado-runner.json"), JSON.stringify(res)); fs.writeFileSync(path.join(d, "saida-runner.txt"), "saida"); fs.writeFileSync(path.join(d, "junit.xml"), "<x/>");
  const h = (n) => crypto.createHash("sha256").update(fs.readFileSync(path.join(d, n))).digest("hex");
  const run = { id: 77, path: ".github/workflows/entrega-testes.yml", event: "workflow_dispatch", head_branch: "main", head_sha: MAIN, status: "completed", conclusion: "success", ...o.run };
  const esp = { runner_main_sha: MAIN, ordem: ORDEM, commit: C, sha256: { "resultado-runner.json": h("resultado-runner.json"), "saida-runner.txt": h("saida-runner.txt"), "junit.xml": h("junit.xml") }, ...o.esp };
  return { run, d, esp };
}
test("RI-9 RN-1/RN-2: execução do workflow do main, manual, com sucesso e artefato com os hashes citados → aceita", () => {
  const a = artefato(); assert.deepEqual(conferir(a.run, a.d, a.esp), { ok: true, erros: [] });
});
test("RI-10 NEGATIVO RN-1/RN-2: ramo, evento, caminho, SHA do main, conclusão, hash, commit ou execução diferentes → recusa", () => {
  const casos = [[{ run: { event: "push" } }, /event/], [{ run: { head_branch: "entrega/ord-x" } }, /head_branch/], [{ run: { path: ".github/workflows/outro.yml" } }, /path/],
    [{ run: { head_sha: "e".repeat(40) } }, /head_sha/], [{ run: { conclusion: "failure" } }, /conclusão/], [{ res: { commit: "f".repeat(40) } }, /RN-2: commit/],
    [{ res: { execucao: "https://github.com/x/actions/runs/1" } }, /outra execução/], [{ res: { aprovado: false } }, /não aprovado/]];
  for (const [o, re] of casos) { const a = artefato(o); const v = conferir(a.run, a.d, a.esp); assert.equal(v.ok, false, JSON.stringify(o)); assert.ok(v.erros.some((x) => re.test(x)), v.erros.join("|")); }
  const a = artefato(); fs.writeFileSync(path.join(a.d, "junit.xml"), "<trocado/>"); assert.ok(conferir(a.run, a.d, a.esp).erros.some((x) => /junit\.xml não confere/.test(x)));
  const b = artefato(); delete b.esp.sha256["junit.xml"]; assert.ok(conferir(b.run, b.d, b.esp).erros.some((x) => /3 arquivos/.test(x)));
});

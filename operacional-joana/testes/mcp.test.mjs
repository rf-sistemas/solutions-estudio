// Partes do mcp-estudio v27 que não dependem da rede: balde por hora, ferramenta estado_operacional e o delta v26 → v27.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const R = new URL("../..", import.meta.url).pathname;
const L = await import(R + "operacional-joana/mcp/limite.ts"), O = await import(R + "operacional-joana/mcp/operacional.ts");
const chamada = (name, id = 1) => ({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: {} } });

test("MC-01 balde: só a leitura consolidada (sozinha ou em lote só dela) vai ao balde próprio; qualquer outra coisa fica no geral de 60/h", () => {
  const b = (x) => L.balde(L.nomesChamados(typeof x === "string" ? x : JSON.stringify(x))).nome;
  assert.equal(b(chamada("estado_operacional")), "consolidada"); assert.equal(b([chamada("estado_operacional"), chamada("estado_operacional", 2)]), "consolidada");
  for (const x of [chamada("ordem_emitir"), [chamada("estado_operacional"), chamada("ordem_emitir", 2)], { jsonrpc: "2.0", id: 1, method: "initialize" }, { jsonrpc: "2.0", id: 1, method: "tools/list" },
    [], "não é json", Array.from({ length: 21 }, (_, i) => chamada("estado_operacional", i)), { method: "tools/call", params: { name: 7 } }]) assert.equal(b(x), "geral", JSON.stringify(x).slice(0, 80));
  assert.equal(L.LIMITE_GERAL_HORA, 60); assert.equal(L.LIMITE_CONSOLIDADA_HORA, 120);
});
test("MC-02 contagem: o geral conta tudo MENOS a leitura consolidada; o próprio conta só ela; limite exato (60 e 120)", async () => {
  const fake = (n) => { const f = []; const q = { select: () => q, eq: (k, v) => (f.push(["eq", k, v]), q), neq: (k, v) => (f.push(["neq", k, v]), q), gte: (k, v) => (f.push(["gte", k]), q),
    then: (ok) => ok({ count: n }) }; return { f, admin: { from: (t) => (assert.equal(t, "mcp_log"), q) } }; };
  const G = L.balde(["ordem_emitir"]), C = L.balde(["estado_operacional"]);
  for (const [b, lim, op] of [[G, 60, "neq"], [C, 120, "eq"]]) {
    let x = fake(lim - 1); assert.equal(await L.excedeu(x.admin, "u", b), false); assert.ok(x.f.some((y) => y[0] === op && y[1] === "ferramenta" && y[2] === "estado_operacional"));
    assert.ok(x.f.some((y) => y[0] === "eq" && y[1] === "user_id")); x = fake(lim); assert.equal(await L.excedeu(x.admin, "u", b), true); }
});
test("MC-03 ferramenta: nome, só leitura, até 5 tarefas no formato TSK, desde opcional; chama só public.joana_operacional com p", async () => {
  const ch = new Proxy(function () {}, { get: (_, k) => (k === "then" ? undefined : () => ch), apply: () => ch }), z = ch, regs = [], rpcs = [];
  O.registrarOperacional((n, d, s, f) => regs.push({ n, d, s, f }), z, async (fn, a) => (rpcs.push([fn, a]), { ok: 1 }));
  assert.equal(regs.length, 1); assert.equal(regs[0].n, "estado_operacional"); assert.deepEqual(Object.keys(regs[0].s).sort(), ["desde", "tarefas"]);
  await regs[0].f({}); await regs[0].f({ tarefas: ["TSK-20261223-PYGHAP"], desde: "2026-12-24T22:00:00Z" });
  assert.deepEqual(rpcs, [["joana_operacional", { p: { tarefas: [] } }], ["joana_operacional", { p: { tarefas: ["TSK-20261223-PYGHAP"], desde: "2026-12-24T22:00:00Z" } }]]);
  assert.match(O.DESCRICAO_OPERACIONAL, /pode_emitir_agora/);
});
test("MC-04 delta v26 → v27: só cabeçalho, VERSAO, imports fixados em 824ca80, 2 imports novos, 1 registro e o bloco do limite; o resto é a v26 no ar", () => {
  const v26 = execFileSync("git", ["-C", R, "show", "824ca80ae7a6edfecc4d3edd79648b77dbb149cc:protocolo/joana-integral/v18/mcp-estudio-v26/index.ts"], { encoding: "utf8" }).split("\n");
  const v27 = fs.readFileSync(R + "protocolo/joana-integral/v18/mcp-estudio-v27/index.ts", "utf8").split("\n"), A = new Set(v26), B = new Set(v27);
  const saiu = v26.filter((x) => !B.has(x)), entrou = v27.filter((x) => !A.has(x));
  const S = [/^import .* from "(\.\.\/\.\.\/v17|\.\/busca-memoria)/, /^const VERSAO = /, /^  if \(req\.method === "POST"\) \{$/, /^    const desde = new Date/, /^    const n = await admin\.from\("mcp_log"\)/, /^    if \(\(n\.count \|\| 0\) >= LIMITE_HORA\)/];
  const E = [/^\/\/ (mcp-estudio v27|da Central, public\.joana_operacional|Os módulos da v26 são importados FIXADOS)/, /^import .* from "https:\/\/raw\.githubusercontent\.com\/rf-sistemas\/solutions-estudio\/824ca80ae7a6edfecc4d3edd79648b77dbb149cc\/protocolo\/joana-integral\/v1[78]\//,
    /^import \{ (registrarOperacional|nomesChamados, balde, excedeu) \} from "\.\.\/\.\.\/\.\.\/\.\.\/operacional-joana\/mcp\//, /^const VERSAO = "mcp-estudio v27/, /^  if \(req\.method === "POST"\) \{   \/\/ v27/, /^    const b = balde\(/, /^    if \(await excedeu\(/, /^  registrarOperacional\(/];
  for (const x of saiu) assert.ok(S.some((r) => r.test(x)), "saiu da v26: " + x.slice(0, 160)); for (const x of entrou) assert.ok(E.some((r) => r.test(x)), "entrou na v27: " + x.slice(0, 160));
  assert.equal(saiu.length, 9); assert.equal(entrou.length, 14); assert.equal(v27.length - v26.length, 5);
  console.log("MC-04 " + JSON.stringify({ linhas_v26: v26.length, saiu: saiu.length, entrou: entrou.length }));
});
test("MC-05 tipos: deno check dos dois módulos novos", () => {
  try { execFileSync("deno", ["check", R + "operacional-joana/mcp/limite.ts", R + "operacional-joana/mcp/operacional.ts"], { encoding: "utf8", stdio: "pipe" }); }
  catch (e) { assert.fail(String(e.stderr || e).slice(0, 800)); }
});

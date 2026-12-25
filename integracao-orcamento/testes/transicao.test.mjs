// Integração do orçamento na v28: o que o D8 e o Q7VSLTZL não demonstraram. Edges inteiras em Deno contra um Supabase falso local; dados fictícios.
// A candidata é carregada do GitHub pelo SHA fixado, como a entrada de implantação faria. Precisa de deno, git e rede.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import { spawn, execFileSync } from "node:child_process";
const R = new URL("../..", import.meta.url).pathname, CAND = "eb1124ec6f83208d7ec8f4c055fc6b4c30b85815", ANTES = "167d0592be0c0395a06580aea70915d2257a5302", V26 = "824ca80ae7a6edfecc4d3edd79648b77dbb149cc";
const RAW = "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/", I = (c, v = 28) => `${RAW}${c}/protocolo/joana-integral/v18/mcp-estudio-v${v}/index.ts`;
const REF = '{"geral":60,"consolidada":120,"conexao_por_minuto":300,"escritas":90,"reserva_ordens":30,"reenvio_min":10}', VELHA = '{"geral":60,"consolidada":120,"conexao":120,"escritas":90,"reserva_ordens":30,"reenvio_min":10}';
const UID = "00000000-0000-4000-a000-000000000001"; let log = [], quebrado = false;
const sb = http.createServer((q, s) => { let c = ""; q.on("data", (d) => (c += d)); q.on("end", () => {
  const u = new URL(q.url, "http://x"), v = (k) => u.searchParams.get(k) || "", j = (o, st = 200, h = {}) => { s.writeHead(st, { "content-type": "application/json", ...h }); s.end(q.method === "HEAD" ? "" : JSON.stringify(o)); };
  if (u.pathname === "/auth/v1/user") return j({ id: UID, aud: "authenticated", email: "x@x" });
  if (u.pathname.endsWith("/mcp_acessos")) return j({ ativo: true, papel: "joana" });
  if (u.pathname.endsWith("/mcp_log")) {
    if (quebrado) return j({ message: "fora do ar" }, 500);
    if (q.method === "POST") { [JSON.parse(c)].flat().forEach((l) => log.push({ quando: new Date().toISOString(), ...l })); s.writeHead(201); return s.end(); }
    const f = v("ferramenta"), L = (f.match(/\((.*)\)/)?.[1] ?? "").split(",").map((x) => x.replaceAll('"', "")), de = Date.parse(v("quando").replace("gte.", "")), o = Number(v("offset") || 0);
    const D = log.filter((l) => Date.parse(l.quando) >= de && (!f || (f.startsWith("not.in") ? !L.includes(l.ferramenta) : f.startsWith("in.") && L.includes(l.ferramenta))));
    return j(D.slice(o, o + Number(v("limit") || 1e3)), 200, { "content-range": `0-0/${D.length}` }); }
  j({}); }); });
await new Promise((k) => sb.listen(0, "127.0.0.1", k)); const filhos = []; after(() => { filhos.forEach((p) => p.kill()); sb.close(); });
const subir = async (indice, orc = "") => {
  const vaga = http.createServer(); await new Promise((k) => vaga.listen(0, "127.0.0.1", k)); const porta = vaga.address().port; await new Promise((k) => vaga.close(k));
  const p = spawn("deno", ["run", "-A", "--no-lock", "--node-modules-dir=none", indice], { stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, MCP_ORCAMENTO: orc, DENO_SERVE_ADDRESS: `tcp:127.0.0.1:${porta}`, NO_PROXY: "127.0.0.1", no_proxy: "127.0.0.1", SUPABASE_URL: `http://127.0.0.1:${sb.address().port}`, SUPABASE_ANON_KEY: "a", SUPABASE_SERVICE_ROLE_KEY: "s" } });
  let e = ""; p.stderr.on("data", (d) => (e += d)); filhos.push(p);
  for (let i = 0; i < 400 && p.exitCode === null; i++) { try { const r = await fetch(`http://127.0.0.1:${porta}/?saude=1`); if (r.ok) return { porta, saude: await r.json() }; } catch { /* subindo */ } await new Promise((k) => setTimeout(k, 100)); }
  assert.fail(`não subiu ${indice}: ${e.slice(-500)}`); };
const pedir = async (E, method, params = {}) => { const r = await fetch(`http://127.0.0.1:${E.porta}/`, { method: "POST", headers: { authorization: `Bearer a.${Buffer.from("{}").toString("base64")}.c`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }); return { s: r.status, c: await r.json() }; };
const usar = async (E, name, args = {}) => (await pedir(E, "tools/call", { name, arguments: args })).s, INI = { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "1" } };
const uso = (f, n, min = 30) => Array.from({ length: n }, () => ({ ferramenta: f, ok: true, args: {}, quando: new Date(Date.now() - min * 60e3).toISOString() })), ORD = ["ordem_cancelar", { codigo: "ORD-20261225-AAAAAAAA" }];
// ligada = candidata + configuração nova · desligada = candidata sem configuração · velhaCfg = candidata + configuração antiga · antes = v28 sem o D8 + configuração nova · v26 = a que está no ar
const [ligada, desligada, velhaCfg, antes, v26] = await Promise.all([subir(I(CAND), REF), subir(I(CAND)), subir(I(CAND), VELHA), subir(I(ANTES), REF), subir(I(V26, 26))]);

test("TR-01 a candidata sobe pelo SHA fixado no GitHub, e os arquivos servidos são os do commit", async () => {
  assert.match(ligada.saude.servidor, /^mcp-estudio v28/); const git = (f) => execFileSync("git", ["-C", R, "show", `${CAND}:${f}`]), sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
  for (const f of ["protocolo/joana-integral/v18/mcp-estudio-v28/index.ts", "operacional-joana/mcp/limite.ts", "operacional-joana/mcp/operacional.ts"]) assert.equal(sha(Buffer.from(await (await fetch(RAW + CAND + "/" + f)).arrayBuffer())), sha(git(f)), f);
  assert.match(fs.readFileSync(R + "integracao-orcamento/implantacao/mcp-estudio-entrada.ts", "utf8"), new RegExp(`^import "${I(CAND)}";$`, "m"));
});
test("TR-02 classificação das 53 ferramentas anunciadas: toda escrita está em exatamente uma lista, e nenhuma leitura está em lista de escrita", async () => {
  const M = await import(R + "operacional-joana/mcp/limite.ts"), L = (await pedir(ligada, "tools/list")).c.result.tools, E = [...M.ORDENS, ...M.OUTRAS_ESCRITAS]; assert.equal(L.length, 53); assert.equal(new Set(E).size, E.length);
  assert.deepEqual(L.filter((t) => t.annotations?.readOnlyHint !== true).map((t) => t.name).sort(), [...E].sort());
});
test("TR-03 ordem de aplicar não importa: configuração nova na Edge anterior, ou antiga na candidata, vale o limite de sempre (60), nunca sem limite", async () => {
  for (const [n, E] of [["nova na anterior", antes], ["antiga na candidata", velhaCfg], ["sem configuração", desligada]]) {
    log = uso("pts_tarefa", 59); assert.equal(await usar(E, ...ORD), 200, n); log = uso("pts_tarefa", 60); assert.equal(await usar(E, ...ORD), 429, n); assert.equal((await pedir(E, "initialize", INI)).s, 429, n); assert.equal(log.length, 60, n + ": nada gravado"); }
  log = uso("pts_tarefa", 60); assert.equal((await pedir(ligada, "initialize", INI)).s, 200); assert.equal(await usar(ligada, ...ORD), 200);
});
test("TR-04 volta: apagar a configuração não herda as conexões gravadas; voltar para a v26 herda, por até 1 hora", async () => {
  log = uso("_conexao", 300, 5); assert.equal(await usar(desligada, ...ORD), 200); log = uso("_conexao", 300, 5); assert.equal(await usar(antes, ...ORD), 200, "v28 sem o D8");
  log = uso("_conexao", 300, 5); assert.equal(await usar(v26, ...ORD), 429); log = uso("_conexao", 300, 61); assert.equal(await usar(v26, ...ORD), 200);
});
test("TR-05 registro de uso fora do ar: os limites não seguram, com ou sem o D8, igual à v26 (comportamento herdado)", async () => {
  quebrado = true; try { const s = []; for (const E of [ligada, desligada, antes, v26]) s.push(await usar(E, "pts_tarefa")); assert.deepEqual(s, [200, 200, 200, 200]); } finally { quebrado = false; }
});

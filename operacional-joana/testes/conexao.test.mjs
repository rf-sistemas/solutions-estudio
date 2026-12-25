// Conexão fora do orçamento (D8): a Edge v28 inteira em Deno contra um Supabase falso local, com a sequência de pedidos que o ChatGPT faz no HML. Precisa de deno e de rede. Dados fictícios.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
const R = new URL("../..", import.meta.url).pathname, REF = { geral: 60, consolidada: 120, conexao_por_minuto: 300, escritas: 90, reserva_ordens: 30, reenvio_min: 10 };
const JOANA = "00000000-0000-4000-a000-000000000001", OUTRO = "00000000-0000-4000-a000-000000000002", INATIVO = "00000000-0000-4000-a000-0000000000ff"; let log = [];
const b64 = (x) => Buffer.from(x).toString("base64"), nomes = (f) => log.filter((l) => l.ferramenta === f).length;
const sb = http.createServer((q, s) => { let c = ""; q.on("data", (d) => (c += d)); q.on("end", () => {
  const u = new URL(q.url, "http://x"), j = (o, st = 200, h = {}) => { s.writeHead(st, { "content-type": "application/json", ...h }); s.end(q.method === "HEAD" ? "" : JSON.stringify(o)); }, v = (k) => u.searchParams.get(k) || "";
  if (u.pathname === "/auth/v1/user") { const id = Buffer.from((q.headers.authorization || "").split(".")[1] || "", "base64").toString(); return [JOANA, OUTRO, INATIVO].includes(id) ? j({ id, aud: "authenticated", email: "x@x" }) : j({ msg: "vencido" }, 401); }
  if (u.pathname.endsWith("/mcp_acessos")) return j({ ativo: v("user_id") !== "eq." + INATIVO, papel: "joana" });
  if (u.pathname.endsWith("/mcp_log")) {
    if (q.method === "POST") { [JSON.parse(c)].flat().forEach((l) => log.push({ quando: new Date().toISOString(), ...l })); s.writeHead(201); return s.end(); }
    const f = v("ferramenta"), L = (f.match(/\((.*)\)/)?.[1] ?? "").split(",").map((x) => x.replaceAll('"', "")), de = Date.parse(v("quando").replace("gte.", "")), o = Number(v("offset") || 0);
    const D = log.filter((l) => "eq." + l.user_id === v("user_id") && Date.parse(l.quando) >= de && (f.startsWith("not.in") ? !L.includes(l.ferramenta) : !f.startsWith("in.") || L.includes(l.ferramenta))).sort((a, z) => (a.quando < z.quando ? -1 : 1));
    return j(D.slice(o, o + Number(v("limit") || 1e3)), 200, { "content-range": `0-0/${D.length}` }); }
  j({}); }); });
await new Promise((k) => sb.listen(0, "127.0.0.1", k)); const P = 30000 + Math.floor(Math.random() * 20000), filhos = []; after(() => { filhos.forEach((p) => p.kill()); sb.close(); });
const subir = async (porta, orc) => { const p = spawn("deno", ["run", "-A", "--no-lock", "--node-modules-dir=none", R + "protocolo/joana-integral/v18/mcp-estudio-v28/index.ts"], { stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, MCP_ORCAMENTO: orc ? JSON.stringify(orc) : "", DENO_SERVE_ADDRESS: `tcp:127.0.0.1:${porta}`, NO_PROXY: "127.0.0.1", no_proxy: "127.0.0.1", SUPABASE_URL: `http://127.0.0.1:${sb.address().port}`, SUPABASE_ANON_KEY: "a", SUPABASE_SERVICE_ROLE_KEY: "s" } });
  let e = ""; p.stderr.on("data", (d) => (e += d)); filhos.push(p); for (let i = 0; i < 300 && p.exitCode === null; i++) { try { const r = await fetch(`http://127.0.0.1:${porta}/?saude=1`); if (r.ok) return await r.json(); } catch { /* subindo */ } await new Promise((k) => setTimeout(k, 100)); } assert.fail("a Edge não subiu: " + e.slice(-600)); };
const [S] = await Promise.all([subir(P, REF), subir(P + 1, null)]);
const pedir = async (corpo, { login = JOANA, porta = P, h = {} } = {}) => { const r = await fetch(`http://127.0.0.1:${porta}/`, { method: "POST", headers: { ...(login ? { authorization: `Bearer a.${b64(login)}.c` } : {}), "content-type": "application/json", accept: "application/json, text/event-stream", ...h }, body: typeof corpo === "string" ? corpo : JSON.stringify(corpo) }), t = await r.text(); let c = null; try { c = JSON.parse(t); } catch { /* sem corpo */ } return { s: r.status, h: r.headers, c }; };
const M = (method, params, id = 1) => ({ jsonrpc: "2.0", ...(id ? { id } : {}), method, ...(params ? { params } : {}) }), T = (name, args = {}, id = 2) => M("tools/call", { name, arguments: args }, id), INI = M("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "1" } });
/** sondagem (400), initialize (200), notificação (202) e a ferramenta; para no primeiro 429, como o ChatGPT */
const chatgpt = async (nome, args, x) => { const s = []; for (const [c, h] of [[M("server/discover", {}), { "mcp-protocol-version": "2099-01-01" }], [INI], [M("notifications/initialized", null, 0)], [T(nome, args)]]) { const r = await pedir(c, { ...x, h }); s.push(r.s); if (r.s === 429) return { s, r }; } return { s }; };
const uso = (f, n, min = 30, user_id = JOANA) => Array.from({ length: n }, () => ({ user_id, ferramenta: f, ok: true, args: {}, quando: new Date(Date.now() - min * 60e3).toISOString() }));
const ORD = ["ordem_cancelar", { codigo: "ORD-20261225-AAAAAAAA" }], OK = [400, 200, 202, 200], NAO = [400, 200, 202, 429];

test("CX-01 conexão não gasta nem espera orçamento: depois de 600 conexões na hora, com leituras, consolidadas e escritas comuns cheias, a ordem do ChatGPT entra", async () => {
  assert.match(S.servidor, /^mcp-estudio v28/); log = [...uso("_conexao", 600), ...uso("pts_tarefa", 60), ...uso("estado_operacional", 120), ...uso("pts_comentar", 60)];
  assert.deepEqual((await chatgpt(...ORD)).s, OK); assert.equal(nomes("ordem_cancelar"), 1); for (const f of ["pts_tarefa", "estado_operacional", "pts_comentar"]) { const r = await chatgpt(f); assert.deepEqual(r.s, NAO, f + " só é recusada na própria chamada"); assert.match(r.r.c.error_description, /por hora.*Nada foi executado.*a partir de/); }
  log = []; for (let i = 0; i < 99; i++) await chatgpt("estado_operacional"); assert.deepEqual((await chatgpt(...ORD)).s, OK, "a 100ª ferramenta em menos de um minuto"); assert.equal(nomes("_conexao"), 300);
});
test("CX-02 referência 60 / 120 / 90 com 30 para ordens: cada limite para no número certo, e a ordem usa a reserva até as 90 escritas", async () => {
  const st = async (l, f, a) => { log = l; return (await pedir(T(f, a))).s; };
  for (const [f, enche, n] of [["pts_tarefa", "pts_tarefa", 60], ["estado_operacional", "estado_operacional", 120], ["pts_comentar", "pts_comentar", 60]]) { assert.equal(await st(uso(enche, n - 1), f), 200, f); assert.equal(await st(uso(enche, n), f), 429, f); }
  const E = (o) => [...uso("pts_comentar", 60), ...uso("ordem_emitir", o)]; assert.equal(await st(E(29), ...ORD), 200); assert.equal(await st(E(30), ...ORD), 429); assert.equal(await st(uso("ordem_emitir", 89), ...ORD), 200); assert.equal(await st(uso("ordem_emitir", 90), ...ORD), 429);
});
test("CX-03 ferramentas novas da v28: receber e tratar pesam nas escritas comuns; situação e tempos, nas leituras; nenhuma gasta a reserva das ordens", async () => {
  const L = (await pedir(M("tools/list", {}))).c.result.tools; assert.equal(L.length, 53); const so = (n) => L.find((t) => t.name === n).annotations.readOnlyHint;
  for (const [f, a, escrita] of [["estudio_recebimento", {}, 1], ["estudio_tratar", { evento: 1, motivo: "ciente" }, 1], ["estudio_recebimento_situacao", {}, 0], ["estudio_tempos", {}, 0]]) { assert.equal(so(f), !escrita, f);
    const [meu, outro] = escrita ? ["pts_comentar", "pts_tarefa"] : ["pts_tarefa", "pts_comentar"]; log = uso(meu, 60); assert.equal((await pedir(T(f, a))).s, 429, f); log = uso(outro, 60); assert.equal((await pedir(T(f, a))).s, 200, f); assert.equal(nomes(f), 1); log = uso(f, 60); assert.equal((await pedir(T(meu))).s, 429, f); assert.equal((await pedir(T(...ORD))).s, 200, f); }
});
test("CX-04 autenticação vem antes: sem token e vencido 401, login desativado 403, em conexão e em ferramenta, com tudo cheio ou vazio, sem gravar nada", async () => {
  for (const l of [[], [JOANA, INATIVO].flatMap((u) => [...uso("_conexao", 300, 0.2, u), ...uso("pts_tarefa", 60, 30, u)])]) for (const [login, s] of [[null, 401], ["vencido", 401], [INATIVO, 403]]) for (const c of [INI, M("tools/list", {}), T(...ORD), "não é json"]) { log = [...l]; assert.equal((await pedir(c, { login })).s, s); assert.equal(log.length, l.length, "nada gravado"); }
});
test("CX-05 enxurrada: 500 conexões ao mesmo tempo param na trava; a espera é de até 1 minuto; a ordem já conectada passa; outro login não sente; passado o minuto, conecta", async () => {
  log = []; for (let i = 0; i < 300; i++) assert.notEqual((await pedir(i % 2 ? INI : "não é json")).s, 429); const r = await pedir(INI); assert.equal(r.s, 429); assert.match(r.c.error_description, /300 conexões por minuto/); assert.ok(Number(r.h.get("retry-after")) <= 60); assert.equal(nomes("_conexao"), 300, "recusada não grava");
  assert.equal((await pedir("não é json")).s, 429); assert.equal((await pedir(T(...ORD))).s, 200); assert.deepEqual((await chatgpt(...ORD.concat({ login: OUTRO }))).s, OK);
  log.forEach((l) => (l.quando = new Date(Date.parse(l.quando) - 61e3).toISOString())); assert.deepEqual((await chatgpt(...ORD)).s, OK);
  log = []; const Q = await Promise.all(Array.from({ length: 500 }, () => pedir(INI))), passou = Q.filter((x) => x.s !== 429).length; assert.ok(passou <= 300 && passou >= 150, String(passou)); assert.equal(nomes("_conexao"), passou); console.log("CX-05 " + JSON.stringify({ simultaneas: 500, passaram: passou }));
});
test("CX-06 lote não esconde conexão: 301 pings são recusados inteiros; misturados a uma ordem contam na trava e a ordem não executa", async () => {
  const L = (n) => Array.from({ length: n }, (_, i) => M("ping", null, i + 10)); log = []; let r = await pedir(L(301)); assert.equal(r.s, 429); assert.match(r.c.error_description, /divida-o/); assert.equal(log.length, 0); r = await pedir([...L(301), T(...ORD)]); assert.equal(r.s, 429); assert.equal(log.length, 0); assert.equal((await pedir(L(20))).s, 200); assert.equal(nomes("_conexao"), 20);
});
test("CX-07 sem MCP_ORCAMENTO nada muda: 60 para tudo, conexão recusada com o geral cheio e nenhuma linha de conexão gravada", async () => {
  const x = { porta: P + 1 }; log = uso("pts_tarefa", 60); assert.deepEqual((await chatgpt(...ORD, x)).s, [429]); log = uso("pts_tarefa", 59); assert.deepEqual((await chatgpt(...ORD, x)).s, OK); assert.equal(nomes("_conexao"), 0);
});

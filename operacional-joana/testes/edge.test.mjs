// A Edge v27 inteira (index.ts, com os módulos fixados baixados do GitHub e do npm) rodando em Deno contra um Supabase falso local. Precisa de deno e de rede.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
const R = new URL("../..", import.meta.url).pathname, SUJO = "senha: Abacaxi99 fulano@empresa-x.com.br", CUR = "JO2~12~34~~~~~0~~~~0"; let log = [], rpcs = [];
const sb = http.createServer((q, s) => { let c = ""; q.on("data", (d) => (c += d)); q.on("end", () => { const u = new URL(q.url, "http://x"), j = (o, h = {}) => { s.writeHead(200, { "content-type": "application/json", ...h }); s.end(q.method === "HEAD" ? "" : JSON.stringify(o)); };
  if (u.pathname === "/auth/v1/user") return j({ id: "00000000-0000-0000-0000-000000000001", aud: "authenticated", email: "x@x" }); if (u.pathname.endsWith("/mcp_acessos")) return j({ ativo: true, papel: "joana" });
  if (u.pathname.includes("/rpc/")) { rpcs.push([u.pathname.split("/").pop(), JSON.parse(c)]); return j({ v: "JOANA-OPERACIONAL/2", cursor: CUR, ha_mais: false, novidades: { fases: [{ id: 1, detalhe: "nota " + SUJO }] } }); }
  if (u.pathname.endsWith("/mcp_log")) { if (q.method === "POST") { log.push({ quando: new Date().toISOString(), ...JSON.parse(c) }); s.writeHead(201); return s.end(); }
    const f = u.searchParams.get("ferramenta") || "", L = (f.match(/\((.*)\)/)?.[1] ?? "").split(",").map((x) => x.replaceAll('"', "")), D = log.filter((l) => f.startsWith("not.in") ? !L.includes(l.ferramenta) : f.startsWith("in.") ? L.includes(l.ferramenta) : true);
    const o = Number(u.searchParams.get("offset") || 0); return j(D.slice(o, o + Number(u.searchParams.get("limit") || 1e3)), { "content-range": `0-0/${D.length}` }); } j([]); }); });
await new Promise((k) => sb.listen(0, "127.0.0.1", k)); const PORTA = 20000 + Math.floor(Math.random() * 20000), filhos = [];
const subir = async (porta, extra = {}) => { const p = spawn("deno", ["run", "-A", "--no-lock", "--node-modules-dir=none", R + "protocolo/joana-integral/v18/mcp-estudio-v27/index.ts"], { env: { ...process.env, DENO_SERVE_ADDRESS: `tcp:127.0.0.1:${porta}`, NO_PROXY: "127.0.0.1", no_proxy: "127.0.0.1", SUPABASE_URL: `http://127.0.0.1:${sb.address().port}`, SUPABASE_ANON_KEY: "a", SUPABASE_SERVICE_ROLE_KEY: "s", ...extra }, stdio: ["ignore", "ignore", "pipe"] });
  let e = ""; p.stderr.on("data", (d) => (e += d)); filhos.push(p); for (let i = 0; i < 300; i++) { try { const r = await fetch(`http://127.0.0.1:${porta}/?saude=1`); if (r.ok) return await r.json(); } catch { /* ainda subindo */ } if (p.exitCode !== null) break; await new Promise((k) => setTimeout(k, 150)); } assert.fail("a Edge não subiu: " + e.slice(-600)); };
after(() => { filhos.forEach((p) => p.kill()); sb.close(); });
const pedir = async (porta, m, params, id = 1) => { const r = await fetch(`http://127.0.0.1:${porta}/`, { method: "POST", headers: { authorization: "Bearer a.e30.c", "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id, method: m, params }) }); return { s: r.status, h: r.headers, c: await r.json() }; };
const cheio = (f, n) => { log = Array.from({ length: n }, () => ({ quando: new Date(Date.now() - 1800e3).toISOString(), ferramenta: f, ok: true, args: {} })); };
const INI = { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "1" } };

test("ED-01 Edge v27 real sem configuração: sobe, conecta, lista a ferramenta, limpa a saída e responde 429 com hora; a consolidada segue com o geral cheio", async () => {
  const s = await subir(PORTA); assert.match(s.servidor, /^mcp-estudio v27/); assert.equal((await pedir(PORTA, "initialize", INI)).s, 200); const L = (await pedir(PORTA, "tools/list", {})).c.result.tools; assert.ok(L.length >= 45 && L.some((t) => t.name === "estado_operacional"));
  let r = await pedir(PORTA, "tools/call", { name: "estado_operacional", arguments: { cursor: CUR } }), t = r.c.result.content[0].text; assert.ok(!/Abacaxi|empresa-x/.test(t), t); assert.match(t, /nota \[removido\]/); assert.equal(JSON.parse(t).cursor, CUR); assert.deepEqual(rpcs.at(-1), ["joana_operacional", { p: { tarefas: [], cursor: CUR } }]);
  assert.equal(log.at(-1).ferramenta, "estado_operacional"); cheio("demandas", 60); r = await pedir(PORTA, "tools/call", { name: "projetos", arguments: {} }); assert.equal(r.s, 429); assert.match(r.c.error_description, /a partir de \d\d:\d\d/); assert.ok(Number(r.h.get("retry-after")) > 1700); assert.equal(r.c.executado, false);
  assert.equal((await pedir(PORTA, "initialize", INI)).s, 429, "sem configuração, igual a hoje"); assert.equal((await pedir(PORTA, "tools/call", { name: "estado_operacional", arguments: {} })).s, 200); assert.equal((await pedir(PORTA, "tools/call", { name: "estado_operacional", arguments: { cursor: "x" } })).c.result?.isError ?? true, true);
  console.log("ED-01 " + JSON.stringify({ ferramentas: L.length }));
});
test("ED-02 Edge v27 real com a proposta ligada no laboratório: com o geral cheio ainda conecta e a ordem chega à ferramenta", async () => {
  await subir(PORTA + 1, { MCP_ORCAMENTO: '{"geral":60,"consolidada":120,"conexao_por_minuto":120,"escritas":60,"reserva_ordens":20,"reenvio_min":10}' }); cheio("demandas", 60);
  assert.equal((await pedir(PORTA + 1, "initialize", INI)).s, 200); assert.equal(log.at(-1).ferramenta, "_conexao"); assert.equal((await pedir(PORTA + 1, "tools/call", { name: "projetos", arguments: {} })).s, 429);
  assert.equal((await pedir(PORTA + 1, "tools/call", { name: "ordem_cancelar", arguments: { codigo: "ORD-20261225-AAAAAAAA" } })).s, 200); assert.equal(log.at(-1).ferramenta, "ordem_cancelar");
});

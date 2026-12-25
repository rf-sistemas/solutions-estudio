// D4 · LABORATÓRIO: a bancada da decisão segura (8712f73, testes/apoio/central.mjs) importa este arquivo no lugar da pts-hml. Ele repassa cada pedido, por HTTP,
// à Edge REAL em Deno (LAB_INDEX) e atende o que ela pede: banco (PostgreSQL descartável, como service_role), login e a rede fictícia da própria bancada.
import http from "node:http"; import { spawn } from "node:child_process"; import { consulta } from "../../decisao-segura-d4/testes/apoio/ganchos.mjs";
const ficticio = globalThis.fetch, nodeFetch = globalThis.fetchReal, E = (k) => globalThis.Deno.env.get(k);
const corpo = (q) => new Promise((ok) => { let c = ""; q.on("data", (d) => (c += d)); q.on("end", () => ok(c)); });
export const chamadas = [];
const srv = http.createServer(async (q, s) => {
  const c = await corpo(q), j = (st, o, h = {}) => { s.writeHead(st, { "content-type": "application/json", ...h }); s.end(typeof o === "string" ? o : JSON.stringify(o)); };
  if (q.url.startsWith("/auth/v1/user")) { const r = await ficticio("http://banco.ficticio/auth/v1/user", { headers: { Authorization: q.headers.authorization } }); return j(r.status, await r.text()); }
  if (q.url === "/saida") {
    const p = JSON.parse(c);
    try { const r = await ficticio(p.url, { method: p.method, headers: p.headers }), b = Buffer.from(await r.arrayBuffer()); s.writeHead(r.status, Object.fromEntries(r.headers)); return s.end(b); }
    catch (e) { return j(599, String(e), { "x-lab-queda": "1" }); }
  }
  const fn = /^\/rest\/v1\/rpc\/([a-z0-9_]+)$/.exec(q.url)?.[1]; if (!fn) return j(404, {});
  const a = JSON.parse(c || "{}"), v = (x) => typeof x === "string" ? "$ro$" + x + "$ro$" : "$ro$" + JSON.stringify(x) + "$ro$::jsonb"; chamadas.push({ fn, op: a.op });
  try {
    await globalThis.LAB.antesRpc?.(fn, a.op, a.p);
    j(200, await consulta(globalThis.LAB.banco, `select to_json(public.${fn}(${Object.entries(a).map(([k, x]) => k + " => " + v(x)).join(", ")}))`, "service_role") || "null");
  } catch (e) {
    if (e.code === "42883" && e.message.includes(`public.${fn}(`)) return j(404, { code: "PGRST202", message: `Could not find the function public.${fn}(op, p) in the schema cache` });   // como o PostgREST responde
    j(e.code === "42501" ? 403 : 400, { code: e.code ?? "XX000", message: e.message });
  }
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); srv.unref(); const L = "http://127.0.0.1:" + srv.address().port;

/** sobe uma versão montada da pts-hml e devolve quem a chama */
export async function subir(index) {
  const porta = 20000 + Math.floor(Math.random() * 40000); let e = "";
  const p = spawn(process.env.DENO, ["run", "-A", "--no-lock", "--node-modules-dir=none", new URL("entrada.ts", import.meta.url).pathname], { stdio: ["ignore", "ignore", "pipe"], env: { ...process.env,
    LAB_REDE: L, LAB_PORTA: porta, LAB_INDEX: "file://" + index, NO_PROXY: "127.0.0.1", no_proxy: "127.0.0.1",
    SUPABASE_URL: L, SUPABASE_ANON_KEY: E("SUPABASE_ANON_KEY"), SUPABASE_SERVICE_ROLE_KEY: E("SUPABASE_SERVICE_ROLE_KEY"), PTS_ANCORA_CHAVE: E("PTS_ANCORA_CHAVE") } });
  p.stderr.on("data", (d) => (e += d)); p.unref(); p.stderr.unref?.(); process.on("exit", () => p.kill()); const base = `http://127.0.0.1:${porta}/pts-hml`;
  for (let i = 0; ; i++) {
    try { if ((await nodeFetch(base + "/saude")).ok) break; } catch { /* subindo */ }
    if (p.exitCode !== null || i > 400) throw new Error("a Edge não subiu: " + e.slice(-600)); await new Promise((ok) => setTimeout(ok, 100));
  }
  return async (req) => {
    const h = new Headers(req.headers), k = E("D4_GITHUB_LEITURA"), u = new URL(req.url); if (k) h.set("x-lab-credencial", k);
    return await nodeFetch(base + u.pathname.replace(/^\/pts-hml/, "") + u.search, { method: req.method, headers: h, ...(req.method === "GET" ? {} : { body: await req.text() }) });
  };
}
if (process.env.LAB_INDEX) globalThis.Deno.serve(await subir(process.env.LAB_INDEX));

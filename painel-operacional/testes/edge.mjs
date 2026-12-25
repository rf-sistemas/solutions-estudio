// Sobe a Edge REAL em Deno contra um Supabase local: /rest/v1/rpc vai ao PostgreSQL da bancada como service_role; só o login (/auth/v1/user) e o PostgREST são simulados.
import http from "node:http";
import { spawn, execFile } from "node:child_process";
const [cmd, ...arg] = process.env.PSQL.split(" ");
export const TOKENS = { operador: "jwt-do-operador", outro: "jwt-de-outro-login" };
const EMAILS = { [TOKENS.operador]: "operador@teste.invalid", [TOKENS.outro]: "alguem@teste.invalid" };
export const SERVICO = "chave-de-servico-do-laboratorio-0123456789";
const filhos = [], servidores = [];
export async function supabase(db) {
  const S = { chamadas: [], logins: 0, forcar: {} };
  const psql = (q) => new Promise((ok) => { const f = execFile(cmd, [...arg, "-d", S.db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose", "-f", "-"], { maxBuffer: 64e6 }, (e, so, se) => ok(e ? { erro: se } : { so })); f.stdin.end(q); });
  S.db = db;
  const srv = http.createServer((q, s) => { let c = ""; q.on("data", (d) => (c += d)); q.on("end", async () => {
    const u = new URL(q.url, "http://x"), j = (st, o) => { s.writeHead(st, { "content-type": "application/json" }); s.end(JSON.stringify(o)); };
    if (u.pathname === "/auth/v1/user") { S.logins++; const e = EMAILS[(q.headers.authorization || "").replace("Bearer ", "")]; return e ? j(200, { id: "1", email: e }) : j(401, { msg: "invalid JWT" }); }
    const fn = u.pathname.match(/^\/rest\/v1\/rpc\/([a-z0-9_]+)$/)?.[1]; if (!fn) return j(404, {});
    const a = JSON.parse(c || "{}"); S.chamadas.push({ fn, a, papel: q.headers.authorization === "Bearer " + SERVICO ? "service_role" : "outro" });
    if (S.forcar[fn] === "queda") return s.destroy(); if (S.forcar[fn]) return j(S.forcar[fn].st ?? 400, S.forcar[fn].corpo);
    const v = (x) => { const t = typeof x === "string" ? x : JSON.stringify(x); return "$ro$" + t + "$ro$" + (typeof x === "string" ? "" : "::jsonb"); };
    const r = await psql(`set role service_role; select to_json(public.${fn}(${Object.entries(a).map(([k, x]) => k + " => " + v(x)).join(", ")}));`);
    if (r.so !== undefined) { s.writeHead(200, { "content-type": "application/json" }); return s.end(r.so.trim() || "null"); }
    const [, code, message] = /ERROR:\s+([0-9A-Z]{5}): (.*)/.exec(r.erro) || [, "XX000", r.erro];
    if (code === "42883" && message.includes("public." + fn + "(")) return j(404, { code: "PGRST202", message: `Could not find the function public.${fn} in the schema cache` });   // como o PostgREST responde
    j(code === "42501" ? 403 : 400, { code, message, details: null, hint: null });
  }); });
  await new Promise((k) => srv.listen(0, "127.0.0.1", k)); servidores.push(srv); S.url = "http://127.0.0.1:" + srv.address().port; return S;
}
export async function subir(dir, S) {
  const porta = 20000 + Math.floor(Math.random() * 40000);
  const p = spawn(process.env.DENO, ["run", "-A", "--no-lock", "--node-modules-dir=none", dir + "/index.ts"], { stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, DENO_SERVE_ADDRESS: `tcp:127.0.0.1:${porta}`, NO_PROXY: "127.0.0.1", no_proxy: "127.0.0.1",
    SUPABASE_URL: S.url, SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: SERVICO, SUPABASE_DB_URL: "postgres://u:senha-do-laboratorio@x/y", PTS_CORS_LOCAL: "1" } });
  let e = ""; p.stderr.on("data", (d) => (e += d)); filhos.push(p); const base = `http://127.0.0.1:${porta}/pts-hml`;
  for (let i = 0; i < 300 && p.exitCode === null; i++) { try { const r = await fetch(base + "/saude"); if (r.ok) { await r.body.cancel(); break; } } catch { /* subindo */ } await new Promise((k) => setTimeout(k, 100)); if (i === 299) throw new Error("a Edge não subiu: " + e.slice(-500)); }
  if (p.exitCode !== null) throw new Error("a Edge caiu: " + e.slice(-500));
  return { base, pedir: async (rota, { token = TOKENS.operador, metodo = "GET", corpo, origem = "https://rf-sistemas.github.io" } = {}) => {
    const r = await fetch(base + rota, { method: metodo, headers: { ...(token ? { authorization: "Bearer " + token } : {}), origin: origem, "content-type": "application/json" }, body: corpo });
    const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { /* não é JSON */ } return { st: r.status, h: r.headers, t, j }; } };
}
export const fechar = () => { filhos.forEach((p) => p.kill()); servidores.forEach((s) => { s.closeAllConnections(); s.close(); }); };

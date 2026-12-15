// mcp-eventos-prova v0.1 — borda HTTP (login OAuth do Supabase, igual ao conector da Joana; nada do mcp-estudio é alterado).
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { VERSAO, tratar, despachar, urlPermitida, type Deps } from "./nucleo.ts";
const URL_SB = Deno.env.get("SUPABASE_URL")!.replace(/\/$/, ""), ANON = Deno.env.get("SUPABASE_ANON_KEY")!, SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const FN = URL_SB + "/functions/v1/mcp-eventos-prova";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, accept, mcp-session-id, mcp-protocol-version",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS", "Access-Control-Expose-Headers": "WWW-Authenticate, mcp-session-id" };
const admin = createClient(URL_SB, SERVICE, { auth: { persistSession: false } });
const json = (o: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json", ...extra } });
const semAuth = (msg: string) => json({ error: "unauthorized", error_description: msg }, 401, { "WWW-Authenticate": `Bearer resource_metadata="${FN}/.well-known/oauth-protected-resource"` });
const deps: Deps = {
  rpc: async (op, p) => { const { data, error } = await admin.rpc("prova_eventos", { op, p }); if (error) throw new Error(error.message); return data; },
  buscar: (url, init) => fetch(url, init),
  permitida: (url) => urlPermitida(url, async (h) => [...await Deno.resolveDns(h, "A").catch(() => []), ...await Deno.resolveDns(h, "AAAA").catch(() => [])]),
  agora: () => Date.now(),
};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const u = new URL(req.url);
  if (u.pathname.endsWith("/.well-known/oauth-protected-resource"))
    return json({ resource: FN, authorization_servers: [URL_SB + "/auth/v1"], bearer_methods_supported: ["header"], resource_name: "Solutions Estúdio — prova de eventos" });
  if (req.method === "GET" && u.searchParams.get("saude") === "1") return json({ ok: true, servidor: VERSAO });
  // despacho: só o banco chama, com o token de uso gerado na emissão (sem login)
  if (req.method === "POST" && u.pathname.endsWith("/despachar")) {
    const b = await req.json().catch(() => ({})); const r = await despachar(b.envio, b.token, deps); return json(r, r.status === 200 ? 200 : r.status);
  }
  const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!tok) return semAuth("faça o login no Solutions Estúdio");
  const g = await createClient(URL_SB, ANON, { global: { headers: { Authorization: "Bearer " + tok } }, auth: { persistSession: false } }).auth.getUser(tok);
  if (g.error || !g.data.user) return semAuth("login vencido ou inválido");
  const uid = g.data.user.id, papel = await deps.rpc("papel", { user_id: uid });
  if (!papel?.ativo) return json({ error: "forbidden", error_description: "login não liberado" }, 403);
  if (req.method !== "POST") return json({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "use POST" } }, 405, { Allow: "POST" });
  let corpo: any; try { corpo = await req.json(); } catch { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON inválido" } }, 400); }
  if (Array.isArray(corpo)) { const rs = (await Promise.all(corpo.map((m) => tratar(m, uid, deps)))).filter(Boolean); return rs.length ? json(rs) : new Response(null, { status: 202, headers: CORS }); }
  const r = await tratar(corpo, uid, deps); return r ? json(r) : new Response(null, { status: 202, headers: CORS });
});

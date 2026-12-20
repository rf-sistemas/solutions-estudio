// Supabase SIMULADO para o ensaio da função estudio-joana no Deno (só 127.0.0.1, dados fictícios). Fala o protocolo HTTP que o
// supabase-js 2.49.4 usa: Auth (/auth/v1/user), PostgREST (/rest/v1/operadores, /rest/v1/rpc/estudio_joana → banco v4 DESCARTÁVEL do
// laboratório) e Storage (/storage/v1/object…, bucket estudio-joana, em memória). Registra toda chamada; caminho desconhecido = 418.
import { createServer } from "node:http";
export function supabaseSimulado({ rpc, logins, operadores }) {
  const st = new Map(), chamadas = [];
  const srv = createServer(async (q, r) => {
    const u = new URL(q.url, "http://x"), partes = []; for await (const c of q) partes.push(c); const corpo = Buffer.concat(partes);
    const json = (s, o) => { r.writeHead(s, { "content-type": "application/json" }); r.end(JSON.stringify(o)); };
    chamadas.push(q.method + " " + u.pathname);
    if (u.pathname === "/auth/v1/user") { const t = String(q.headers.authorization || "").replace(/^Bearer /, ""); const l = logins[t];
      return l ? json(200, { id: l.id, email: l.email, user_metadata: {}, aud: "authenticated" }) : json(401, { msg: "invalid JWT" }); }
    if (u.pathname === "/rest/v1/operadores") { const e = (u.searchParams.get("email") || "").replace(/^eq\./, ""), a = u.searchParams.get("ativo");
      const linhas = a === "eq.true" && operadores.includes(e) ? [{ email: e }] : [];
      if (String(q.headers.accept || "").includes("vnd.pgrst.object")) return linhas.length ? json(200, linhas[0]) : json(406, { code: "PGRST116", message: "0 rows" });
      return json(200, linhas); }
    if (u.pathname === "/rest/v1/rpc/estudio_joana" && q.method === "POST") { const b = JSON.parse(corpo.toString() || "{}");
      try { return json(200, await rpc(b.op, b.p)); } catch (e) { return json(400, { message: String(e.message || e).slice(0, 200) }); } }
    const m = u.pathname.match(/^\/storage\/v1\/object\/(list\/)?(?:authenticated\/)?estudio-joana\/?(.*)$/);
    if (m && m[1] && q.method === "POST") { const b = JSON.parse(corpo.toString()); const pre = (b.prefix || "").replace(/\/$/, "");
      return json(200, [...st.entries()].filter(([c]) => c.startsWith(pre + "/") && c.slice(pre.length + 1).includes(b.search || "")).map(([c, v]) => ({ name: c.slice(pre.length + 1), id: c, metadata: { size: v.length } }))); }
    if (m && q.method === "POST") { if (st.has(m[2])) return json(400, { statusCode: "409", error: "Duplicate", message: "The resource already exists" }); st.set(m[2], new Uint8Array(corpo)); return json(200, { Key: "estudio-joana/" + m[2] }); }
    if (m && q.method === "GET") { if (!st.has(m[2])) return json(400, { statusCode: "404", error: "not_found", message: "Object not found" }); r.writeHead(200, { "content-type": "application/octet-stream" }); return r.end(Buffer.from(st.get(m[2]))); }
    json(418, { erro: "simulado não conhece " + q.method + " " + u.pathname });
  });
  return { srv, st, chamadas };
}

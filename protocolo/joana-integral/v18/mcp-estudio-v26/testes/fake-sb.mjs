// banco simulado para o MCP; a porta joana_memoria_busca é encaminhada ao Postgres REAL do laboratório (v1.8 aplicada)
import http from "node:http"; import pgmod from "/home/claude/joana-integral/node_modules/pg/lib/index.js";
const { Client } = pgmod; const db = new Client({ host: "/tmp/ji-d455", port: 55831, user: "postgres", database: "v18" }); await db.connect();
const MODO = process.env.MODO || "joana", UID = MODO === "inativo" ? "33333333-3333-4333-8333-333333333333" : "11111111-1111-4111-8111-111111111111"; const ch = [];
http.createServer((q, r) => { let b = ""; q.on("data", (c) => b += c); q.on("end", async () => {
  const u = q.url, send = (s, o, h = {}) => { r.writeHead(s, { "content-type": "application/json", ...h }); r.end(o === undefined ? "" : JSON.stringify(o)); };
  if (u === "/_ch") return send(200, ch);
  const corpo = b ? JSON.parse(b) : null;
  if (u.startsWith("/auth/v1/user")) return send(200, { id: UID, aud: "authenticated", role: "authenticated" });
  if (u.startsWith("/rest/v1/mcp_acessos")) return send(200, { ativo: true, papel: "joana" });
  if (u.startsWith("/rest/v1/mcp_log")) { if (q.method === "HEAD") return send(200, undefined, { "content-range": "*/0" }); ch.push({ log: corpo }); return send(201, []); }
  if (u.startsWith("/rest/v1/documentos")) { ch.push({ documentos: u }); return send(200, u.includes("chave=eq.") ? { chave: "arquitetura-atual", titulo: "Arquitetura", conteudo: "x", versao: 3 } : [{ chave: "arquitetura-atual" }]); }
  if (u.startsWith("/rest/v1/rpc/joana_memoria_busca")) {
    ch.push({ busca: corpo });
    try { await db.query("begin"); await db.query(`set local request.jwt.claims = '{"role":"service_role"}'`);
      const x = await db.query("select public.joana_memoria_busca($1, $2::jsonb) r", [corpo.op, JSON.stringify(corpo.p)]); await db.query("commit");
      return send(200, x.rows[0].r); } catch (e) { await db.query("rollback"); return send(400, { message: String(e.message) }); }
  }
  if (u.startsWith("/rest/v1/rpc/joana_memoria_mcp")) return send(200, { status: 200, itens: [], pendentes: 0 });
  if (u.startsWith("/rest/v1/rpc/joana_integral_painel")) return send(200, { status: 200, regras: [] });
  return send(200, []);
}); }).listen(54399, () => console.log("ok"));

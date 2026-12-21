// Testes do núcleo da prova P0: protocolo, verificação do callback, assinatura Standard Webhooks (conferida por implementação independente), dedup e recusas.
import { tratar, despachar, urlPermitida, assinar, EVENTO, type Deps } from "./nucleo.ts";
import { createHmac } from "node:crypto";
const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`); };
const ok = (c: unknown, m = "") => { if (!c) throw new Error("falhou: " + m); };
const SEG = "whsec_" + btoa("0123456789abcdef0123456789abcdef"), UID = "11111111-1111-1111-1111-111111111111";
function mundo(opt: { papel?: string; callback?: (req: { url: string; headers: Record<string, string>; body: string }) => Response } = {}) {
  const subs = new Map<string, any>(), envios: any[] = [], recebidos: any[] = [];
  const cb = opt.callback ?? ((r) => { const j = JSON.parse(r.body); return j.type === "verification" ? Response.json({ challenge: j.challenge }) : new Response(null, { status: 202 }); });
  const d: Deps = { agora: () => 1_800_000_000_000,
    permitida: (u) => urlPermitida(u, async (h) => h === "interno.exemplo.com" ? ["10.0.0.5"] : ["93.184.216.34"]),
    buscar: async (url, init) => { const r = { url, headers: init.headers as Record<string, string>, body: String(init.body) }; recebidos.push(r); if ((init as any).redirect !== "manual") throw new Error("seguiu redirect"); return cb(r); },
    rpc: async (op, p: any) => {
      if (op === "papel") return { ativo: true, papel: opt.papel ?? "joana" }; if (op === "registrar") return {};
      if (op === "assinar") { subs.set(p.id, { ...p, cancelada: false }); return { id: p.id }; }
      if (op === "cancelar") { const s = subs.get(p.id); if (s) s.cancelada = true; return {}; }
      if (op === "pegar") { const e = envios.find((x) => x.id === p.envio && x.token === p.token); if (!e) return { status: 403 }; if (e.entregue) return { status: 409 };
        const s = subs.get(e.sub); if (!s || s.cancelada) return { status: 410 }; return { status: 200, event_id: e.event_id, corpo: e.corpo, url: s.url, segredo: s.segredo, assinatura: s.id }; }
      if (op === "resultado") { const e = envios.find((x) => x.id === p.envio); e.status = p.status_http; e.entregue = p.status_http >= 200 && p.status_http < 300; return {}; }
      if (op === "confirmar") { const e = envios.find((x) => x.event_id === p.event_id); if (!e) return { status: 404 }; e.confirmacoes = (e.confirmacoes || 0) + 1; e.confirmado ??= 1; return { status: 200, event_id: e.event_id }; }
      return {};
    } };
  return { d, subs, envios, recebidos };
}
const rpc = (method: string, params: unknown = {}, id: number | undefined = 1) => ({ jsonrpc: "2.0", ...(id === undefined ? {} : { id }), method, params });
const sub = (url = "https://callback.exemplo.com/h/abc", x: Record<string, unknown> = {}) => rpc("events/subscribe", { name: EVENTO, arguments: {}, delivery: { mode: "webhook", url, secret: SEG }, cursor: null, ...x });
const confere = (h: Record<string, string>, body: string) => "v1," + createHmac("sha256", Buffer.from(SEG.slice(6), "base64")).update(`${h["webhook-id"]}.${h["webhook-timestamp"]}.${body}`).digest("base64") === h["webhook-signature"];

Deno.test("initialize anuncia events; discover 2026-07-28; list traz 2 eventos (v0.2: + solutions.estudio.mensagem) e 3 ferramentas; notificação sem resposta", async () => {
  const { d } = mundo();
  const i = await tratar(rpc("initialize", { protocolVersion: "2025-06-18", clientInfo: { name: "t" } }), UID, d);
  eq(i.result.capabilities, { tools: {}, events: {} }); eq(i.result.protocolVersion, "2025-06-18");
  eq((await tratar(rpc("initialize", { protocolVersion: "1999" }), UID, d)).result.protocolVersion, "2025-03-26");
  eq((await tratar(rpc("server/discover"), UID, d)).result.supportedVersions, ["2026-07-28"]);
  const l = (await tratar(rpc("events/list"), UID, d)).result.events; eq(l.length, 2); eq(l[0].name, EVENTO); eq(l[1].name, "solutions.estudio.mensagem"); eq(l[0].delivery, ["webhook"]); ok(l[0].inputSchema && l[0].payloadSchema);
  eq((await tratar(rpc("tools/list"), UID, d)).result.tools.map((t: any) => t.name), ["prova_confirmar", "estudio_mensagem", "estudio_confirmar"]);
  eq(await tratar({ jsonrpc: "2.0", method: "notifications/initialized" }, UID, d), null);
  eq((await tratar(rpc("resources/list"), UID, d)).error.code, -32601);
});
Deno.test("subscribe: desafio assinado e ecoado; id determinístico e idempotente; refreshBefore ≤ 24 h", async () => {
  const { d, subs, recebidos } = mundo();
  const r1 = await tratar(sub(), UID, d); ok(r1.result, JSON.stringify(r1)); ok(/^sub_[0-9a-f]{32}$/.test(r1.result.id)); eq(r1.result.cursor, null); eq(r1.result.truncated, false);
  const v = recebidos[0], j = JSON.parse(v.body); eq(j.type, "verification"); ok(j.challenge.length >= 32); ok(confere(v.headers, v.body), "verificação assinada"); eq(v.headers["X-MCP-Subscription-Id"], r1.result.id);
  ok(v.headers["webhook-id"].startsWith("msg_verification_"));
  eq(new Date(r1.result.refreshBefore).getTime() - 1_800_000_000_000, 24 * 3600e3);
  const r2 = await tratar(sub(undefined, { ttlMs: 3600_000 }), UID, d); eq(r2.result.id, r1.result.id, "mesmo id"); eq(subs.size, 1); eq(new Date(r2.result.refreshBefore).getTime() - 1_800_000_000_000, 3600e3);
  ok((await tratar(sub("https://callback.exemplo.com/h/outro"), UID, d)).result.id !== r1.result.id);
  ok((await tratar(sub(), "22222222-2222-2222-2222-222222222222", d)).result.id !== r1.result.id, "outro principal, outro id");
});
Deno.test("subscribe recusa: desafio errado, callback fora, http, IP, destino privado, segredo fraco, argumento, evento, login que não é a Joana", async () => {
  eq((await tratar(sub(), UID, mundo({ callback: () => Response.json({ challenge: "outro" }) }).d)).error.data.reason, "challenge_failed");
  eq((await tratar(sub(), UID, mundo({ callback: () => new Response("x", { status: 500 }) }).d)).error.code, -32015);
  eq((await tratar(sub(), UID, mundo({ callback: () => new Response(null, { status: 302, headers: { location: "https://x.y" } }) }).d)).error.code, -32015);
  const m = mundo();
  for (const u of ["http://callback.exemplo.com/h", "https://10.0.0.1/h", "https://localhost/h", "https://interno.exemplo.com/h", "https://u:s@callback.exemplo.com/h", "https://callback.exemplo.com:8443/h", "https://x.supabase.co/functions/v1/y"])
    eq((await tratar(sub(u), UID, m.d)).error?.data?.reason, "url_not_allowed", u);
  eq(m.recebidos.length, 0, "nenhuma chamada a destino recusado"); eq(m.subs.size, 0);
  eq((await tratar(rpc("events/subscribe", { name: EVENTO, arguments: {}, delivery: { mode: "webhook", url: "https://callback.exemplo.com/h", secret: "whsec_" + btoa("curto") } }), UID, m.d)).error.code, -32602);
  eq((await tratar(rpc("events/subscribe", { name: EVENTO, arguments: { projeto: "mr" }, delivery: { mode: "webhook", url: "https://callback.exemplo.com/h", secret: SEG } }), UID, m.d)).error.code, -32602);
  eq((await tratar(rpc("events/subscribe", { name: "pts.ordem", arguments: {}, delivery: { mode: "webhook", url: "https://callback.exemplo.com/h", secret: SEG } }), UID, m.d)).error.code, -32602);
  const n = mundo({ papel: "operador" }); eq((await tratar(sub(), UID, n.d)).error.code, -32003); eq(n.recebidos.length, 0);
});
Deno.test("despacho: corpo idêntico ao gravado, assinatura confere, webhook-id = eventId; token errado 403; 2ª entrega 409; cancelada 410; confirmação idempotente", async () => {
  const { d, envios, recebidos } = mundo(); const s = (await tratar(sub(), UID, d)).result.id;
  const corpo = JSON.stringify({ eventId: "evt_prova_" + "a".repeat(24), name: EVENTO, timestamp: "2026-12-15T02:00:00.000Z", data: { prova: "P0", numero: 1, rotulo: "teste", origem: "x" }, cursor: null });
  envios.push({ id: 1, token: "t1", sub: s, event_id: "evt_prova_" + "a".repeat(24), corpo });
  eq((await despachar(1, "errado", d)).status, 403);
  const r = await despachar(1, "t1", d); eq(r.callback, 202); const e = recebidos.at(-1)!; eq(e.body, corpo, "bytes idênticos"); ok(confere(e.headers, e.body)); eq(e.headers["webhook-id"], "evt_prova_" + "a".repeat(24)); eq(e.headers["Content-Type"], "application/json");
  eq(await assinar(SEG, e.headers["webhook-id"], Number(e.headers["webhook-timestamp"]), corpo), e.headers["webhook-signature"]);
  eq((await despachar(1, "t1", d)).status, 409, "não reenvia o que já foi entregue");
  const c = (id: string) => tratar(rpc("tools/call", { name: "prova_confirmar", arguments: { eventId: id } }), UID, d);
  ok(!(await c("evt_prova_" + "a".repeat(24))).result.isError); await c("evt_prova_" + "a".repeat(24)); eq(envios[0].confirmado, 1); 
  ok((await c("evt_prova_" + "b".repeat(24))).result.isError); ok((await c("'; drop")).result.isError);
  await tratar(rpc("events/unsubscribe", { name: EVENTO, arguments: {}, delivery: { mode: "webhook", url: "https://callback.exemplo.com/h/abc" } }), UID, d);
  envios.push({ id: 2, token: "t2", sub: s, event_id: "evt_prova_" + "c".repeat(24), corpo }); eq((await despachar(2, "t2", d)).status, 410);
});

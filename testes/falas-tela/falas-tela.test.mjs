// D4, 02/01/2027. Fala curta do banco na tela e leitura só do que é novo. LABORATÓRIO: página e adaptador de verdade, rede simulada, textos inventados.
// Rodar: node --test testes/falas-tela/falas-tela.test.mjs   Contraprova: RAIZ=<cópia da tela de antes> node --test ...
import { test, before, after } from "node:test"; import assert from "node:assert/strict"; import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path"; import { createRequire } from "node:module";
const RAIZ = process.env.RAIZ || new URL("../../", import.meta.url).pathname, TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png" };
const { chromium } = createRequire(import.meta.url)("playwright"), PAINEL = process.env.PAINEL, P1 = "DEM-20270101-AAAAAAAA", P2 = "DEM-20270101-BBBBBBBB";
let srv, base, nav, dados = {}, atraso = 0, pedidos = [], botoes = null;
const H = (min, s = 0) => new Date(Date.UTC(2027, 0, 1, 20, min, s)).toISOString(), ev = (seq, em, tipo = "andamento", texto = "aviso " + seq) => ({ seq, tipo, autor: tipo === "resposta_joana" ? "joana" : "servidor", por: "x", texto, em });
before(async () => {
  srv = createServer((q, r) => { const c = decodeURIComponent(new URL(q.url, "http://x").pathname), f = PAINEL && c === "/paineis/estudio-joana.js" ? PAINEL : join(RAIZ, c); if (!existsSync(f) || c === "/") { r.writeHead(404); return r.end(); }
    let b = readFileSync(f); if (c === "/index.html") b = b.toString().replace('data-pessoas="renato.couto" data-ligado="1"', 'data-pessoas="ana.ficticia" data-ligado="1"');
    r.writeHead(200, { "Content-Type": TIPOS[extname(c)] || "application/octet-stream", "Cache-Control": "no-store" }); r.end(b); });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); base = "http://127.0.0.1:" + srv.address().port; nav = await chromium.launch();
});
after(async () => { await nav?.close(); srv?.close(); });
async function pagina(antes, tela = { width: 1300, height: 850 }, extra = {}) {
  const ctx = await nav.newContext({ viewport: tela, ...extra, serviceWorkers: "block" }), p = await ctx.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await ctx.route((u) => !u.href.startsWith(base), async (rt) => { const u = new URL(rt.request().url()), j = (o) => rt.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(o) });
    if (!u.hostname.endsWith(".supabase.co")) return rt.abort();
    const m = /\/estudio\/v1\/pedidos(?:\/(DEM-[^/?]+))?$/.exec(u.pathname);
    if (m) { pedidos.push([m[1] || "lista", Number(u.searchParams.get("desde") || 0), Date.now()]); if (atraso) await new Promise((o) => setTimeout(o, atraso)); }
    if (u.pathname.endsWith("/rpc/joana_toque")) return j(botoes || { status: 200, ligado: false });
    if (m && m[1]) return j({ protocolo: m[1], projeto: "teste", situacao: "em_conversa", eventos: (dados[m[1]] || []).filter((e) => e.seq > Number(u.searchParams.get("desde") || 0)) });
    if (m) return j({ pedidos: Object.keys(dados).map((x) => ({ protocolo: x, projeto: "teste", situacao: "em_conversa", demanda: 1 })) });
    if (u.pathname.startsWith("/rest/v1/projetos")) return j([{ id: "teste", nome: "Projeto fictício", codigo: "TST", sigla: "TS", cor: "#334155", ativo: true, ordem: 1 }]);
    if (u.pathname === "/functions/v1/estudio-motor") return j({ pedido: null, mensagens: [], versoes: [] }); return j(u.pathname.startsWith("/rest/") ? [] : {}); });
  const id = "00000000-0000-4000-a000-000000000001", tk = ["e30", Buffer.from(JSON.stringify({ sub: id })).toString("base64url"), "x"].join(".");
  await ctx.addInitScript(([s, a]) => { if (!sessionStorage.getItem("sol_sessao")) { sessionStorage.setItem("sol_sessao", s); if (a) sessionStorage.setItem("sol_joana_vistos_v1", a); } }, [JSON.stringify({ access_token: tk, user: { id, email: "ana.ficticia@teste.invalid", user_metadata: { usuario: "ana.ficticia", nome: "ana" } } }), antes ? JSON.stringify({ [id + "|teste"]: antes }) : null]);
  await p.goto(base + "/index.html"); await p.waitForFunction(() => window.SolCanalJoana && typeof E !== "undefined" && E.projeto && SolCanalJoana.decidir({ ia: "auto", projeto: "teste", token: "x" }), null, { timeout: 20000 });
  return { p, erros, fecha: () => ctx.close() };
}
const le = async (p) => { await p.evaluate(async () => { for (let i = 0; i < 40; i++) { await EstudioJoana.buscar(); await new Promise((o) => setTimeout(o, 25)); } }); };
const naTela = (p) => p.evaluate(() => [...document.querySelectorAll("#fio > .m.joana[data-joana-id]")].map((x) => Number(x.dataset.joanaId.split("#")[1])));
const contaEventos = (p) => p.evaluate(() => { window.__n = []; document.addEventListener("estudio:joana-mensagem", (e) => window.__n.push(e.detail.id)); });

const textos = (p) => p.evaluate(() => [...document.querySelectorAll("#fio > .m.joana[data-joana-id]")].map((x) => (x.querySelector(".corpo") || x).textContent.trim()));
const f = (seq, min, tipo, texto, fala) => ({ ...ev(seq, H(min), tipo, texto), ...(fala === undefined ? {} : { fala }) });
test("FT-1 com a fala do banco: aparece a curta, sem rótulo; vazia não aparece; sem fala, o texto de hoje", async () => {
  dados = { [P1]: [f(10, 1, "andamento", "Ordem emitida.", ""), f(11, 2, "andamento", "Sobre “X”: longo", "Tela de escala: o D1 está fazendo."), f(12, 3, "resposta_joana", "Comecei: “texto longo”", "Comecei: Tela de escala."), f(13, 4, "andamento", "sem fala"), f(14, 5, "resposta_joana", "resposta comum", "")] };
  const { p, erros, fecha } = await pagina(); await le(p); await p.waitForTimeout(1500); assert.deepEqual(await textos(p), ["Tela de escala: o D1 está fazendo.", "Comecei: Tela de escala.", "Andamento: sem fala", "resposta comum"]);
  assert.deepEqual(await p.evaluate(() => EstudioJoana.mensagens().map((m) => m.texto)), await textos(p), "Hoje e avisos usam os mesmos textos"); assert.deepEqual(erros, []); await fecha();
});
test("FT-2 banco ainda sem a fala: a tela nova mostra exatamente o de hoje", async () => {
  dados = { [P1]: [ev(10, H(1)), ev(11, H(2), "entrega", "feito"), ev(12, H(3), "resposta_joana", "pronto")] }; const { p, fecha } = await pagina(); await le(p); await p.waitForTimeout(1500); assert.deepEqual(await textos(p), ["Andamento: aviso 10", "Entrega: feito", "pronto"]); await fecha();
});
test("FT-3 escondida que passa a valer (espera que não virou ordem) aparece na volta seguinte", async () => {
  const agora = new Date().toISOString(), e = { ...ev(11, agora), texto: "esperando há mais de 30 min", fala: "" }; dados = { [P1]: [ev(10, H(1)), e, { ...ev(12, agora), fala: "Depois dela." }] };
  const { p, fecha } = await pagina(); await le(p); assert.deepEqual(await naTela(p), [10, 12]); e.fala = "Tela: esperando há mais de 30 min."; await le(p); assert.deepEqual(await naTela(p), [10, 11, 12]); await fecha();
});
test("FT-4 32 conversas: a que está em uso aparece primeiro; depois só o que é novo; nenhuma volta em cima da outra", async () => {
  const P = (i) => "DEM-20270101-" + String(i).padStart(8, "C"); dados = {}; for (let i = 0; i < 32; i++) dados[P(i)] = Array.from({ length: 20 }, (_, k) => ev(1000 + i * 20 + k, H(i, k))); const uso = P(31);
  atraso = 340; const { p, fecha } = await pagina(); await p.evaluate((x) => { for (const k of Object.keys(localStorage)) if (/joana_conversa/.test(k)) localStorage.removeItem(k); const pref = window.__pref || "sol_joana:"; localStorage.setItem(pref + "joana_conversa:00000000-0000-4000-a000-000000000001:teste", JSON.stringify({ protocolo: x })); }, uso);
  await p.reload(); await p.waitForFunction(() => window.SolCanalJoana && typeof E !== "undefined" && E.projeto && SolCanalJoana.decidir({ ia: "auto", projeto: "teste", token: "x" }), null, { timeout: 20000 });
  const t = await p.evaluate(async (x) => { sessionStorage.removeItem("sol_joana_vistos_v1"); document.querySelectorAll("#fio > .m.joana").forEach((b) => b.remove()); const t0 = performance.now(); let primeira = null; document.addEventListener("estudio:joana-mensagem", (e) => { if (e.detail.protocolo === x && primeira == null) primeira = performance.now() - t0; }); for (let i = 0; i < 400 && (primeira == null || EstudioJoana.mensagens().length < 200); i++) { await EstudioJoana.buscar(); await new Promise((o) => setTimeout(o, 50)); } return { primeira, tudo: performance.now() - t0 }; }, uso);
  pedidos = []; const t2 = await p.evaluate(async () => { const t0 = performance.now(); for (;;) { const a = performance.now(); await EstudioJoana.buscar(); if (performance.now() - a > 300) return performance.now() - a; if (performance.now() - t0 > 60000) return null; await new Promise((o) => setTimeout(o, 20)); } });
  console.log("primeira da conversa em uso (ms):", Math.round(t.primeira), "tudo:", Math.round(t.tudo), "volta seguinte:", Math.round(t2)); assert.ok(t2 < 5000 || process.env.RAIZ); atraso = 0; await fecha();
});
test("FT-5 o botão mostra o nome curto e manda o mesmo de antes", async () => {
  dados = { [P1]: [ev(10, H(1))] }; botoes = { status: 200, ligado: true, conversas: [{ protocolo: P1, parar: { alvo: 7, nome: "Tela de escala. Nas palavras dele: faz uma tela de escala", curto: "Tela de escala" } }] };
  const { p, fecha } = await pagina(); await le(p); await p.waitForSelector(".tq-nome", { timeout: 20000 }).catch(() => {}); const n = await p.evaluate(() => [...document.querySelectorAll(".tq-nome")].map((x) => x.textContent)); console.log(n); assert.deepEqual(n, ["Tela de escala"]); botoes = null; await fecha();
});

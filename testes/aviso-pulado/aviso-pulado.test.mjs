// D4, 01/01/2027. Aviso gravado depois com hora de origem anterior não pode ser pulado pela tela. LABORATÓRIO: página de verdade, adaptador de verdade,
// rede simulada, mensagens inventadas. Rodar: node --test testes/aviso-pulado/aviso-pulado.test.mjs   Contraprova: PAINEL=<estudio-joana.js de antes> node --test testes/aviso-pulado/aviso-pulado.test.mjs
import { test, before, after } from "node:test"; import assert from "node:assert/strict"; import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path"; import { createRequire } from "node:module";
const RAIZ = new URL("../../", import.meta.url).pathname, TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png" };
const { chromium } = createRequire(import.meta.url)("playwright"), PAINEL = process.env.PAINEL, P1 = "DEM-20270101-AAAAAAAA", P2 = "DEM-20270101-BBBBBBBB";
let srv, base, nav, dados = {};
const H = (min, s = 0) => new Date(Date.UTC(2027, 0, 1, 20, min, s)).toISOString(), ev = (seq, em, tipo = "andamento", texto = "aviso " + seq) => ({ seq, tipo, autor: tipo === "resposta_joana" ? "joana" : "servidor", por: "x", texto, em });
before(async () => {
  srv = createServer((q, r) => { const c = decodeURIComponent(new URL(q.url, "http://x").pathname), f = PAINEL && c === "/paineis/estudio-joana.js" ? PAINEL : join(RAIZ, c); if (!existsSync(f) || c === "/") { r.writeHead(404); return r.end(); }
    let b = readFileSync(f); if (c === "/index.html") b = b.toString().replace('data-pessoas="renato.couto" data-ligado="1"', 'data-pessoas="ana.ficticia" data-ligado="1"');
    r.writeHead(200, { "Content-Type": TIPOS[extname(c)] || "application/octet-stream", "Cache-Control": "no-store" }); r.end(b); });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); base = "http://127.0.0.1:" + srv.address().port; nav = await chromium.launch();
});
after(async () => { await nav?.close(); srv?.close(); });
async function pagina(antes) {
  const ctx = await nav.newContext({ viewport: { width: 1300, height: 850 }, serviceWorkers: "block" }), p = await ctx.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await ctx.route((u) => !u.href.startsWith(base), (rt) => { const u = new URL(rt.request().url()), j = (o) => rt.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(o) });
    if (!u.hostname.endsWith(".supabase.co")) return rt.abort();
    const m = /\/estudio\/v1\/pedidos(?:\/(DEM-[^/?]+))?$/.exec(u.pathname);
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

test("AP-1 aviso gravado depois, com hora de origem anterior, aparece, no lugar certo e uma vez só", async () => {
  dados = { [P1]: [ev(10, H(1)), ev(12, H(16, 34))] }; const { p, erros, fecha } = await pagina(); await le(p); assert.deepEqual(await naTela(p), [10, 12]); await contaEventos(p);
  dados[P1] = [ev(10, H(1)), ev(12, H(16, 34)), ev(13, H(16, 29)), ev(14, H(16, 34))]; await le(p); await le(p);   // 13: mais velho; 14: mesma hora da última vista
  assert.deepEqual(await naTela(p), [10, 12, 13, 14]); assert.deepEqual(await p.evaluate(() => window.__n.length), 2); assert.deepEqual(erros, []); await fecha();
});
test("AP-2 número menor que chega depois (gravação que demorou) entra antes do maior, sem repetir", async () => {
  dados = { [P1]: [ev(20, H(1)), ev(22, H(3))] }; const { p, fecha } = await pagina(); await le(p); dados[P1] = [ev(20, H(1)), ev(21, H(2)), ev(22, H(3))]; await le(p); await le(p);
  assert.deepEqual(await naTela(p), [20, 21, 22]); await fecha();
});
test("AP-3 a hora de uma conversa não esconde o aviso de outra", async () => {
  dados = { [P1]: [ev(30, H(20))], [P2]: [ev(29, H(1))] }; const { p, fecha } = await pagina(); await le(p); dados[P2].push(ev(31, H(5))); await le(p);
  assert.deepEqual(await naTela(p), [29, 30, 31]); await fecha();
});
test("AP-4 mais de 200 mensagens: a memória fica em 200 e nenhuma antiga volta nem avisa de novo", async () => {
  dados = { [P1]: Array.from({ length: 230 }, (_, i) => ev(100 + i, H(0, i))) }; const { p, fecha } = await pagina(); await le(p); await contaEventos(p); await le(p); assert.equal(await p.evaluate(() => window.__n.length), 0);
  const m = await p.evaluate(() => EstudioJoana.mensagens().map((x) => Number(x.id.split("#")[1]))); assert.equal(m.length, 200); assert.equal(m[0], 130); assert.equal(m.at(-1), 329);
  dados[P1].push(ev(330, H(0, 5))); await le(p); assert.deepEqual(await p.evaluate(() => window.__n), [P1 + "#330"]); await fecha();
});
test("AP-5 aba que já estava aberta com a memória antiga: aparece o que foi pulado, o resto não se repete", async () => {
  dados = { [P1]: [ev(40, H(1)), ev(41, H(9)), ev(42, H(5))] }; const v = (e) => ({ id: P1 + "#" + e.seq, protocolo: P1, tipo: e.tipo, texto: "Andamento: " + e.texto, em: e.em });
  const { p, fecha } = await pagina({ ate: H(9), lista: [v(dados[P1][0]), v(dados[P1][1])] }); await le(p); assert.deepEqual(await naTela(p), [40, 41, 42]);
  assert.equal(await p.evaluate(() => "ate" in Object.values(JSON.parse(sessionStorage.getItem("sol_joana_vistos_v1")))[0]), false); await fecha();
});
/* as horas de verdade do fim do relógio (01/01/2027, 21h32 a 21h41 na Bahia), só números e horas: seq, hora de origem. Os quatro últimos foram gravados em 30 ms */
const REAL = [[839, "00:32:22.610"], [840, "00:32:24.356"], [841, "2027-01-01T23:58:24.511Z"], [842, "00:33:02.085"], [843, "2027-01-01T23:58:24.511Z"], [844, "00:33:52.165"], [845, "00:34:04.040"], [846, "00:41:34.821"], [847, "00:40:54.852"], [848, "00:41:34.321"], [849, "00:41:34.320"]]
  .map(([n, h]) => ev(n, h.length > 12 ? h : "2027-01-02T" + h + "Z", n === 840 ? "resposta_joana" : n === 848 ? "aprovado" : "andamento"));
for (const [como, cortes] of [["a tela lê tudo de uma vez no fim", [840, 845, 849]], ["a leitura cai entre o primeiro aviso do fim e os outros", [840, 845, 846, 849]]]) test("AP-6 fim do relógio, horas reais: " + como, async () => {
  const R = REAL.filter((e) => e.seq > 839); dados = { [P1]: [] }; const { p, fecha } = await pagina(); for (const c of cortes) { dados[P1] = R.filter((e) => e.seq <= c); await le(p); } console.log(como, JSON.stringify(await naTela(p)));
  assert.deepEqual(await naTela(p), R.map((e) => e.seq)); await fecha(); });

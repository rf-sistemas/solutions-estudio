// D5 → D7: a Central "Hoje" INTEGRADA no index.html da SOL v16 (depois de aplicar.sh), em navegador real, no modo demonstração.
// Uso: ESTUDIO=<clone com o patch aplicado> [PLAYWRIGHT=...] node --test integracao-d7/integrado.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";
const RAIZ = process.env.ESTUDIO, PW = process.env.PLAYWRIGHT || "/opt/node-tools/node_modules/playwright";
if (!RAIZ) throw new Error("defina ESTUDIO=<clone do solutions-estudio com o patch aplicado>");
const { chromium } = await import(join(PW, "index.mjs"));
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".json": "application/json", ".webmanifest": "application/manifest+json" };
let srv, base, nav;
before(async () => {
  srv = createServer(async (q, r) => { const c = decodeURIComponent(new URL(q.url, "http://x").pathname); if (c.includes("..")) { r.writeHead(400); return r.end(); }
    try { const b = await readFile(join(RAIZ, c)); r.writeHead(200, { "content-type": T[extname(c)] || "application/octet-stream" }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0, "127.0.0.1");
  await new Promise((ok) => srv.once("listening", ok)); base = `http://127.0.0.1:${srv.address().port}`;
  nav = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
});
after(async () => { await nav?.close(); srv?.close(); });
async function abrir(vp = { width: 1280, height: 800 }) {
  const ctx = await nav.newContext({ viewport: vp, hasTouch: true }); const p = await ctx.newPage(); p.erros = []; p.fora = [];
  p.on("pageerror", (e) => p.erros.push(e.message)); p.on("request", (q) => { if (!q.url().startsWith(base) && !/^(data|blob):/.test(q.url())) p.fora.push(q.method() + " " + q.url()); });
  await p.goto(`${base}/index.html?demo=1`);
  await p.waitForFunction(() => window.EstudioDia && EstudioDia.estado().ligado && document.getElementById("edDestino"), null, { timeout: 15000 });
  await p.waitForTimeout(400); return p;
}
test("I-01 integrada na v16: liga sozinha no iniciar(), com as fontes reais (demo: Joana indisponível, Motor pago, nada inventado)", async () => {
  const p = await abrir();
  const d = await p.evaluate(() => EstudioDia.atualizar());
  assert.equal(await p.evaluate(() => document.querySelector('meta[name="rf-versao"]').content), "18");
  assert.equal(d.canal.estado, "indisponivel"); assert.equal(d.joana.length, 0); assert.equal(d.aprovar.length, 1);
  assert.equal(await p.isDisabled('#edDestino [data-d="joana"]'), true);
  assert.equal(await p.textContent("#btEnv span"), "Enviar ao Motor (pago)");
  assert.deepEqual(p.erros, []); assert.deepEqual(p.fora, []);
  await p.context().close();
});
test("I-02 convive com as demandas visuais do D6 (Alt+J) e com os modos do D7: Alt+H abre e Esc fecha só a Central", async () => {
  const p = await abrir();
  assert.ok(await p.evaluate(() => [...document.querySelectorAll("#abas button")].some((b) => /Demandas visuais/.test(b.textContent))), "aba do D6 presente");
  await p.keyboard.press("Alt+h"); assert.equal(await p.isVisible("#edCentral"), true);
  await p.keyboard.press("Escape"); assert.equal(await p.isHidden("#edCentral"), true);
  await p.keyboard.press("Alt+j"); await p.waitForTimeout(300); assert.equal(await p.isHidden("#edCentral"), true);
  assert.deepEqual(p.erros, []);
  await p.context().close();
});
test("I-03 Sair apaga o que a Central guardou na aba", async () => {
  const p = await abrir();
  await p.evaluate(() => { sessionStorage.setItem("sol_dia_vistas_v1", '{"x":1}'); sessionStorage.setItem("sol_dia_destino_v1", "motor"); EstudioDia.limpar(); });
  assert.deepEqual(await p.evaluate(() => [sessionStorage.getItem("sol_dia_vistas_v1"), sessionStorage.getItem("sol_dia_destino_v1")]), [null, null]);
  assert.match(await p.evaluate(() => sair.toString()), /EstudioDia\.limpar\(\)/);
  await p.context().close();
});
test("I-04 EstudioDia.desligar() devolve a tela da v16 na hora", async () => {
  const p = await abrir();
  await p.evaluate(() => EstudioDia.desligar());
  assert.equal(await p.evaluate(() => document.querySelectorAll('[id^="ed"]').length), 0);
  assert.equal(await p.isVisible("#tIa"), true); assert.equal(await p.textContent("#btEnv span"), "Enviar");
  await p.context().close();
});

test("I-05 2.2.0 na v16 integrada, Galaxy Tab e Dell: registros do D4 (só GET) viram aguardando, falha, aprovação e espera, sem rolagem lateral", async () => {
  const hr = (n) => new Date(Date.now() - n * 36e5).toISOString();
  const DET = { "DEM-20261221-INTG0001": { situacao: "impedido", motor: { autorizado: false }, eventos: [
      { seq: 1, tipo: "pedido", autor: "solicitante", por: "renato.couto", em: hr(27) },
      { seq: 2, tipo: "impedimento", autor: "sistema", por: "servidor", texto: "anexo recusado", em: hr(26) }] },
    "DEM-20261221-INTG0002": { situacao: "entregue", motor: { autorizado: false }, eventos: [
      { seq: 1, tipo: "pedido", autor: "solicitante", por: "renato.couto", em: hr(8) },
      { seq: 2, tipo: "resposta_joana", autor: "joana", por: "joana_mcp", em: hr(7) },
      { seq: 3, tipo: "entrega", autor: "maestro", por: "maestro", em: hr(5) }] } };
  for (const [nome, vp] of [["Galaxy Tab paisagem", { width: 1280, height: 800 }], ["Galaxy Tab retrato", { width: 800, height: 1280 }], ["Dell 1366", { width: 1366, height: 768 }], ["Dell Full HD", { width: 1920, height: 1080 }]]) {
    const p = await abrir(vp), metodos = [];
    await p.route(/\/estudio-joana\/estudio\/v1\/pedidos/, (rota) => {
      const q = rota.request(); metodos.push(q.method()); const u = new URL(q.url());
      if (u.pathname.endsWith("/pedidos")) return rota.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ pedidos: Object.keys(DET).map((k) => ({ protocolo: k, projeto: "mr", criado_em: DET[k].eventos[0].em })) }) });
      return rota.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(DET[decodeURIComponent(u.pathname.split("/").pop())]) });
    });
    const d = await p.evaluate(async () => { window.joanaAqui = () => true; EstudioDia.desligar(); EstudioDia.iniciar(); EstudioDia.abrir(); return EstudioDia.atualizar(); });
    assert.equal(d.aguardando.length, 1, nome); assert.equal(d.falhasCanal.length, 1, nome); assert.equal(d.entregas.length, 1, nome); assert.equal(d.maior.nivel, "atraso", nome);
    await p.waitForTimeout(200);
    assert.match(await p.textContent("#edResumo"), /1 aguardando resposta.*falha.*aprova.*Maior espera há 1 dia 3 h/, nome);
    const lateral = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(lateral <= 0, `${nome}: ${lateral}px`);
    assert.ok(metodos.length >= 3 && metodos.every((m) => m === "GET"), metodos.join(","));
    assert.deepEqual(p.erros, [], nome);
    await p.context().close();
  }
});

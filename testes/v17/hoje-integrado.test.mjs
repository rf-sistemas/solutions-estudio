// Cópia do integrado.test.mjs do D5 (solutions-tests caca77a, integracao-d7/), só com a versão esperada trocada de 16 para 17 (SOL v17).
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
test("I-01 integrada na v17: liga sozinha no iniciar(), com as fontes reais (demo: Joana indisponível, Motor pago, nada inventado)", async () => {
  const p = await abrir();
  const d = await p.evaluate(() => EstudioDia.atualizar());
  assert.equal(await p.evaluate(() => document.querySelector('meta[name="rf-versao"]').content), "17");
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

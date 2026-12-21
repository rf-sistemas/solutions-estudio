// D5 · Central "Hoje" 2.3.0 × "Acompanhamento D1–D8" do D6 (57c353b) JUNTOS na SOL v16 @91f208c (com a correção A-1), modo demonstração.
// Cópia do conjunto.test.mjs do D5 (34d179d) para a SOL v18: única mudança, a versão da ponte do D6 passa de "3" para "4" (6dff85a).
// Uso: ESTUDIO=<clone em 91f208c com sol-v16-hoje.patch E sol-v16-acompanhamento.patch aplicados> node --test integracao-d7/conjunto.test.mjs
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

const APARELHOS = [["Galaxy Tab paisagem", { width: 1280, height: 800 }], ["Galaxy Tab retrato", { width: 800, height: 1280 }], ["Dell 1366", { width: 1366, height: 768 }], ["Dell Full HD", { width: 1920, height: 1080 }]];
const vistaAcomp = (p) => p.evaluate(() => AcompanhamentoNoEstudio.abrir());

test("K-01 os dois ligam juntos, sem erro, sem nome repetido e sem pedir nada fora do aparelho", async () => {
  const p = await abrir();
  const r = await p.evaluate(() => ({ hoje: EstudioDia.VERSAO, acomp: AcompanhamentoNoEstudio.versao, ids: [...document.querySelectorAll("[id]")].map((e) => e.id) }));
  assert.equal(r.hoje, "2.3.0"); assert.equal(r.acomp, "4");   // D7 (v18): a ponte do D6 6dff85a é a versão 4 (sessões manuais e resumo)
  const rep = r.ids.filter((x, i) => r.ids.indexOf(x) !== i); assert.deepEqual(rep, [], "ids repetidos");
  assert.equal(await p.locator("#menuGestao [data-v=acompanhamento], [data-v=acompanhamento]").count() >= 1, true);
  assert.deepEqual(p.erros, []); assert.deepEqual(p.fora, []);
  await p.context().close();
});

test("K-02 Hoje por cima do Acompanhamento: Alt+H e Esc mexem só na Central; o quadro continua aberto e do mesmo tamanho", async () => {
  const p = await abrir({ width: 1366, height: 768 });
  await vistaAcomp(p); const fr = await p.waitForSelector('iframe[src*="acompanhamento/index.html"]'); await p.waitForTimeout(400);
  const w0 = Math.round((await fr.boundingBox()).width);
  await p.keyboard.press("Alt+h"); assert.equal(await p.isVisible("#edCentral"), true);
  await p.keyboard.press("Escape"); assert.equal(await p.isHidden("#edCentral"), true);
  assert.equal(await p.evaluate(() => E.vista), "acompanhamento");
  assert.equal(Math.round((await fr.boundingBox()).width), w0);
  // os nós da Central não entram no quadro (iframe) e o quadro não ganha nada da Central
  const dentro = await (await fr.contentFrame()).evaluate(() => !!document.getElementById("edCentral") || !!window.EstudioDia);
  assert.equal(dentro, false);
  assert.deepEqual(p.erros, []);
  await p.context().close();
});

test("K-03 Galaxy Tab e Dell: Acompanhamento ocupa a área central (A-1) com o botão Hoje na barra; Central abre sem rolagem lateral", async () => {
  for (const [nome, vp] of APARELHOS) {
    const p = await abrir(vp);
    await vistaAcomp(p); await p.waitForSelector('iframe[src*="acompanhamento/index.html"]'); await p.waitForTimeout(500);
    const r = await p.evaluate(() => { const c = document.getElementById("conteudo").getBoundingClientRect(), h = document.getElementById("edHoje");
      return { cont: c.width, total: innerWidth, hoje: !!h && getComputedStyle(h).display !== "none" && h.getBoundingClientRect().width > 0, lateral: document.documentElement.scrollWidth - innerWidth }; });
    assert.ok(r.cont >= r.total * 0.4, `${nome}: área central ${Math.round(r.cont)} de ${r.total}`); assert.ok(r.hoje, `${nome}: botão Hoje`); assert.ok(r.lateral <= 0, `${nome}: lateral ${r.lateral}`);
    await p.evaluate(() => EstudioDia.abrir()); await p.waitForTimeout(300);
    const l2 = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(l2 <= 0, `${nome}: lateral com a Central ${l2}`);
    if (process.env.CAPTURAS) await p.screenshot({ path: join(process.env.CAPTURAS, `conjunto-${nome.replace(/\W+/g, "-").toLowerCase()}.png`) });
    await p.evaluate(() => EstudioDia.fechar());
    const cont2 = await p.evaluate(() => document.getElementById("conteudo").getBoundingClientRect().width); assert.ok(Math.abs(cont2 - r.cont) <= 1, `${nome}: largura mudou`);
    assert.deepEqual(p.erros, [], nome); await p.context().close();
  }
});

test("K-04 indicadores: cada um atualiza no próprio ritmo; dados antigos da Central não mexem no quadro e vice-versa", async () => {
  const p = await abrir({ width: 1280, height: 800 });
  await vistaAcomp(p); await p.waitForSelector('iframe[src*="acompanhamento/index.html"]'); await p.waitForTimeout(400);
  const armado0 = await p.evaluate(() => AcompanhamentoNoEstudio.armado()), int0 = await p.evaluate(() => AcompanhamentoNoEstudio.intervalo());
  // a Central lê de novo várias vezes: o relógio do quadro não muda
  for (let i = 0; i < 3; i++) await p.evaluate(() => EstudioDia.atualizar());
  assert.equal(await p.evaluate(() => AcompanhamentoNoEstudio.armado()), armado0); assert.equal(await p.evaluate(() => AcompanhamentoNoEstudio.intervalo()), int0);
  assert.ok((await p.evaluate(() => EstudioDia.lido())).em > 0, "a Central registrou a hora da leitura");
  // desligar a Central não desliga o quadro
  await p.evaluate(() => EstudioDia.desligar());
  assert.equal(await p.evaluate(() => AcompanhamentoNoEstudio.armado()), armado0);
  assert.equal(await p.locator('iframe[src*="acompanhamento/index.html"]').count(), 1);
  assert.equal(await p.locator("#edHoje, #edCentral, #edFaixa").count(), 0);
  assert.deepEqual(p.erros, []);
  await p.context().close();
});

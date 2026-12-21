// Correção de largura das telas de gestão (achado A-1 do D6) — ramo ISOLADO claude/d6-correcao-largura-gestao, base SOL v16 (claude/d7-sol-v16 272b2e9).
// A mudança é UMA linha em paineis/estudio-paineis.js (arquivo do D7): visiveis() passa a contar a tela de gestão (#conteudo > .vista)
// como área central quando não há .chatcol. Este teste compara, no navegador real e no modo demonstração (sem rede):
//   ANTES  = o arquivo com a linha original (reconstruído trocando a linha nova pela antiga, servido só neste teste);
//   DEPOIS = o arquivo deste ramo.
// Uso: node --test aprovacao-visual/correcao-largura/teste/largura-gestao.test.mjs   (SALVAR_IMAGENS=1 grava ../saidas/*.png)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname } from "node:path";

const RAIZ = new URL("../../../", import.meta.url).pathname;
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const { chromium } = await import(PW);
const CHROME = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".png": "image/png", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json" };
const SAIDAS = new URL("../saidas/", import.meta.url).pathname; const IMG = process.env.SALVAR_IMAGENS === "1";
const NOVA = '  const visiveis = () => ({ lado: !!el.lado() && !estado.oculto.lado, conv: el.conv() ? !estado.oculto.conv : !!doc.querySelector("#conteudo > .vista"),   // telas de gestão (sem .chatcol) também são área central';
const VELHA = "  const visiveis = () => ({ lado: !!el.lado() && !estado.oculto.lado, conv: !!el.conv() && !estado.oculto.conv,";
const APARELHOS = {
  "dell-notebook": { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, hasTouch: true },
  "galaxy-tab-paisagem": { viewport: { width: 1138, height: 712 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true },
  "tela-1920": { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 },
  "dell-tablet": { viewport: { width: 800, height: 1280 }, deviceScaleFactor: 1, hasTouch: true },
  "galaxy-tab-retrato": { viewport: { width: 712, height: 1138 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true },
};
let srv, base, nav, antes = false;
const DEPOIS_JS = readFileSync(join(RAIZ, "paineis/estudio-paineis.js"), "utf8");
before(async () => {
  assert.ok(DEPOIS_JS.includes(NOVA), "este ramo tem a linha corrigida");
  assert.ok(!DEPOIS_JS.includes(VELHA), "e não tem mais a original");
  srv = createServer((q, r) => {
    const cam = decodeURIComponent(new URL(q.url, "http://x").pathname);
    if (cam === "/paineis/estudio-paineis.js" && antes) { r.writeHead(200, { "Content-Type": TIPOS[".js"], "Cache-Control": "no-store" }); return r.end(DEPOIS_JS.replace(NOVA, VELHA)); }
    const f = join(RAIZ, cam === "/" ? "/index.html" : cam);
    if (!f.startsWith(RAIZ) || !existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "Content-Type": TIPOS[extname(f)] || "application/octet-stream", "Cache-Control": "no-store" }); r.end(readFileSync(f));
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${srv.address().port}`;
  nav = await chromium.launch({ executablePath: CHROME });
  if (IMG) mkdirSync(SAIDAS, { recursive: true });
});
after(async () => { await nav?.close(); srv?.close(); });

async function abrir(ap) {
  const c = await nav.newContext(ap);
  await c.route((u) => !u.href.startsWith(base), (r) => r.abort());   // sem rede: modo demonstração
  const p = await c.newPage(); const erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(base + "/index.html?demo=1");
  await p.waitForSelector("#menuGestao [data-v]", { state: "attached", timeout: 15000 });
  await p.waitForTimeout(500);
  return { c, p, erros };
}
const caixa = (p, s) => p.evaluate((s) => { const n = document.querySelector(s); if (!n) return null; const r = n.getBoundingClientRect(); return { x: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height) }; }, s);
async function telasDeGestao(ap) {
  const { c, p, erros } = await abrir(ap);
  const vistas = await p.$$eval("#menuGestao [data-v]", (b) => b.map((x) => x.dataset.v));
  const res = {};
  for (const v of vistas) {
    await p.evaluate((v) => document.querySelector(`#menuGestao [data-v="${v}"]`).click(), v); await p.waitForTimeout(250);
    res[v] = (await caixa(p, "#conteudo")) || { w: -1 };
  }
  await c.close(); return { vistas, res, erros };
}
async function conversa(ap) {
  const { c, p, erros } = await abrir(ap);
  // o modo demonstração abre direto no projeto de exemplo (conversa); se não abrir, toca no primeiro projeto visível
  if (!(await p.$(".chatcol"))) await p.locator("text=Sistema MR >> visible=true").first().click();
  await p.waitForSelector(".chatcol", { state: "attached", timeout: 10000 }); await p.waitForTimeout(400);
  const r = { chat: await caixa(p, ".chatcol"), lado: await caixa(p, "#lado, .lado, aside"), dev: await caixa(p, "#devp"), corpo: await p.evaluate(() => document.body.className) };
  await c.close(); return { r, erros };
}

for (const [nome, ap] of Object.entries(APARELHOS)) {
  test(`L-${nome}: todas as telas de gestão com largura útil; antes da correção, em tela ≥ 761 px, ficavam com 0`, async () => {
    antes = true; const A = await telasDeGestao(ap);
    antes = false; const D = await telasDeGestao(ap);
    assert.deepEqual(D.vistas, A.vistas, "mesmo menu");
    assert.ok(D.vistas.length >= 5, "menu de gestão lido: " + D.vistas.join(","));
    const largos = ap.viewport.width >= 761;
    for (const v of D.vistas) {
      assert.ok(D.res[v].w >= Math.min(300, ap.viewport.width * 0.5), `${nome} ${v}: depois ${D.res[v].w}px`);
      if (!largos) assert.equal(D.res[v].w, A.res[v].w, `${nome} ${v}: em tela estreita nada muda`);
    }
    if (largos) assert.ok(D.vistas.some((v) => A.res[v].w === 0), `${nome}: o achado se reproduz sem a correção (${JSON.stringify(A.res)})`);
    assert.deepEqual(D.erros, []);
    console.log(`# ${nome} antes ${JSON.stringify(Object.fromEntries(A.vistas.map((v) => [v, A.res[v].w])))} depois ${JSON.stringify(Object.fromEntries(D.vistas.map((v) => [v, D.res[v].w])))}`);
  });
  test(`C-${nome}: a tela de conversa (projeto aberto) fica exatamente igual com e sem a correção`, async () => {
    antes = true; const A = await conversa(ap);
    antes = false; const D = await conversa(ap);
    assert.ok(D.r.chat && D.r.chat.w > 0, "conversa aberta: " + JSON.stringify(D.r));
    assert.deepEqual(D.r, A.r);
    assert.deepEqual(D.erros, []);
  });
}

test("I-imagens: Painel geral no Dell e no Galaxy Tab deitado, antes e depois", { skip: !IMG }, async () => {
  for (const [nome, ap] of [["dell-notebook", APARELHOS["dell-notebook"]], ["galaxy-tab-paisagem", APARELHOS["galaxy-tab-paisagem"]]]) {
    for (const a of [true, false]) {
      antes = a; const { c, p } = await abrir(ap);
      await p.evaluate(() => document.querySelector('#menuGestao [data-v="painel"]').click()); await p.waitForTimeout(500);
      await p.screenshot({ path: join(SAIDAS, `${nome}-painel-${a ? "antes" : "depois"}.png`) }); await c.close();
    }
  }
  antes = false;
});

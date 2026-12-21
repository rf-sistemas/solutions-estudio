// Acompanhamento por demanda (D6) no navegador real (Chromium), sem internet, com o exemplo FICTÍCIO.
// Uso: node --test aprovacao-visual/acompanhamento/por-demanda/teste/demandas-e2e.mjs   (SALVAR_IMAGENS=1 grava as telas em ../../saidas/)
// Galaxy Tab (paisagem/retrato) e Dell 2 em 1 (notebook/tablet): toque, teclado, filtros, detalhe, resumo, limite de "esquecida", modo Estúdio.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const PASTA = new URL("../../", import.meta.url).pathname;   // aprovacao-visual/acompanhamento/
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const { chromium } = await import(PW);
const CHROME = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const SAIDAS = join(PASTA, "saidas"); const IMG = process.env.SALVAR_IMAGENS === "1";
const FIC = require("./exemplo-demandas.js");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript" };
const APARELHOS = {
  "galaxy-tab-paisagem": { viewport: { width: 1138, height: 712 }, deviceScaleFactor: 2.25, hasTouch: true, isMobile: true },
  "galaxy-tab-retrato": { viewport: { width: 712, height: 1138 }, deviceScaleFactor: 2.25, hasTouch: true, isMobile: true },
  "dell-notebook": { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5, hasTouch: true },
  "dell-tablet": { viewport: { width: 800, height: 1280 }, deviceScaleFactor: 1.5, hasTouch: true },
};
let srv, url, nav;
before(async () => {
  srv = createServer((req, res) => {
    const p = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^\/+/, "");
    const arq = join(PASTA, p);
    // a prévia real (instantaneo-real.js) nunca é servida no teste: só o exemplo fictício
    if (!arq.startsWith(PASTA) || /instantaneo-real/.test(p) || !existsSync(arq)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": TIPOS[extname(arq)] || "application/octet-stream" }); res.end(readFileSync(arq));
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  url = `http://127.0.0.1:${srv.address().port}/por-demanda/index.html`;
  nav = await chromium.launch(CHROME ? { executablePath: CHROME, args: ["--no-sandbox"] } : {});
  if (IMG) mkdirSync(SAIDAS, { recursive: true });
});
after(async () => { await nav?.close(); srv?.close(); });

async function abrir(ap, q = "?fonte=ficticio") {
  const ctx = await nav.newContext(APARELHOS[ap]);
  const p = await ctx.newPage(); const erros = [];
  p.on("pageerror", (e) => erros.push(e.message)); p.on("console", (m) => m.type() === "error" && !/404/.test(m.text()) && erros.push(m.text()));
  await p.goto(url + q); await p.waitForSelector("[data-dem]");
  return { ctx, p, erros };
}

for (const ap of Object.keys(APARELHOS)) {
  test(`E01 ${ap}: abre com as abertas, sem rolagem horizontal, sem erro, alvos de toque ≥ 44 px`, async () => {
    const { ctx, p, erros } = await abrir(ap);
    assert.equal(await p.$$eval("[data-dem]", (x) => x.length), 9);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const pequenos = await p.$$eval("button, select", (bs) => bs.filter((b) => b.offsetParent && b.getBoundingClientRect().height < 44 && !b.closest("[data-dem]")).map((b) => b.textContent.trim()));
    assert.deepEqual(pequenos, []);
    // nenhum texto de cartão vaza para fora do cartão
    const vaza = await p.$$eval("[data-dem]", (cs) => cs.filter((c) => c.scrollWidth > c.clientWidth + 1).map((c) => c.dataset.dem));
    assert.deepEqual(vaza, []);
    if (IMG) await p.screenshot({ path: join(SAIDAS, `demandas-${ap}.png`) });
    assert.deepEqual(erros, []);
    await ctx.close();
  });
}

test("E02 filtros por sinal mostram só as demandas daquele sinal; ícone + texto (não só cor)", async () => {
  const { ctx, p } = await abrir("galaxy-tab-paisagem");
  const ids = async () => (await p.$$eval("[data-dem]", (x) => x.map((c) => Number(c.dataset.dem)))).sort((a, b) => a - b);
  for (const [f, esperado] of [["esquecida", [105]], ["atrasada", [104, 110]], ["semResponsavel", [103, 105]], ["impedida", [107]], ["aguardandoAprovacao", [106]], ["correcaoPendente", [107]], ["encerradas", [102]]]) {
    await p.tap(`[data-f="${f}"]`);
    assert.deepEqual(await ids(), esperado, f);
    assert.equal(await p.getAttribute(`[data-f="${f}"]`, "aria-pressed"), "true");
  }
  await p.tap('[data-f="todas"]'); assert.equal((await ids()).length, 10);
  const chip = await p.textContent('[data-dem="107"] [data-sinal="impedida"]');
  assert.match(chip, /⛔\s*Impedida/);
  await ctx.close();
});

test("E03 cartão mostra os dez campos; sem percentual na tela", async () => {
  const { ctx, p } = await abrir("dell-notebook");
  const t = await p.textContent('[data-dem="107"]');
  for (const r of ["Responsável", "Início", "Etapa", "Tempo", "Última atualização", "Dependências", "Entregas", "Auditoria", "Aprovação", "Próxima ação"]) assert.ok(t.includes(r), r);
  assert.match(t, /D2\s*atual/); assert.match(t, /não apto/); assert.match(t, /correção pendente/); assert.match(t, /credencial/);
  assert.ok(!/\d\s?%/.test(await p.textContent("#lista")), "sem percentual");
  assert.equal(await p.$$eval('[data-dem="101"] .etapas i.f', (x) => x.length), 3, "etapa 3 de 5 em marcas, não em %");
  await ctx.close();
});

test("E04 detalhe abre por toque e por teclado, Esc fecha e devolve o foco; mostra o histórico de cada campo", async () => {
  const { ctx, p } = await abrir("dell-tablet");
  await p.tap('[data-dem="107"]');
  await p.waitForSelector("#janela.on");
  const t = await p.textContent("#jbox");
  assert.match(t, /Demanda 107/); assert.match(t, /Impedimento atual/); assert.match(t, /NÃO APTO: 2 apontamentos/); assert.match(t, /Regras/);
  await p.keyboard.press("Escape");
  assert.equal(await p.evaluate(() => document.getElementById("janela").classList.contains("on")), false);
  assert.equal(await p.evaluate(() => document.activeElement && document.activeElement.dataset.dem), "107");
  await p.focus('[data-dem="104"]'); await p.keyboard.press("Enter"); await p.waitForSelector("#janela.on");
  assert.match(await p.textContent("#jbox"), /prazo de execução do D1/);
  await ctx.close();
});

test("E05 limite de 'esquecida' configurável e guardado no aparelho", async () => {
  const { ctx, p } = await abrir("galaxy-tab-retrato");
  assert.match(await p.textContent('[data-f="esquecida"]'), /1$/);
  await p.selectOption("#selEsq", "24");
  assert.match(await p.textContent('[data-f="esquecida"]'), /3$/);
  await p.reload(); await p.waitForSelector("[data-dem]");
  assert.equal(await p.inputValue("#selEsq"), "24");
  assert.match(await p.textContent('[data-f="esquecida"]'), /3$/);
  await ctx.close();
});

test("E06 resumo para a Joana: texto e JSON ACOMPANHAMENTO-DEMANDAS/1", async () => {
  const { ctx, p } = await abrir("dell-notebook");
  await p.click("#btResumo"); await p.waitForSelector("#janela.on .resumoTxt");
  const t = await p.textContent(".resumoTxt");
  assert.match(t, /ACOMPANHAMENTO POR DEMANDA/); assert.match(t, /Demanda 109 .*\n.*\n.*\n.*\n\s+Próxima ação: Joana: responder/);
  const j = await p.evaluate(() => window.AcompanhamentoPorDemanda.resumo());
  assert.equal(j.formato, "ACOMPANHAMENTO-DEMANDAS/1"); assert.equal(j.demandas.length, 10);
  await ctx.close();
});

test("E07 no Estúdio: avisa que está pronto e só mostra o que a ponte entrega (nunca fictício)", async () => {
  const ctx = await nav.newContext(APARELHOS["dell-notebook"]); const p = await ctx.newPage();
  const casca = url.replace("/por-demanda/index.html", "/__casca.html");
  await p.route(casca, (r) => r.fulfill({ contentType: "text/html", body: `<!doctype html><iframe id="f" src="/por-demanda/index.html" style="width:1200px;height:760px"></iframe>
    <script>window.msgs=[];addEventListener("message",(e)=>{window.msgs.push(e.data); if(e.data&&e.data.tipo==="acompanhamento:pronto") document.getElementById("f").contentWindow.postMessage({tipo:"acompanhamento:entrada",entrada:window.ENTRADA}, location.origin);});</script>` }));
  await p.addInitScript((e) => { window.ENTRADA = e; }, FIC);
  await p.goto(casca);
  const f = p.frameLocator("#f");
  await f.locator("[data-dem]").first().waitFor();
  assert.deepEqual(await p.evaluate(() => window.msgs.map((m) => m.tipo)), ["acompanhamento:pronto"]);
  assert.equal(await f.locator("#avisoModo .ficticio").count(), 0);
  assert.match(await f.locator("#sub").textContent(), /^Lido em/);
  await ctx.close();
});

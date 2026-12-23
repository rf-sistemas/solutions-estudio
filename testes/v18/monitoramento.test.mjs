// SOL v18 (D7): monitoramento operacional do D6 (6dff85a) dentro do Estúdio, com o index.html deste ramo.
// Galaxy Tab (1280×800 deitado, 800×1280 em pé) e Dell (1366×768, 1920×1080). Sem rede real: fora do modo demonstração, a Central e o REST
// respondem por stubs; sessões manuais (D1/D4) NÃO estão ligadas e têm de aparecer como "pendente", sem nada simulado.
// Uso: node --test --test-concurrency=1 testes/v18/monitoramento.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "../..");
const PW = process.env.PLAYWRIGHT || "/opt/node-tools/node_modules/playwright";
const { chromium } = await import(join(PW, "index.mjs"));
const T = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".json": "application/json" };
const APARELHOS = { "galaxy-tab-deitado": { viewport: { width: 1280, height: 800 }, hasTouch: true }, "galaxy-tab-em-pe": { viewport: { width: 800, height: 1280 }, hasTouch: true },
  "dell-1366": { viewport: { width: 1366, height: 768 } }, "dell-fhd": { viewport: { width: 1920, height: 1080 } } };
let srv, base, nav;
before(async () => {
  srv = createServer(async (q, r) => { let c = decodeURIComponent(new URL(q.url, "http://x").pathname); if (c.endsWith("/")) c += "index.html";
    try { const b = await readFile(join(RAIZ, c)); r.writeHead(200, { "content-type": T[extname(c)] || "application/octet-stream" }); r.end(b); } catch { r.writeHead(404); r.end(); } });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); base = `http://127.0.0.1:${srv.address().port}`;
  nav = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome" });
});
after(async () => { await nav?.close(); srv?.close(); });

const html = () => readFileSync(join(RAIZ, "index.html"), "utf8");
const linhaAcomp = () => html().split("\n").filter((l) => l.includes("acompanhamento-no-estudio.js"));

test("V18-01 index: versão 18; a linha do Acompanhamento é uma só, mantém 5 min e NÃO liga as sessões manuais (D1/D4)", () => {
  const h = html(); assert.match(h, /rf-versao" content="18"/); assert.match(h, /versao: 18, data: "2026-12-21"/);
  const l = linhaAcomp(); assert.equal(l.length, 1); assert.match(l[0], /data-intervalo="300"/);
  assert.doesNotMatch(l[0], /data-sessoes|data-maestro|data-registro/, "fonte do D1/D4 ligada antes de existir");
});

test("V18-02 R-2 do D5: o comentário da v17 cita a Central Hoje 2.3.0 (34d179d) e o D6 57c353b; nenhum resto de 2.1.0 / a1a6271", () => {
  const c = html().split("\n").find((l) => l.startsWith("/* SOL v17"));
  assert.ok(c); assert.match(c, /2\.3\.0/); assert.match(c, /34d179d/); assert.match(c, /57c353b/);
  assert.doesNotMatch(c, /2\.1\.0|a1a6271/);
});

test("V18-03 Central Hoje 2.5.0 (2.4.0 + seções de outros componentes, PIL-03) preservada (30 s) e iniciada pelo Estúdio", () => {
  const js = readFileSync(join(RAIZ, "paineis/estudio-dia.js"), "utf8");
  assert.match(js, /VERSAO = "2\.5\.0"/); assert.match(js, /INTERVALO_MS = 30000/); assert.match(html(), /EstudioDia\.iniciar\(\)/);
});

for (const [nome, ap] of Object.entries(APARELHOS)) {
  test(`V18-04 ${nome}: oito cartões, cinco situações possíveis, sessões manuais "pendente", nada simulado, Resumo para a Joana, área A-1`, async () => {
    const ctx = await nav.newContext(ap); await ctx.route((u) => !u.href.startsWith(base), (rt) => rt.abort());
    const p = await ctx.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message));
    await p.goto(base + "/index.html");
    await p.waitForFunction(() => window.AcompanhamentoNoEstudio && typeof MENU !== "undefined");
    await p.evaluate(() => { document.getElementById("lDemo").click(); });
    await p.waitForFunction(() => document.querySelector('#menuGestao [data-v="acompanhamento"]'));
    // como logado, sem rede: Central e REST vazios por stub (o registro real só vem do D1)
    await p.evaluate(() => { demo = false; window.pts = async () => ({ status: 200, j: { ordens: [], alertas: [], canais: [], agentes: [], tarefas: [], decisoes: [] } }); window.rest = async () => []; });
    await p.evaluate(() => ir("acompanhamento"));
    const f = await (await p.waitForSelector('iframe[src*="acompanhamento/index.html?modo=estudio"]')).contentFrame();
    await f.waitForFunction(() => document.querySelectorAll("#exec .ex").length === 8, null, { timeout: 15000 });
    const r = await f.evaluate(() => {
      const ex = [...document.querySelectorAll("#exec .ex")], txt = document.body.innerText;
      return { n: ex.length, dentro: ex.filter((x) => { const b = x.getBoundingClientRect(); return b.bottom <= innerHeight + 0.5 && b.right <= innerWidth + 0.5; }).length,
        cortados: ex.filter((x) => AcompanhamentoPainel.transborda(x)).length, lateral: document.documentElement.scrollWidth > innerWidth + 1,
        pendente: /Sessões manuais \(D1\/D4\)[\s\S]{0,80}pendente|pendente[\s\S]{0,200}Sessões manuais/i.test(txt), simulado: /Dados fictícios|SIMULAÇÃO/.test(txt),
        trabalhando: /Trabalhando agora/.test(ex.map((x) => x.innerText).join(" ")), resumo: (() => { const b = document.getElementById("btResumo"); const r = b && b.getBoundingClientRect(); return !!(r && r.width >= 40 && r.height >= 40 && /Resumo/.test(b.innerText) && /Joana/.test(b.title)); })() };
    });
    assert.equal(r.n, 8); assert.equal(r.cortados, 0, "texto cortado no cartão"); assert.equal(r.lateral, false, "rolagem lateral");
    if (nome !== "galaxy-tab-em-pe") assert.equal(r.dentro, 8, "os oito cartões não cabem na mesma tela");
    assert.ok(r.pendente, "a fonte de sessões manuais não aparece como pendente"); assert.equal(r.simulado, false, "dado simulado no Estúdio");
    assert.equal(r.trabalhando, false, "sem fonte, ninguém pode aparecer trabalhando");
    assert.ok(r.resumo, "botão Resumo para a Joana visível e com alvo de toque");
    const s = await p.evaluate(() => AcompanhamentoNoEstudio.sessoes);
    assert.deepEqual(s, { leitura: null, gravacao: null, alertaMin: 60 });
    assert.equal(await p.evaluate(() => AcompanhamentoNoEstudio.intervalo()), 300);
    const area = await p.evaluate(() => { const b = document.querySelector("#conteudo > .vista").getBoundingClientRect(); return [b.width, b.height]; });
    assert.ok(area[0] > 600 && area[1] > 400, "A-1: área central da gestão " + area.join("x"));
    assert.deepEqual(erros, []); await ctx.close();
  });
}

test("V18-05 Resumo para a Joana: o quadro entrega o ACOMPANHAMENTO-RESUMO/1 à ponte, sem gravar nada", async () => {
  const ctx = await nav.newContext(APARELHOS["galaxy-tab-deitado"]); await ctx.route((u) => !u.href.startsWith(base), (rt) => rt.abort());
  const p = await ctx.newPage(), escritas = []; p.on("request", (q) => { if (q.method() !== "GET") escritas.push(q.method() + " " + q.url()); });
  await p.goto(base + "/index.html"); await p.waitForFunction(() => window.AcompanhamentoNoEstudio && typeof MENU !== "undefined");
  await p.evaluate(() => document.getElementById("lDemo").click());
  await p.evaluate(() => { demo = false; window.pts = async () => ({ status: 200, j: {} }); window.rest = async () => []; ir("acompanhamento"); });
  const f = await (await p.waitForSelector('iframe[src*="acompanhamento/index.html?modo=estudio"]')).contentFrame();
  await f.waitForFunction(() => document.querySelectorAll("#exec .ex").length === 8);
  await f.click("#btResumo"); await f.waitForFunction(() => /Resumo para a Joana/.test((document.getElementById("jbox") || {}).innerText || ""));
  const r = await f.evaluate(() => AcompanhamentoPainel.resumo());
  assert.ok(r, "resumo vazio");
  assert.match(JSON.stringify(r), /ACOMPANHAMENTO-RESUMO\/1/);
  assert.deepEqual(escritas, [], "nada pode ser gravado");
  await ctx.close();
});

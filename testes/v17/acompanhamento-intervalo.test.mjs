// SOL v17 (D7): o painel D1–D8 do D6 atualiza a cada 5 min por padrão (data-intervalo="300" na linha do index) e a pessoa pode
// trocar; a Central Hoje do D5 segue em 30 s. Roda no modo demonstração, em navegador real, com o index.html deste ramo.
// Uso: node --test testes/v17/acompanhamento-intervalo.test.mjs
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
let srv, base, nav;
before(async () => {
  srv = createServer(async (q, r) => { let c = decodeURIComponent(new URL(q.url, "http://x").pathname); if (c.endsWith("/")) c += "index.html";
    try { const b = await readFile(join(RAIZ, c)); r.writeHead(200, { "content-type": T[extname(c)] || "application/octet-stream" }); r.end(b); } catch { r.writeHead(404); r.end(); } });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); base = `http://127.0.0.1:${srv.address().port}`;
  nav = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome" });
});
after(async () => { await nav?.close(); srv?.close(); });

async function abrir(ctx) {
  const p = await ctx.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message));
  // v18: o index.html do ramo (a prévia gerada troca o quadro pelo exemplo fictício do D6, que não tem atualização automática)
  await p.goto(base + "/index.html");
  await p.waitForFunction(() => window.AcompanhamentoNoEstudio && typeof MENU !== "undefined");
  await p.evaluate(() => document.getElementById("lDemo").click());
  await p.waitForFunction(() => document.querySelector('#menuGestao [data-v="acompanhamento"]'));
  await p.evaluate(() => ir("acompanhamento"));
  const f = await (await p.waitForSelector('iframe[src*="acompanhamento/index.html"]')).contentFrame();
  await f.waitForSelector("#selIntervalo");
  // como logado: fora do modo demonstração, com a Central e o REST respondendo vazio (nenhuma rede real)
  await p.evaluate(() => { demo = false; window.pts = async () => ({ status: 200, j: {} }); window.rest = async () => []; return AcompanhamentoNoEstudio.ler(); });
  await f.waitForFunction(() => !document.getElementById("selIntervalo").disabled);
  return { p, f, erros };
}

test("V17-A1 linha do index: data-intervalo=\"300\" no Acompanhamento e nenhum intervalo próprio na Central Hoje", () => {
  const html = readFileSync(join(RAIZ, "index.html"), "utf8");
  const linhas = html.split("\n").filter((l) => l.includes("acompanhamento-no-estudio.js"));
  assert.equal(linhas.length, 1); assert.match(linhas[0], /data-intervalo="300"/);
  assert.match(html, /EstudioDia\.iniciar\(\)/, "a Central Hoje inicia com o padrão do D5");
  assert.match(readFileSync(join(RAIZ, "paineis/estudio-dia.js"), "utf8"), /INTERVALO_MS = 30000/, "Central Hoje: 30 s");
});

test("V17-A2 padrão de 5 min, a pessoa troca e a escolha fica no aparelho", async () => {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
  await ctx.route((u) => !u.href.startsWith(base), (rt) => rt.abort());
  let { p, f, erros } = await abrir(ctx);
  assert.equal(await p.evaluate(() => AcompanhamentoNoEstudio.intervalo()), 300);
  assert.equal(await f.inputValue("#selIntervalo"), "300", "o seletor mostra 5 min");
  await f.selectOption("#selIntervalo", "900");
  await p.waitForFunction(() => AcompanhamentoNoEstudio.intervalo() === 900);
  assert.deepEqual(erros, []); await p.close();
  ({ p, f, erros } = await abrir(ctx));
  await p.waitForFunction(() => AcompanhamentoNoEstudio.intervalo() === 900);
  assert.equal(await f.inputValue("#selIntervalo"), "900", "a escolha da pessoa vale ao voltar");
  assert.deepEqual(erros, []); await ctx.close();
});

// Prévia do botão Pendente/Concluído no Chromium, aberta do disco (file://), sem servidor.
// Uso: node --test previa-alternar/testes/alternar.test.mjs        (SALVAR_IMAGENS=1 grava as telas em ../saidas/)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";

const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const { chromium } = PW ? await import(PW) : createRequire(import.meta.url)("playwright");
const ARQ = new URL("../index.html", import.meta.url);
const HTML = readFileSync(ARQ, "utf8");
const TELAS = { computador: { width: 1280, height: 800 }, tablet: { width: 712, height: 1138 }, celular: { width: 360, height: 740 } };
const PENDENTE = ["Pendente", "Marcar como concluído"], CONCLUIDO = ["Concluído", "Voltar para pendente"];
let nav;
before(async () => { nav = await chromium.launch(); });
after(() => nav?.close());

async function abrir(t, viewport = TELAS.computador) {
  const pg = await nav.newPage({ viewport, deviceScaleFactor: 2 });
  t.after(() => pg.close());
  pg.erros = []; pg.pedidos = [];
  pg.on("pageerror", (e) => pg.erros.push(e.message));
  pg.on("console", (m) => m.type() === "error" && pg.erros.push(m.text()));
  pg.on("request", (r) => pg.pedidos.push(r.url()));
  await pg.goto(ARQ.href);
  return pg;
}
const ler = async (alvo) => [await alvo.locator("#estado").textContent(), await alvo.locator("#alternar").textContent()];

test("começa pendente e alterna a cada clique, ida e volta", async (t) => {
  const pg = await abrir(t);
  assert.deepEqual(await ler(pg), PENDENTE);
  for (const esperado of [CONCLUIDO, PENDENTE, CONCLUIDO, PENDENTE]) {
    await pg.click("#alternar");
    assert.deepEqual(await ler(pg), esperado);
  }
  assert.deepEqual(pg.erros, []);
});

test("nada é gravado: recarregar volta para pendente", async (t) => {
  const pg = await abrir(t);
  await pg.click("#alternar");
  assert.deepEqual(await ler(pg), CONCLUIDO);
  await pg.reload();
  assert.deepEqual(await ler(pg), PENDENTE);
});

test("funciona pelo teclado (Enter e espaço), e o estado é anunciado", async (t) => {
  const pg = await abrir(t);
  await pg.keyboard.press("Tab");
  assert.equal(await pg.evaluate(() => document.activeElement.id), "alternar");
  await pg.keyboard.press("Enter");
  assert.equal(await pg.getByRole("status").textContent(), "Concluído");
  await pg.keyboard.press("Space");
  assert.equal(await pg.getByRole("status").textContent(), "Pendente");
});

test("funciona isolada, como a aba Prévia do Estúdio abre (sandbox=allow-scripts)", async (t) => {
  const pg = await nav.newPage(); t.after(() => pg.close());
  await pg.setContent('<iframe sandbox="allow-scripts" width="900" height="600"></iframe>');
  await pg.evaluate((h) => { document.querySelector("iframe").srcdoc = h; }, HTML);
  const quadro = pg.frameLocator("iframe");
  await quadro.locator("#alternar").click();
  assert.deepEqual(await ler(quadro), CONCLUIDO);
});

test("independente: só o próprio arquivo é carregado, e a rede fica bloqueada", async (t) => {
  const pg = await abrir(t);
  await pg.click("#alternar");
  assert.deepEqual(pg.pedidos.filter((u) => !u.startsWith("data:")), [ARQ.href]);
  assert.deepEqual(pg.erros, []);
  assert.equal(await pg.evaluate(() => fetch("https://exemplo.invalid/").then(() => "saiu", () => "bloqueado")), "bloqueado");
  assert.ok(pg.erros.some((e) => /Content Security Policy/.test(e)), "quem bloqueia é a política da página");
  assert.doesNotMatch(HTML, /https?:\/\/|localStorage|sessionStorage|indexedDB|document\.cookie/);
});

test("dados fictícios: aviso visível, sem código real nem e-mail", async (t) => {
  const pg = await abrir(t);
  assert.ok(await pg.getByText("Todos os dados são fictícios").isVisible());
  assert.doesNotMatch(HTML, /(ORD|TSK|DEM)-20\d{6}/);
  assert.doesNotMatch(HTML, /[\w.]+@[\w-]+\.\w+/);
});

for (const [nome, vp] of Object.entries(TELAS)) test(`${nome} (${vp.width}×${vp.height}): sem rolagem lateral, botão de 44 px ou mais nos dois estados`, async (t) => {
  const pg = await abrir(t, vp);
  for (const e of ["pendente", "concluido"]) {
    if (e === "concluido") await pg.click("#alternar");
    const m = await pg.evaluate(() => ({ sobra: document.documentElement.scrollWidth - innerWidth, altura: document.querySelector("#alternar").getBoundingClientRect().height }));
    assert.ok(m.sobra <= 0, `sobra ${m.sobra}px em ${e}`);
    assert.ok(m.altura >= 44);
    if (process.env.SALVAR_IMAGENS === "1") await pg.screenshot({ path: new URL(`../saidas/${nome}-${e}.png`, import.meta.url).pathname });
  }
});

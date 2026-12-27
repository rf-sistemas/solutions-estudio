// Testes no navegador da prévia do semáforo (laboratório). Uso: node --test laboratorio/semaforo/teste/semaforo.test.cjs
// O relógio é simulado (page.clock): o ciclo automático é conferido sem esperar o tempo real.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const URL_PREVIA = pathToFileURL(path.join(__dirname, "..", "index.html")).href;
let navegador;
before(async () => { navegador = await chromium.launch(); });
after(async () => { await navegador?.close(); });

async function comPagina(fn, opcoes = {}) {
  const contexto = await navegador.newContext(opcoes);
  try {
    const p = await contexto.newPage();
    const erros = [], externos = [];
    p.on("pageerror", (e) => erros.push(e.message));
    p.on("console", (m) => { if (m.type() === "error") erros.push(m.text()); });
    p.on("request", (r) => { if (!/^(file|data):/.test(r.url())) externos.push(r.url()); });
    await p.clock.install({ time: 0 });
    await p.goto(URL_PREVIA);
    await p.clock.pauseAt(1000);
    await fn(p);
    assert.deepEqual(erros, [], "sem erro no console");
    assert.deepEqual(externos, [], "sem acesso à rede");
  } finally { await contexto.close(); }
}
async function confere(p, cor, texto) {
  const acesas = await p.locator('.luz[aria-pressed="true"]').evaluateAll((l) => l.map((b) => b.dataset.cor));
  assert.deepEqual(acesas, [cor], "só uma luz acesa");
  assert.equal(await p.locator("#estado").textContent(), texto);
}
const VERMELHO = ["vermelho", "Vermelho: pare"], VERDE = ["verde", "Verde: siga"], AMARELO = ["amarelo", "Amarelo: atenção"];

test("abre no vermelho e parado", () => comPagina(async (p) => {
  await confere(p, ...VERMELHO);
  await p.clock.runFor(20000);
  await confere(p, ...VERMELHO);
}));
test("cada luz acende ao ser tocada", () => comPagina(async (p) => {
  for (const [cor, texto] of [AMARELO, VERDE, VERMELHO]) { await p.click("#luz-" + cor); await confere(p, cor, texto); }
}));
test("próxima luz segue vermelho, verde, amarelo, vermelho", () => comPagina(async (p) => {
  for (const c of [VERDE, AMARELO, VERMELHO]) { await p.click("#proxima"); await confere(p, ...c); }
}));
test("automático respeita os tempos e para ao ser desligado", () => comPagina(async (p) => {
  await p.click("#automatico");
  assert.equal(await p.locator("#automatico").textContent(), "Desligar automático");
  await p.clock.runFor(3999); await confere(p, ...VERMELHO);
  await p.clock.runFor(1); await confere(p, ...VERDE);
  await p.clock.runFor(4000); await confere(p, ...AMARELO);
  await p.clock.runFor(1500); await confere(p, ...VERMELHO);
  await p.click("#automatico");
  await p.clock.runFor(20000); await confere(p, ...VERMELHO);
}));
test("tocar numa luz desliga o automático", () => comPagina(async (p) => {
  await p.click("#automatico"); await p.click("#luz-verde");
  assert.equal(await p.locator("#automatico").textContent(), "Ligar automático");
  await p.clock.runFor(20000); await confere(p, ...VERDE);
}));
test("funciona só com o teclado", () => comPagina(async (p) => {
  await p.keyboard.press("Tab"); await p.keyboard.press("Tab"); await p.keyboard.press("Enter");
  await confere(p, ...AMARELO);
  await p.keyboard.press("Tab"); await p.keyboard.press("Space");
  await confere(p, ...VERDE);
}));
test("cabe em celular estreito, sem rolagem lateral", () => comPagina(async (p) => {
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}, { viewport: { width: 320, height: 640 } }));

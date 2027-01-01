// Contador no Chromium de verdade. Uso: bash contador-exemplo/testes/rodar.sh
// PAGINA=<html> testa outra cópia (usado pelos defeitos plantados); IMAGENS=1 grava capturas em evidencias/.
import { test, before, after } from "node:test"; import assert from "node:assert/strict"; import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || "playwright");
const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), ".."), URL_PAGINA = pathToFileURL(process.env.PAGINA || join(RAIZ, "index.html")).href;
let nav;
before(async () => { nav = await chromium.launch(); });
after(async () => { await nav?.close(); });

async function abrir(opcoes = {}) {
  const c = await nav.newContext({ viewport: { width: 1280, height: 800 }, ...opcoes }), p = await c.newPage(); p.setDefaultTimeout(5000);
  p.erros = []; p.pedidos = []; p.on("pageerror", (e) => p.erros.push(e.message)); p.on("console", (m) => m.type() === "error" && p.erros.push(m.text())); p.on("request", (q) => p.pedidos.push(q.url()));
  await p.goto(URL_PAGINA); return p;
}
const botao = (p, nome) => p.getByRole("button", { name: nome, exact: true });
const numero = (p) => p.getByRole("status").innerText();

test("C-01 abre em 0, com só dois botões: Somar e Zerar", async () => {
  const p = await abrir(); assert.equal(await numero(p), "0"); assert.deepEqual(await p.getByRole("button").allInnerTexts(), ["Somar", "Zerar"]);
});
test("C-02 cada toque em Somar aumenta exatamente 1", async () => {
  const p = await abrir(); for (let i = 1; i <= 12; i++) { await botao(p, "Somar").click(); assert.equal(await numero(p), String(i)); }
});
test("C-03 Zerar volta a 0, repetir não muda e a soma recomeça do 1", async () => {
  const p = await abrir(); for (let i = 0; i < 3; i++) await botao(p, "Somar").click();
  await botao(p, "Zerar").click(); assert.equal(await numero(p), "0"); await botao(p, "Zerar").click(); assert.equal(await numero(p), "0");
  await botao(p, "Somar").click(); assert.equal(await numero(p), "1");
});
test("C-04 cliques rápidos não se perdem", async () => {
  const p = await abrir(); await botao(p, "Somar").click({ clickCount: 50 }); assert.equal(await numero(p), "50");
});
test("C-05 funciona pelo teclado: Tab, Enter e Espaço", async () => {
  const p = await abrir(); await p.keyboard.press("Tab"); await p.keyboard.press("Enter"); await p.keyboard.press("Space"); assert.equal(await numero(p), "2");
  await p.keyboard.press("Tab"); await p.keyboard.press("Enter"); assert.equal(await numero(p), "0");
});
for (const [nome, width, height] of [["computador", 1280, 800], ["celular", 360, 740], ["celular-deitado", 740, 360], ["estreito", 320, 568]])
  test(`C-06 ${nome} (${width}x${height}): número no meio, tudo visível com 5 algarismos, botões para o dedo`, async () => {
    const p = await abrir({ viewport: { width, height }, hasTouch: true, deviceScaleFactor: 2 });
    for (let i = 0; i < 7; i++) await botao(p, "Somar").tap(); assert.equal(await numero(p), "7");
    if (process.env.IMAGENS) await p.screenshot({ path: join(RAIZ, "evidencias", nome + ".png") });
    await p.evaluate(() => { for (let i = 7; i < 12345; i++) document.getElementById("somar").click(); }); assert.equal(await numero(p), "12345");
    const m = await p.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.getElementById("numero")); const q = (x) => { const b = x.getBoundingClientRect(); return { x: b.left, y: b.top, d: b.right, f: b.bottom, w: b.width, h: b.height }; };
      return { n: q(r), c: q(document.querySelector("main")), b: [...document.querySelectorAll("button")].map(q), rola: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight }; });
    assert.ok(Math.abs((m.n.x + m.n.d) / 2 - width / 2) < 2, "número centrado na horizontal"); assert.ok(Math.abs((m.c.y + m.c.f) / 2 - height / 2) < 2, "conjunto centrado na vertical");
    assert.equal(m.rola, false, "não precisa rolar"); for (const c of [m.n, ...m.b]) assert.ok(c.x >= 0 && c.y >= 0 && c.d <= width && c.f <= height, "dentro da tela");
    for (const b of m.b) assert.ok(b.w >= 48 && b.h >= 48 && b.y >= m.n.f - 1, "botão grande, abaixo do número");
  });
test("C-07 recarregar volta a 0; nada é guardado, nenhum erro e nenhum acesso à rede", async () => {
  const p = await abrir(); await botao(p, "Somar").click(); await p.reload(); assert.equal(await numero(p), "0");
  assert.equal(await p.evaluate(() => localStorage.length + sessionStorage.length), 0); assert.deepEqual(p.erros, []); assert.deepEqual([...new Set(p.pedidos)], [URL_PAGINA]);
});

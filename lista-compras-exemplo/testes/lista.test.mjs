// Lista de compras no Chromium de verdade. Uso: bash lista-compras-exemplo/testes/rodar.sh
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
const campo = (p) => p.getByRole("textbox", { name: "O que comprar" }), botao = (p) => p.getByRole("button", { name: "Adicionar", exact: true });
const por = async (p, ...nomes) => { for (const n of nomes) { await campo(p).fill(n); await botao(p).click(); } };
const itens = (p) => p.getByRole("listitem").allInnerTexts();
const marca = (p, nome) => p.getByRole("checkbox", { name: nome, exact: true });
const riscados = (p) => p.locator("li span").evaluateAll((s) => s.filter((x) => getComputedStyle(x).textDecorationLine === "line-through").map((x) => x.textContent));

test("L-01 abre vazia, com um campo e só o botão Adicionar", async () => {
  const p = await abrir(); assert.deepEqual(await itens(p), []); assert.equal(await p.getByRole("textbox").count(), 1); assert.equal(await campo(p).inputValue(), ""); assert.deepEqual(await p.getByRole("button").allInnerTexts(), ["Adicionar"]);
});
test("L-02 Adicionar põe no fim da lista, sem riscar, limpa o campo e deixa pronto para o próximo", async () => {
  const p = await abrir(); await por(p, "Arroz", "Feijão"); assert.deepEqual(await itens(p), ["Arroz", "Feijão"]); assert.deepEqual(await riscados(p), []);
  assert.equal(await campo(p).inputValue(), ""); await p.keyboard.type("Café"); await botao(p).click(); assert.deepEqual(await itens(p), ["Arroz", "Feijão", "Café"]);
});
test("L-03 campo vazio ou só com espaços não cria item; espaços das pontas saem", async () => {
  const p = await abrir(); await por(p, "", "   ", "  Leite  "); assert.deepEqual(await p.locator("li span").evaluateAll((s) => s.map((x) => x.textContent)), ["Leite"]);
});
test("L-04 tocar no item risca só ele; tocar de novo desfaz", async () => {
  const p = await abrir(); await por(p, "Arroz", "Feijão", "Café"); await p.getByText("Feijão").click(); assert.deepEqual(await riscados(p), ["Feijão"]); assert.equal(await marca(p, "Feijão").isChecked(), true);
  await marca(p, "Café").click(); assert.deepEqual(await riscados(p), ["Feijão", "Café"]); await p.getByText("Feijão").click(); assert.deepEqual(await riscados(p), ["Café"]); assert.deepEqual(await itens(p), ["Arroz", "Feijão", "Café"]);
});
test("L-05 adicionar depois não mexe no que já está riscado; nomes repetidos são itens separados", async () => {
  const p = await abrir(); await por(p, "Pão"); await p.getByText("Pão").click(); await por(p, "Pão"); assert.deepEqual(await itens(p), ["Pão", "Pão"]); assert.deepEqual(await riscados(p), ["Pão"]); assert.equal(await p.getByRole("checkbox").first().isChecked(), true);
});
test("L-06 funciona pelo teclado: Enter adiciona, Tab e Espaço riscam", async () => {
  const p = await abrir(); await p.keyboard.press("Tab"); await p.keyboard.type("Ovos"); await p.keyboard.press("Enter"); assert.deepEqual(await itens(p), ["Ovos"]);
  await p.keyboard.press("Tab"); await p.keyboard.press("Tab"); await p.keyboard.press("Space"); assert.deepEqual(await riscados(p), ["Ovos"]);
});
test("L-07 o que se escreve aparece como texto, nunca vira código da página", async () => {
  const p = await abrir(), mau = '<img src=x onerror="document.title=1"><b>Sal</b>'; await por(p, mau); assert.deepEqual(await itens(p), [mau]); assert.equal(await p.locator("li img, li b").count(), 0); assert.equal(await p.title(), "Lista de compras");
});
for (const [nome, width, height] of [["computador", 1280, 800], ["celular", 360, 740], ["celular-deitado", 740, 360], ["estreito", 320, 568]])
  test(`L-08 ${nome} (${width}x${height}): nada sai pelos lados, alvos para o dedo e item novo à vista`, async () => {
    const p = await abrir({ viewport: { width, height }, hasTouch: true, deviceScaleFactor: 2 }); await por(p, "Arroz", "Feijão", "Café", "Leite"); await p.getByText("Feijão").tap(); await p.getByText("Leite").tap(); assert.deepEqual(await riscados(p), ["Feijão", "Leite"]);
    if (process.env.IMAGENS) await p.screenshot({ path: join(RAIZ, "evidencias", nome + ".png") });
    await por(p, "Sabão em pó ".repeat(12).trim(), "x".repeat(150));
    const m = await p.evaluate(() => ({ rola: document.documentElement.scrollWidth > innerWidth, alvos: [...document.querySelectorAll("#item,button,label")].map((x) => { const b = x.getBoundingClientRect(); return [b.left, b.right, b.width, b.height]; }), textos: [...document.querySelectorAll("li span")].every((x) => x.scrollWidth <= x.clientWidth || x.getBoundingClientRect().right <= innerWidth) }));
    assert.equal(m.rola, false, "não rola para o lado"); assert.ok(m.textos, "texto longo quebra linha"); for (const [e, d, w, h] of m.alvos) assert.ok(e >= 0 && d <= width && w >= 48 && h >= 48, "alvo inteiro e grande");
    for (let i = 1; i <= 20; i++) { await campo(p).fill("Item " + i); await p.keyboard.press("Enter"); }
    const u = await p.getByRole("listitem").last().evaluate((x) => { const b = x.getBoundingClientRect(); return [b.top, b.bottom, innerHeight]; }); assert.ok(u[0] >= 0 && u[1] <= u[2] + 1, "item novo à vista");
  });
test("L-09 recarregar esvazia; nada é guardado, nenhum erro e nenhum acesso à rede", async () => {
  const p = await abrir(); await por(p, "Arroz"); await p.reload(); assert.deepEqual(await itens(p), []);
  assert.equal(await p.evaluate(() => localStorage.length + sessionStorage.length), 0); assert.deepEqual(p.erros, []); assert.deepEqual([...new Set(p.pedidos)], [URL_PAGINA]);
});

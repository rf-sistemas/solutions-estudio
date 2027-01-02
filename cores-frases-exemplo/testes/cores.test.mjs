// Página no Chromium de verdade, com o relógio controlado. Uso: bash cores-frases-exemplo/testes/rodar.sh
// PAGINA=<html> testa outra cópia (usado pelos defeitos plantados); IMAGENS=1 grava capturas em evidencias/.
import { test, before, after } from "node:test"; import assert from "node:assert/strict"; import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || "playwright");
const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), ".."), URL_PAGINA = pathToFileURL(process.env.PAGINA || join(RAIZ, "index.html")).href;
let nav;
before(async () => { nav = await chromium.launch(); });
after(async () => { await nav?.close(); });

async function abrir(opcoes = {}) {
  const c = await nav.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce", ...opcoes }), p = await c.newPage(); p.setDefaultTimeout(5000);
  p.erros = []; p.pedidos = []; p.on("pageerror", (e) => p.erros.push(e.message)); p.on("console", (m) => m.type() === "error" && p.erros.push(m.text())); p.on("request", (q) => p.pedidos.push(q.url()));
  const em = new Date("2027-01-02T10:00:00Z"); await p.clock.install({ time: em }); await p.clock.pauseAt(em);
  await p.goto(URL_PAGINA); return p;
}
const ver = (p) => p.evaluate(() => ({ cor: getComputedStyle(document.body).backgroundColor, nome: document.getElementById("nome").innerText, frase: document.getElementById("frase").innerText, feitos: document.querySelectorAll("#passos .feito").length }));
const botao = (p, name) => p.getByRole("button", { name, exact: true });
// contraste WCAG do texto branco sobre a cor
const contraste = (cor) => { const [r, g, b] = cor.match(/\d+/g).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05); };

test("C-01 muda exatamente a cada 5 segundos, 7 vezes, e para", async () => {
  const p = await abrir(); let antes = await ver(p); assert.equal(antes.feitos, 0);
  for (let i = 1; i <= 7; i++) {
    await p.clock.runFor(4999); assert.deepEqual(await ver(p), antes, `antes da mudança ${i} nada muda`);
    await p.clock.runFor(1); const agora = await ver(p); assert.equal(agora.feitos, i); assert.notEqual(agora.cor, antes.cor); antes = agora;
  }
  await p.clock.runFor(60000); assert.deepEqual(await ver(p), antes, "depois da sétima, fica parada");
});
test("C-02 cada mudança traz cor, nome e frase próprios, com texto legível", async () => {
  const p = await abrir(), v = [await ver(p)]; for (let i = 0; i < 7; i++) { await p.clock.runFor(5000); v.push(await ver(p)); }
  for (const k of ["cor", "nome", "frase"]) assert.equal(new Set(v.map((x) => x[k])).size, 8, `${k} não se repete`);
  for (const x of v) { assert.ok(x.nome.trim() && x.frase.trim().length > 15); assert.ok(contraste(x.cor) >= 4.5, `contraste em ${x.cor}`); }
});
test("C-03 pausar segura a tela e continuar usa só o tempo que faltava", async () => {
  const p = await abrir(); await p.clock.runFor(8000); const antes = await ver(p); await botao(p, "Pausar").click();
  await p.clock.runFor(60000); assert.deepEqual(await ver(p), antes); await botao(p, "Continuar").click();
  await p.clock.runFor(1999); assert.equal((await ver(p)).feitos, 1); await p.clock.runFor(1); assert.equal((await ver(p)).feitos, 2); assert.equal(await botao(p, "Pausar").count(), 1);
});
test("C-04 recomeçar no meio, pausado e no fim: volta ao início com um relógio só", async () => {
  const p = await abrir(), inicio = await ver(p);
  for (const [ms, pausa] of [[13000, false], [7000, true], [35000, false]]) {
    await p.clock.runFor(ms); if (pausa) await botao(p, "Pausar").click();
    await botao(p, "Recomeçar").click(); assert.deepEqual(await ver(p), inicio); assert.equal(await botao(p, "Pausar").count(), 1);
    await p.clock.runFor(4999); assert.deepEqual(await ver(p), inicio); await p.clock.runFor(1); assert.equal((await ver(p)).feitos, 1);
    await botao(p, "Recomeçar").click();
  }
});
test("C-05 teclado e leitor de tela: botões, aviso da mudança e foco que não se perde no fim", async () => {
  const p = await abrir(); await p.keyboard.press("Tab"); await p.keyboard.press("Enter"); assert.equal(await botao(p, "Continuar").count(), 1);
  await p.keyboard.press("Space"); assert.equal(await p.locator("main").getAttribute("aria-live"), "polite");
  await p.clock.runFor(10000); assert.equal(await p.getByRole("img", { name: "2 de 7 mudanças", exact: true }).count(), 1);
  await p.clock.runFor(25000); assert.equal(await botao(p, "Pausar").count(), 0); assert.equal(await p.evaluate(() => document.activeElement.id), "recomecar");
});
for (const [nome, width, height] of [["computador", 1280, 800], ["celular", 360, 740], ["celular-deitado", 740, 360], ["estreito", 320, 568]])
  test(`C-06 ${nome} (${width}x${height}): tudo cabe nas 8 telas, sem rolar`, async () => {
    const p = await abrir({ viewport: { width, height }, deviceScaleFactor: 2 });
    for (let i = 0; i <= 7; i++) {
      if (i) await p.clock.runFor(5000);
      const m = await p.evaluate(() => ({ rola: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight, fora: [...document.querySelectorAll("#nome,#frase,#passos,button:not([hidden])")].filter((e) => { const b = e.getBoundingClientRect(); return b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight || e.scrollWidth > e.clientWidth + 1; }).map((e) => e.id) }));
      assert.deepEqual(m, { rola: false, fora: [] }, `tela ${i}`);
      if (process.env.IMAGENS && (i === 3 || (nome === "computador" && (i === 0 || i === 7)))) await p.screenshot({ path: join(RAIZ, "evidencias", nome + (i === 3 ? "" : i ? "-fim" : "-inicio") + ".png") });
    }
  });
test("C-07 nenhum erro, nada guardado e nenhum acesso à rede", async () => {
  const p = await abrir(); await p.clock.runFor(40000);
  assert.equal(await p.evaluate(() => localStorage.length + sessionStorage.length), 0); assert.deepEqual(p.erros, []); assert.deepEqual([...new Set(p.pedidos)], [URL_PAGINA]);
});

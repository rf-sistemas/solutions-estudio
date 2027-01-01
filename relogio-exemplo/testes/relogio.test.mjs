// Relógio no Chromium de verdade, com a hora controlada. Uso: bash relogio-exemplo/testes/rodar.sh
// PAGINA=<html> testa outra cópia (usado pelos defeitos plantados); IMAGENS=1 grava capturas em evidencias/.
import { test, before, after } from "node:test"; import assert from "node:assert/strict"; import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || "playwright");
const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), ".."), URL_PAGINA = pathToFileURL(process.env.PAGINA || join(RAIZ, "index.html")).href;
const VERMELHO = "rgb(216, 30, 30)", VERDE_CANA = "rgb(155, 197, 61)", AZUL = "rgb(13, 75, 209)", BRANCO = "rgb(255, 255, 255)";
let nav;
before(async () => { nav = await chromium.launch(); });
after(async () => { await nav?.close(); });

// hora da Bahia (UTC-3), para provar que vale a hora local do aparelho
async function abrir(hora, opcoes = {}) {
  const c = await nav.newContext({ viewport: { width: 800, height: 800 }, timezoneId: "America/Bahia", ...opcoes }), p = await c.newPage(); p.setDefaultTimeout(5000);
  p.erros = []; p.pedidos = []; p.on("pageerror", (e) => p.erros.push(e.message)); p.on("console", (m) => m.type() === "error" && p.erros.push(m.text())); p.on("request", (q) => p.pedidos.push(q.url()));
  const em = new Date(`2027-01-01T${hora}-03:00`); await p.clock.install({ time: em }); await p.clock.pauseAt(em);
  await p.goto(URL_PAGINA); return p;
}
// peça desenhada de fato no ponto (ângulo em graus a partir do 12, raio em unidades do desenho)
const noPonto = (p, angulo, raio) => p.evaluate(([a, r]) => {
  const q = document.getElementById("relogio").getBoundingClientRect(), k = q.width / 400, t = a * Math.PI / 180;
  const e = document.elementFromPoint(q.left + q.width / 2 + r * k * Math.sin(t), q.top + q.height / 2 - r * k * Math.cos(t)); return e.id || e.parentNode.id;
}, [angulo, raio]);
const cor = (p, id) => p.evaluate((i) => getComputedStyle(document.getElementById(i)).fill, id);
const angulo = (p, id) => p.evaluate((i) => { const m = document.getElementById(i).transform.baseVal.consolidate().matrix; return (Math.atan2(m.b, m.a) * 180 / Math.PI + 360) % 360; }, id);
const perto = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} deveria ser ${b}`);

test("R-01 cores pedidas: horas vermelho, minutos verde cana, centro branco e azul", async () => {
  const p = await abrir("10:10:00");
  assert.equal(await cor(p, "horas"), VERMELHO); assert.equal(await cor(p, "minutos"), VERDE_CANA);
  assert.equal(await noPonto(p, 0, 0), "centro-branco"); assert.equal(await cor(p, "centro-branco"), BRANCO);
  for (const a of [0, 90, 180, 270]) assert.equal(await noPonto(p, a, 15), "centro-azul"); assert.equal(await cor(p, "centro-azul"), AZUL);
  assert.equal(await cor(p, "mostrador"), BRANCO);
});
for (const [hora, h, m] of [["03:00:00", 90, 0], ["06:30:00", 195, 180], ["09:45:00", 292.5, 270], ["15:20:00", 100, 120], ["00:10:00", 5, 60], ["23:59:00", 359.5, 354], ["12:00:30", 0.25, 3]])
  test(`R-02 ${hora}: cada ponteiro aponta para o lugar certo`, async () => {
    const p = await abrir(hora); perto(await angulo(p, "horas"), h); perto(await angulo(p, "minutos"), m);
    assert.equal(await noPonto(p, m, 120), "minutos"); assert.notEqual(await noPonto(p, m, 132), "minutos", "não cobre o número"); if (Math.abs(h - m) > 10) assert.equal(await noPonto(p, h, 80), "horas");
    assert.notEqual(await noPonto(p, h + (Math.abs(h - m) > 10 ? 0 : 20), 105), "horas", "o das horas é o mais curto");
  });
test("R-03 anda sozinho: um segundo, um minuto e a virada do meio-dia", async () => {
  const p = await abrir("11:58:59"); await p.clock.runFor(1000); perto(await angulo(p, "minutos"), 354); perto(await angulo(p, "horas"), 359.5);
  await p.clock.runFor(60000); perto(await angulo(p, "minutos"), 0); perto(await angulo(p, "horas"), 0);
});
test("R-04 mostrador: números de 1 a 12 no lugar, 60 marcas, 12 delas de hora", async () => {
  const p = await abrir("10:10:00"), n = await p.evaluate(() => { const q = document.getElementById("relogio").getBoundingClientRect(); return [...document.querySelectorAll("#numeros text")].map((t) => { const b = t.getBoundingClientRect(); return [t.textContent, (Math.atan2(b.left + b.width / 2 - q.left - q.width / 2, q.top + q.height / 2 - b.top - b.height / 2) * 180 / Math.PI + 360) % 360]; }); });
  assert.deepEqual(n.map(([t]) => t), ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]);
  for (const [t, a] of n) { const d = Math.abs(a - Number(t) % 12 * 30); assert.ok(Math.min(d, 360 - d) < 2, `${t} em ${a}`); }
  assert.equal(await p.locator("#marcas line").count(), 60); assert.equal(await p.locator("#marcas .hora").count(), 12);
});
for (const [nome, width, height] of [["computador", 1280, 800], ["celular", 360, 740], ["celular-deitado", 740, 360], ["estreito", 320, 568]])
  test(`R-05 ${nome} (${width}x${height}): relógio redondo, inteiro e no meio da tela`, async () => {
    const p = await abrir("10:10:00", { viewport: { width, height }, deviceScaleFactor: 2 });
    if (process.env.IMAGENS) await p.screenshot({ path: join(RAIZ, "evidencias", nome + ".png") });
    const m = await p.evaluate(() => { const b = document.getElementById("mostrador").getBoundingClientRect(); return { x: b.left, y: b.top, d: b.right, f: b.bottom, w: b.width, h: b.height, rola: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight }; });
    assert.ok(Math.abs(m.w - m.h) < 1 && m.w > Math.min(width, height) * 0.7, "redondo e grande"); assert.ok(Math.abs((m.x + m.d) / 2 - width / 2) < 1 && Math.abs((m.y + m.f) / 2 - height / 2) < 1, "no meio");
    assert.ok(m.x >= 0 && m.y >= 0 && m.d <= width && m.f <= height && !m.rola, "inteiro, sem rolar");
  });
test("R-06 leitor de tela ouve a hora, e ela acompanha o relógio", async () => {
  const p = await abrir("08:05:59"); assert.equal(await p.getByRole("img", { name: "Relógio de ponteiro: 08:05", exact: true }).count(), 1);
  await p.clock.runFor(1000); assert.equal(await p.getByRole("img", { name: "Relógio de ponteiro: 08:06", exact: true }).count(), 1);
});
test("R-07 nenhum erro, nada guardado e nenhum acesso à rede", async () => {
  const p = await abrir("10:10:00"); await p.clock.runFor(5000);
  assert.equal(await p.evaluate(() => localStorage.length + sessionStorage.length), 0); assert.deepEqual(p.erros, []); assert.deepEqual([...new Set(p.pedidos)], [URL_PAGINA]);
});

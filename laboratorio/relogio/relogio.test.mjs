// Abre a prévia no Chromium de verdade e confere o relógio. Rodar: node --test laboratorio/relogio/relogio.test.mjs
// Com EVIDENCIAS=1 grava também as imagens em evidencias/.
import test, { before, after } from "node:test"; import assert from "node:assert/strict";
import { createRequire } from "node:module"; import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");
const pagina = new URL("index.html", import.meta.url).href, pasta = fileURLToPath(new URL("evidencias/", import.meta.url));
let nav; before(async () => { nav = await chromium.launch(); }); after(() => nav?.close());

async function abrir({ em, ...op } = {}) {
  const ctx = await nav.newContext({ locale: "pt-BR", timezoneId: "America/Sao_Paulo", viewport: { width: 1280, height: 800 }, ...op });
  const p = await ctx.newPage(), erros = [], rede = [];
  p.on("pageerror", (e) => erros.push(e.message)); p.on("console", (m) => m.type() === "error" && erros.push(m.text()));
  p.on("request", (r) => /^(file|data):/.test(r.url()) || rede.push(r.url()));
  if (em) { await p.clock.install({ time: new Date(em) }); await p.clock.pauseAt(new Date(em)); }
  await p.goto(pagina); return { ctx, p, erros, rede };
}
const angulo = async (p, id) => Number((await p.getAttribute(id, "transform")).match(/rotate\(([\d.]+)/)[1]);

test("mostra hora, data e fuso, e os ponteiros no ângulo certo", async () => {
  const { ctx, p } = await abrir({ em: "2026-12-27T18:30:15Z" });   // 15:30:15 em São Paulo
  assert.equal(await p.textContent("#hora"), "15:30:15");
  assert.equal(await p.textContent("#data"), "domingo, 27 de dezembro de 2026");
  assert.match(await p.textContent("#fuso"), /America\/Sao_Paulo/);
  assert.equal(await angulo(p, "#p-seg"), 90); assert.equal(await angulo(p, "#p-min"), 181.5); assert.equal(await angulo(p, "#p-hora"), 105.125);
  assert.equal(await p.locator("#marcas line").count(), 60); await ctx.close();
});
test("vira segundo, minuto, hora, dia e ano juntos", async () => {
  const { ctx, p } = await abrir({ em: "2027-01-01T02:59:59Z" });   // 31/12 23:59:59 em São Paulo
  assert.equal(await p.textContent("#hora"), "23:59:59");
  await p.clock.runFor(1000);
  assert.equal(await p.textContent("#hora"), "00:00:00"); assert.match(await p.textContent("#data"), /1º? de janeiro de 2027/);
  for (const id of ["#p-seg", "#p-min", "#p-hora"]) assert.equal(await angulo(p, id), 0); await ctx.close();
});
test("anda sozinho com o relógio real e bate com a hora do sistema", async () => {
  const { ctx, p, erros, rede } = await abrir();
  const ler = () => p.getAttribute("#hora", "datetime").then(Date.parse), a = await ler();
  await p.waitForTimeout(2500); const b = await ler();
  assert.ok(b - a >= 1000 && b - a <= 4000, `andou ${b - a} ms`); assert.ok(Math.abs(Date.now() - b) < 2000);
  assert.deepEqual(erros, []); assert.deepEqual(rede, []); await ctx.close();
});
for (const [nome, op] of Object.entries({ "computador-claro": {}, "computador-escuro": { colorScheme: "dark" }, "celular-320": { viewport: { width: 320, height: 640 } } }))
  test("cabe na tela sem rolagem: " + nome, async () => {
    const { ctx, p, erros } = await abrir({ em: "2026-12-27T13:08:42Z", deviceScaleFactor: 2, ...op });
    const m = await p.evaluate(() => { const e = document.documentElement; return [e.scrollWidth - e.clientWidth, e.scrollHeight - e.clientHeight]; });
    assert.ok(m[0] <= 0 && m[1] <= 0, "sobra " + m); assert.deepEqual(erros, []);
    if (process.env.EVIDENCIAS) await p.screenshot({ path: pasta + nome + ".png" }); await ctx.close();
  });

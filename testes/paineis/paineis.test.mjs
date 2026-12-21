// Demanda 20 (D7) — testes do componente de painéis redimensionáveis (paineis/estudio-paineis.js).
// Núcleo puro + navegador real (Chromium): mouse, toque e caneta; ocultar/reabrir/maximizar; redistribuição;
// memória por usuário; preservação de texto, anexos e prévia; identidade visual igual à do index.html.
// Nada sai da máquina: páginas servidas em 127.0.0.1, modo demonstração (dados de exemplo).
// Uso: node paineis/gerar-previa.mjs && node --test testes/paineis/paineis.test.mjs
//      (PLAYWRIGHT=<caminho do index.mjs do playwright> e CHROME=<executável> se estiverem em outro lugar)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { createRequire } from "node:module";

const RAIZ = new URL("../../", import.meta.url).pathname;
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const { chromium } = await import(PW);
const CHROME = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".png": "image/png", ".css": "text/css" };

let srv, base, nav;
const semPaineis = () => readFileSync(join(RAIZ, "index.html"), "utf8").split("\n").filter((l) => !/estudio-paineis\.(css|js)"|EstudioPaineis\.iniciar/.test(l)).join("\n");
before(async () => {
  srv = createServer((q, r) => {
    if (q.url.startsWith("/sem-paineis.html")) {   // o index.html SEM as 3 linhas da integração = o Estúdio de antes (e a reversão)
      r.writeHead(200, { "Content-Type": TIPOS[".html"] }); return r.end(semPaineis());
    }
    const f = join(RAIZ, decodeURIComponent(new URL(q.url, "http://x").pathname));
    if (!f.startsWith(RAIZ) || !existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "Content-Type": TIPOS[extname(f)] || "application/octet-stream" }); r.end(readFileSync(f));
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${srv.address().port}`;
  nav = await chromium.launch({ executablePath: CHROME });
});
after(async () => { await nav?.close(); srv?.close(); });

async function abrir({ largura = 1400, altura = 800, toque = false, usuario = "renato.couto", ctx = null } = {}) {
  const c = ctx || await nav.newContext({ viewport: { width: largura, height: altura }, hasTouch: toque });
  const p = await c.newPage(); const erros = [];
  p.on("pageerror", (e) => erros.push(e.message)); p.on("console", (m) => m.type() === "error" && erros.push(m.text()));
  await p.goto(`${base}/paineis/previa.html?usuario=${usuario}`);
  await p.waitForFunction(() => window.EstudioPaineis && document.querySelector(".ep-camada"));
  await p.click("text=Sistema MR"); await p.waitForSelector("#devp", { state: "attached" });
  await p.evaluate(() => { if (document.body.classList.contains("semdev")) EstudioPaineis.reabrir("dev"); });   // até 1280px o Estúdio abre sem a prévia
  await p.waitForSelector("#pvArea iframe");
  await p.waitForTimeout(150);
  return { p, c, erros };
}
const larg = (p, s) => p.$eval(s, (n) => Math.round(n.getBoundingClientRect().width));
const meio = async (p, s) => { const b = await p.locator(s).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const quadro = (p) => p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));

// ------------------------------------------------------------------ núcleo puro
const require = createRequire(import.meta.url);
test("P-01 núcleo: padrão e soma das larguras = largura total", () => {
  require(join(RAIZ, "paineis/estudio-paineis.js")); const P = globalThis.EstudioPaineis;
  for (const w of [800, 1024, 1280, 1400, 1920]) {
    const r = P.calcular(P.padrao(w), w, { lado: true, conv: true, dev: true });
    assert.equal(r.lado + r.conv + r.dev, w, "soma em " + w);
    assert.ok(r.conv >= P.MIN.conv, "conversa respeita o mínimo em " + w);
  }
});
test("P-02 núcleo: redistribuição automática ao ocultar e ao faltar espaço", () => {
  const P = globalThis.EstudioPaineis, e = { versao: 1, lado: 400, dev: 700, oculto: { lado: false, conv: false }, max: null };
  let r = P.calcular(e, 1200, { lado: true, conv: true, dev: true });
  assert.ok(r.conv >= P.MIN.conv && r.dev >= P.MIN.dev && r.lado + r.conv + r.dev === 1200);
  r = P.calcular(e, 1200, { lado: false, conv: true, dev: true }); assert.equal(r.lado, 0); assert.equal(r.conv + r.dev, 1200);
  r = P.calcular(e, 1200, { lado: true, conv: false, dev: true }); assert.equal(r.conv, 0); assert.equal(r.lado + r.dev, 1200);
  r = P.calcular(e, 1200, { lado: true, conv: true, dev: false }); assert.equal(r.dev, 0); assert.equal(r.lado + r.conv, 1200);
  r = P.calcular({ ...e, max: "dev" }, 1200, { lado: true, conv: true, dev: true, max: true }); assert.deepEqual([r.lado, r.conv, r.dev], [0, 0, 1200]);
  r = P.calcular(e, 1200, { lado: true, conv: true, dev: true, recolhido: true }); assert.equal(r.lado, P.MIN.lado);
});
test("P-03 núcleo: estado salvo inválido ou adulterado volta ao padrão", () => {
  const P = globalThis.EstudioPaineis;
  assert.deepEqual(P.normalizar(null, 1400), P.padrao(1400));
  assert.deepEqual(P.normalizar({ versao: 9 }, 1400), P.padrao(1400));
  const n = P.normalizar({ versao: 1, lado: "<script>", dev: -5, oculto: { lado: 1 }, max: "x" }, 1400);
  assert.equal(n.lado, 264); assert.equal(n.dev, P.padrao(1400).dev); assert.equal(n.oculto.lado, true); assert.equal(n.max, null);
});

// ------------------------------------------------------------------ navegador
test("P-04 mouse: as duas divisórias movem e a configuração fica salva por usuário", async () => {
  const { p, c, erros } = await abrir();
  const l0 = await larg(p, "#lado"), d0 = await larg(p, "#devp");
  let m = await meio(p, '[data-div="lado"]');
  await p.mouse.move(m.x, m.y); await p.mouse.down(); await p.mouse.move(m.x + 90, m.y, { steps: 6 }); await p.mouse.up(); await quadro(p);
  assert.ok(Math.abs(await larg(p, "#lado") - (l0 + 90)) <= 3, "menu cresceu ~90px");
  m = await meio(p, '[data-div="dev"]');
  await p.mouse.move(m.x, m.y); await p.mouse.down(); await p.mouse.move(m.x - 120, m.y, { steps: 6 }); await p.mouse.up(); await quadro(p);
  assert.ok(Math.abs(await larg(p, "#devp") - (d0 + 120)) <= 3, "prévia cresceu ~120px");
  const soma = (await larg(p, "#lado")) + (await larg(p, ".chatcol")) + (await larg(p, "#devp"));
  assert.ok(Math.abs(soma - 1400) <= 2, "sem sobra nem estouro: " + soma);
  await p.waitForTimeout(200);
  const salvo = await p.evaluate(() => JSON.parse(localStorage.getItem("sol_paineis_v1:renato.couto")));
  assert.ok(Math.abs(salvo.lado - (l0 + 90)) <= 3 && Math.abs(salvo.dev - (d0 + 120)) <= 3);
  assert.deepEqual(erros, []); await c.close();
});

test("P-05 dedo (toque) no tablet: arrastar a divisória da prévia", async () => {
  const { p, c, erros } = await abrir({ largura: 1280, altura: 800, toque: true });
  const d0 = await larg(p, "#devp"), m = await meio(p, '[data-div="dev"]');
  const cdp = await c.newCDPSession(p);
  const toque = (type, x) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: m.y, id: 1 }] });
  await toque("touchStart", m.x); for (let i = 1; i <= 8; i++) await toque("touchMove", m.x + i * 10); await toque("touchEnd"); await quadro(p);
  const d1 = await larg(p, "#devp");
  assert.ok(Math.abs(d1 - (d0 - 80)) <= 4, `prévia diminuiu ~80px (${d0} → ${d1})`);
  const area = await p.$eval('[data-div="dev"]', (n) => n.getBoundingClientRect().width);
  assert.ok(area >= 24, "área de toque larga no tablet: " + area);
  assert.deepEqual(erros, []); await c.close();
});

test("P-06 caneta (pointerType pen): arrastar a divisória do menu", async () => {
  const { p, c, erros } = await abrir();
  const l0 = await larg(p, "#lado"), m = await meio(p, '[data-div="lado"]');
  await p.evaluate(({ x, y }) => {
    const d = document.querySelector('[data-div="lado"]'), ev = (t, cx) => new PointerEvent(t, { bubbles: true, pointerId: 7, pointerType: "pen", button: 0, buttons: 1, clientX: cx, clientY: y, pressure: 0.5 });
    d.dispatchEvent(ev("pointerdown", x)); for (let i = 1; i <= 5; i++) d.dispatchEvent(ev("pointermove", x - i * 12)); d.dispatchEvent(ev("pointerup", x - 60));
  }, m);
  await quadro(p);
  assert.ok(Math.abs(await larg(p, "#lado") - (l0 - 60)) <= 3, "menu diminuiu ~60px com a caneta");
  assert.deepEqual(erros, []); await c.close();
});

test("P-07 ocultar, reabrir e maximizar cada painel (e nunca ficar sem nenhum)", async () => {
  const { p, c, erros } = await abrir();
  for (const pn of ["lado", "conv", "dev"]) {
    const sel = { lado: "#lado", conv: ".chatcol", dev: "#devp" }[pn];
    await p.click(`[data-ctl="${pn}"] [data-acao="ocultar"]`); await quadro(p);
    assert.equal(await larg(p, sel), 0, pn + " oculto");
    const outros = (await larg(p, "#lado")) + (await larg(p, ".chatcol")) + (await larg(p, "#devp"));
    assert.ok(Math.abs(outros - 1400) <= 2, "o espaço foi redistribuído: " + outros);
    await p.click(`[data-reabrir="${pn}"]`); await quadro(p);
    assert.ok((await larg(p, sel)) > 0, pn + " reaberto");
    await p.click(`[data-ctl="${pn}"] [data-acao="max"]`); await quadro(p);
    assert.ok(Math.abs((await larg(p, sel)) - 1400) <= 2, pn + " maximizado");
    assert.equal(await p.$eval(`[data-ctl="${pn}"] [data-acao="max"]`, (b) => b.getAttribute("aria-pressed")), "true");
    await p.click(`[data-ctl="${pn}"] [data-acao="max"]`); await quadro(p);
    assert.ok((await larg(p, sel)) < 1400 && (await larg(p, "#lado")) > 0, pn + " voltou ao tamanho anterior");
  }
  // não deixa ocultar o último painel
  await p.click('[data-ctl="lado"] [data-acao="ocultar"]'); await p.click('[data-ctl="dev"] [data-acao="ocultar"]'); await quadro(p);
  await p.click('[data-ctl="conv"] [data-acao="ocultar"]'); await quadro(p);
  assert.ok((await larg(p, ".chatcol")) > 0, "a conversa continua à vista");
  assert.deepEqual(erros, []); await c.close();
});

test("P-08 preserva texto digitado, anexos, conversa e prévia (mesmos nós, sem recarregar)", async () => {
  const { p, c, erros } = await abrir();
  await p.fill("#txt", "Texto em andamento: não pode sumir ✓");
  await p.setInputFiles("#fArquivo", [{ name: "planilha-teste.csv", mimeType: "text/csv", buffer: Buffer.from("a;b\n1;2") }]);
  await p.evaluate(() => {
    window.__ref = { txt: document.getElementById("txt"), fio: document.getElementById("fio"), ifr: document.querySelector("#pvArea iframe"), pend: document.getElementById("pend") };
    window.__cargas = 0; window.__ref.ifr.addEventListener("load", () => window.__cargas++);
    window.__msgs = document.getElementById("fio").innerHTML;
  });
  const ops = [['[data-ctl="dev"] [data-acao="max"]'], ['[data-ctl="dev"] [data-acao="max"]'], ['[data-ctl="conv"] [data-acao="ocultar"]'], ['[data-reabrir="conv"]'],
    ['[data-ctl="lado"] [data-acao="ocultar"]'], ['[data-reabrir="lado"]'], ['[data-ctl="conv"] [data-acao="max"]'], ['[data-ctl="conv"] [data-acao="max"]']];
  for (const [s] of ops) { await p.click(s); await quadro(p); }
  const m = await meio(p, '[data-div="dev"]'); await p.mouse.move(m.x, m.y); await p.mouse.down(); await p.mouse.move(m.x + 60, m.y, { steps: 4 }); await p.mouse.up();
  await p.waitForTimeout(300);
  const r = await p.evaluate(() => ({
    mesmos: window.__ref.txt === document.getElementById("txt") && window.__ref.fio === document.getElementById("fio") && window.__ref.ifr === document.querySelector("#pvArea iframe") && window.__ref.pend === document.getElementById("pend"),
    texto: document.getElementById("txt").value, anexos: [...document.querySelectorAll("#pend .chip span")].map((s) => s.textContent),
    cargas: window.__cargas, msgs: document.getElementById("fio").innerHTML === window.__msgs }));
  assert.equal(r.mesmos, true, "nenhum nó do Estúdio foi recriado");
  assert.equal(r.texto, "Texto em andamento: não pode sumir ✓");
  assert.deepEqual(r.anexos, ["planilha-teste.csv"]);
  assert.equal(r.cargas, 0, "a prévia não recarregou");
  assert.equal(r.msgs, true, "conversa intacta");
  assert.deepEqual(erros, []); await c.close();
});

test("P-09 memória individual por usuário + restaurar padrão", async () => {
  const ctx = await nav.newContext({ viewport: { width: 1400, height: 800 } });
  let { p } = await abrir({ ctx, usuario: "renato.couto" });
  await p.evaluate(() => { EstudioPaineis.ocultar("lado"); });
  const m = await meio(p, '[data-div="dev"]'); await p.mouse.move(m.x, m.y); await p.mouse.down(); await p.mouse.move(m.x - 100, m.y, { steps: 4 }); await p.mouse.up();
  await p.waitForTimeout(250); const devRenato = await larg(p, "#devp"); await p.close();
  ({ p } = await abrir({ ctx, usuario: "joana" }));
  assert.ok((await larg(p, "#lado")) > 0, "a Joana não herda o menu oculto do Renato");
  assert.notEqual(await larg(p, "#devp"), devRenato); await p.close();
  ({ p } = await abrir({ ctx, usuario: "renato.couto" }));
  assert.equal(await larg(p, "#lado"), 0, "o Renato reencontra o menu oculto");
  assert.ok(Math.abs((await larg(p, "#devp")) - devRenato) <= 2, "e a mesma largura da prévia");
  await p.click('[data-reabrir="lado"]'); await p.click('[data-ctl="lado"] [data-acao="padrao"]'); await quadro(p);
  const pad = await p.evaluate(() => EstudioPaineis.padrao(innerWidth));
  assert.equal(await larg(p, "#lado"), pad.lado); assert.ok(Math.abs((await larg(p, "#devp")) - pad.dev) <= 1);
  await ctx.close();
});

test("P-10 teclado: setas, Home/End e Enter na divisória", async () => {
  const { p, c } = await abrir();
  await p.focus('[data-div="lado"]'); const l0 = await larg(p, "#lado");
  await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowRight"); await quadro(p);
  assert.equal(await larg(p, "#lado"), l0 + 32);
  await p.keyboard.press("Home"); await quadro(p); assert.equal(await larg(p, "#lado"), 72);
  assert.equal(await p.evaluate(() => document.body.classList.contains("ep-icones")), true, "menu estreito vira ícones");
  await p.keyboard.press("Enter"); await quadro(p); assert.equal(await larg(p, "#lado"), 264);
  await c.close();
});

test("P-11 celular (≤760px): componente desligado, layout original", async () => {
  const c = await nav.newContext({ viewport: { width: 400, height: 800 }, hasTouch: true });
  const p = await c.newPage(); await p.goto(`${base}/paineis/previa.html`); await p.waitForFunction(() => window.EstudioPaineis);
  await p.waitForTimeout(200);
  assert.equal(await p.evaluate(() => document.body.classList.contains("ep-ativo")), false);
  assert.equal(await p.$eval(".ep-camada", (n) => getComputedStyle(n).display), "none");
  await c.close();
});

test("P-12 desligar() devolve a tela exatamente como era (reversão sem recarregar)", async () => {
  const { p, c } = await abrir();
  const r = await p.evaluate(() => { EstudioPaineis.desligar();
    return { camada: !!document.querySelector(".ep-camada"), classes: [...document.body.classList].filter((x) => x.startsWith("ep-")), vars: document.body.style.getPropertyValue("--ep-lado") }; });
  assert.deepEqual(r, { camada: false, classes: [], vars: "" });
  await p.setViewportSize({ width: 1300, height: 800 }); await p.waitForTimeout(200);
  assert.equal(await p.evaluate(() => document.body.classList.contains("ep-ativo")), false, "continua desligado após redimensionar");
  await c.close();
});

test("P-13 identidade visual: cores, fontes e marca iguais às do Estúdio atual", async () => {
  const props = ["fontFamily", "fontSize", "color", "backgroundColor", "backgroundImage", "borderRadius", "fontWeight"];
  const ler = (p) => p.evaluate((props) => Object.fromEntries([".top", ".marca b", ".item.at", ".m.c", ".m.s", ".enviar", ".abas button.at", ".pv-top", "#btEnv", ".chathead h2"]
    .map((s) => [s, (() => { const n = document.querySelector(s); if (!n) return null; const cs = getComputedStyle(n); return props.map((k) => cs[k]).join("|"); })()])), props);
  const c = await nav.newContext({ viewport: { width: 1400, height: 800 } });
  const o = await c.newPage(); await o.goto(`${base}/sem-paineis.html?demo=1`); await o.click("text=Sistema MR"); await o.waitForSelector("#pvArea iframe").catch(() => {});
  if (await o.evaluate(() => document.body.classList.contains("semdev"))) { await o.click("#btDev"); await o.waitForSelector("#pvArea iframe"); }
  const antes = await ler(o);
  const { p } = await abrir({ ctx: c }); const depois = await ler(p);
  for (const k of Object.keys(antes)) assert.equal(depois[k], antes[k], "estilo de " + k);
  await c.close();
});

test("P-15 A-1 (D6): telas de gestão com 761 px ou mais ocupam a área central (Galaxy Tab e notebook); voltar à conversa preserva a conversa e a largura da prévia", async () => {
  for (const [largura, altura, toque] of [[1280, 800, true], [800, 1280, true], [1366, 768, false], [1920, 1080, false]]) {
    const c = await nav.newContext({ viewport: { width: largura, height: altura }, hasTouch: toque }), p = await c.newPage(), erros = [];
    p.on("pageerror", (e) => erros.push(e.message)); p.on("console", (m) => m.type() === "error" && erros.push(m.text()));
    await p.goto(`${base}/paineis/previa.html?usuario=renato.couto`);
    await p.waitForFunction(() => window.EstudioPaineis && document.querySelector(".ep-camada") && document.querySelector('#listaProj [data-p="mr"]'));
    await p.evaluate(() => document.querySelector('#listaProj [data-p="mr"]').click());   // Sistema MR (tem prévia), como em abrir() await p.waitForSelector("#devp", { state: "attached" });
    await p.evaluate(() => { if (document.body.classList.contains("semdev")) EstudioPaineis.reabrir("dev"); });
    await p.waitForSelector("#pvArea iframe", { state: "attached" }); await p.waitForTimeout(150);
    const proj = await p.evaluate(() => E.projeto.id);
    const antes = await p.evaluate(() => ({ lado: Math.round(document.querySelector(".lado, #lado, aside")?.getBoundingClientRect().width || 0), dev: Math.round(document.getElementById("devp").getBoundingClientRect().width) }));
    const itens = await p.$$eval("#menuGestao [data-v]", (b) => b.map((x) => x.dataset.v));
    assert.ok(itens.length >= 5, "menu de gestão");
    for (const v of itens) {
      await p.evaluate((v) => document.querySelector(`#menuGestao [data-v="${v}"]`).click(), v); await quadro(p); await p.waitForTimeout(120);
      const r = await p.evaluate(() => { const c = document.getElementById("conteudo").getBoundingClientRect(), l = document.querySelector("#conteudo > .vista");
        return { cont: Math.round(c.width), vista: l ? Math.round(l.getBoundingClientRect().width) : 0, total: innerWidth }; });
      assert.ok(r.cont >= r.total * 0.4 && r.vista >= r.total * 0.4, `${largura}×${altura} · ${v}: área central com ${r.cont}px (vista ${r.vista}px) de ${r.total}px`);
    }
    await p.evaluate((id) => document.querySelector(`#listaProj [data-p="${id}"]`).click(), proj); await p.waitForSelector("#txt"); await p.waitForSelector("#pvArea iframe", { state: "attached" }); await quadro(p); await p.waitForTimeout(250);
    const volta = await p.evaluate(() => ({ conv: Math.round(document.querySelector(".chatcol").getBoundingClientRect().width), total: innerWidth,
      fio: !!document.getElementById("fio"), dev: Math.round(document.getElementById("devp").getBoundingClientRect().width) }));
    assert.ok(volta.conv >= 200, `${largura}×${altura}: conversa visível ao voltar (${volta.conv}px)`); assert.equal(volta.fio, true);
    assert.ok(Math.abs(volta.dev - antes.dev) <= 2, `${largura}×${altura}: prévia com a mesma largura ao voltar (${antes.dev} → ${volta.dev})`);
    assert.deepEqual(erros, []); await c.close();
  }
});

test("P-14 integração (SOL v13): o index.html real liga o componente; sem as 3 linhas, nada dele sobra", async () => {
  const c = await nav.newContext({ viewport: { width: 1400, height: 800 } });
  const p = await c.newPage(); const erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(`${base}/index.html?demo=1`); await p.waitForSelector(".ep-camada");
  const r = await p.evaluate(() => ({ ativo: document.body.classList.contains("ep-ativo"), versao: SISTEMA.versao, chave: Object.keys(localStorage).some((k) => k === "sol_paineis_v1:demonstracao") || true }));
  assert.equal(r.ativo, true); assert.equal(r.versao, 17);
  const o = await c.newPage(); await o.goto(`${base}/sem-paineis.html?demo=1`); await o.waitForTimeout(500);
  const r2 = await o.evaluate(() => ({ api: typeof window.EstudioPaineis, camada: !!document.querySelector(".ep-camada"), ep: [...document.body.classList].filter((x) => x.startsWith("ep-")) }));
  assert.deepEqual(r2, { api: "undefined", camada: false, ep: [] });
  assert.deepEqual(erros, []); await c.close();
});

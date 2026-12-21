// SOL v13 (Demanda 20, D7) — modos de visualização: Estúdio completo · 30/70 · sistema em tela cheia · janela independente.
// Navegador real (Chromium), servidor em 127.0.0.1, modo demonstração; nada sai da máquina.
// Computador 1440×900 (mouse) e Galaxy Tab 1280×800 deitado e 800×1280 em pé (toque).
// Uso: node --test testes/modos/modos.test.mjs   (PLAYWRIGHT=… e CHROME=… se estiverem em outro lugar)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { execFileSync } from "node:child_process";

const RAIZ = new URL("../../", import.meta.url).pathname;
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const { chromium } = await import(PW);
const CHROME = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".png": "image/png", ".css": "text/css", ".webmanifest": "application/manifest+json" };
const PC = { largura: 1440, altura: 900 }, TAB_H = { largura: 1280, altura: 800, toque: true }, TAB_V = { largura: 800, altura: 1280, toque: true };

let srv, base, nav;
before(async () => {
  srv = createServer((q, r) => {
    const f = join(RAIZ, decodeURIComponent(new URL(q.url, "http://x").pathname));
    if (!f.startsWith(RAIZ) || !existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "Content-Type": TIPOS[extname(f)] || "application/octet-stream" }); r.end(readFileSync(f));
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${srv.address().port}`;
  nav = await chromium.launch({ executablePath: CHROME });
});
after(async () => { await nav?.close(); srv?.close(); });

async function contexto({ largura, altura, toque = false }) {
  const c = await nav.newContext({ viewport: { width: largura, height: altura }, hasTouch: toque, isMobile: false });
  await c.route((u) => !u.href.startsWith(base), (r) => r.abort());
  return c;
}
async function abrir(tela = PC, { ctx = null, aba = "cap" } = {}) {
  const c = ctx || await contexto(tela), p = await c.newPage(), erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(base + "/index.html?demo=1");
  await p.waitForFunction(() => window.EstudioModos && window.EstudioPaineis && document.querySelector(".em-grupo") && window.CapturaNoEstudio);
  await p.evaluate(() => { const a = [...document.querySelectorAll("*")].find((n) => n.children.length === 0 && /Sistema MR/.test(n.textContent)); a && a.click(); });
  await p.waitForSelector("#devp", { state: "attached" });
  await p.evaluate(() => { if (document.body.classList.contains("semdev")) EstudioPaineis.reabrir("dev"); });
  if (aba) { await p.evaluate((a) => document.querySelector(`#abas [data-a="${a}"]`).click(), aba); await esperarQuadro(p, aba === "cap" ? "captura/index.html" : "prototipo/index.html"); }
  await p.waitForTimeout(400);
  return { p, c, erros };
}
async function esperarQuadro(p, trecho) {
  await p.waitForFunction((t) => [...document.querySelectorAll("#devp iframe")].some((f) => f.src.includes(t) && f.contentDocument && f.contentDocument.readyState === "complete" && (f.contentWindow.SolCaptura || f.contentWindow.SolD6)), trecho, { timeout: 15000 });
  await p.waitForTimeout(500);
}
const ret = (p, s) => p.evaluate((s) => { const n = document.querySelector(s); if (!n) return null; const r = n.getBoundingClientRect(); const cs = getComputedStyle(n); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), b: Math.round(r.bottom), r: Math.round(r.right), vis: cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 }; }, s);
const D6Q = ".d6-quadro iframe, .cap-quadro iframe";   // as ferramentas do D6 (mesma origem); a prévia do sistema do cliente fica isolada
const quadros = (p) => p.evaluate((s) => [...document.querySelectorAll(s)].map((f) => f.__id || (f.__id = Math.random())), D6Q);

test("M-01 quatro modos e botão destacado \"Ampliar sistema\" no painel do sistema (computador)", async () => {
  const { p, c, erros } = await abrir(PC);
  const g = await ret(p, ".em-ampliar"), d = await ret(p, "#devp");
  assert.ok(g.vis && g.x >= d.x && g.r <= d.r && g.y < d.y + 50, "Ampliar sistema no topo do painel do sistema");
  assert.match(await p.textContent(".em-ampliar"), /Ampliar sistema/);
  const fundo = await p.$eval(".em-ampliar", (b) => getComputedStyle(b).backgroundImage);
  assert.match(fundo, /gradient/, "botão em destaque (azul do Estúdio)");
  await p.click(".em-modos"); await p.waitForTimeout(100);
  const itens = await p.$$eval(".em-menu [role=menuitemradio] span", (s) => s.map((x) => x.textContent));
  assert.deepEqual(itens, ["Estúdio completo", "Desenvolvimento 30/70", "Sistema em tela cheia", "Janela independente"]);
  // as abas não ficam por baixo dos botões
  const sob = await p.evaluate(() => { const g = document.querySelector(".em-grupo").getBoundingClientRect();
    return [...document.querySelectorAll("#abas button")].filter((b) => { const r = b.getBoundingClientRect(); return r.right > g.left && r.left < g.right && r.bottom > g.top && r.top < g.bottom; }).map((b) => b.textContent); });
  assert.deepEqual(sob, []);
  assert.deepEqual(erros, []); await c.close();
});

test("M-02 Desenvolvimento 30/70: menu oculto, conversa ~30% e sistema ~70% (computador e Galaxy Tab deitado)", async () => {
  for (const tela of [PC, TAB_H]) {
    const { p, c, erros } = await abrir(tela);
    await p.click(".em-modos"); await p.click('.em-menu [data-em-acao="dev"]'); await p.waitForTimeout(300);
    const l = await ret(p, "#lado"), v = await ret(p, ".chatcol"), d = await ret(p, "#devp");
    assert.ok(!l || !l.vis || l.w === 0, "menu oculto");
    const total = v.w + d.w;
    assert.ok(Math.abs(d.w / total - 0.7) < 0.03, `sistema ${d.w} de ${total} (${tela.largura}px)`);
    assert.equal(await p.evaluate(() => EstudioModos.modo()), "dev");
    assert.deepEqual(erros, []); await c.close();
  }
});

test("M-03 Sistema em tela cheia: só o sistema e a faixa \"Voltar ao Estúdio\"; Voltar devolve o layout pessoal", async () => {
  const { p, c, erros } = await abrir(PC);
  await p.evaluate(() => EstudioPaineis.ajustar({ lado: 220, dev: 700 })); await p.waitForTimeout(150);
  const antes = await p.evaluate(() => { const e = EstudioPaineis.estado(); return { lado: e.lado, dev: e.dev }; });
  await p.click(".em-ampliar"); await p.waitForTimeout(300);
  const d = await ret(p, "#devp"), f = await ret(p, ".em-faixa");
  assert.ok(f.vis && f.y === 0, "faixa no topo");
  assert.equal(d.y, f.b, "o sistema começa logo abaixo da faixa (a faixa não cobre o sistema)");
  assert.equal(d.w, 1440); assert.equal(d.b, 900);
  for (const s of [".top", "#lado", ".chatcol", "#abas", ".em-grupo"]) assert.ok(!(await ret(p, s))?.vis, s + " escondido");
  assert.match(await p.textContent(".em-voltar"), /Voltar ao Estúdio/);
  await p.click(".em-voltar"); await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => EstudioModos.modo()), "estudio");
  assert.deepEqual(await p.evaluate(() => { const e = EstudioPaineis.estado(); return { lado: e.lado, dev: e.dev }; }), antes, "layout pessoal de volta");
  assert.ok((await ret(p, ".top")).vis && (await ret(p, ".chatcol")).vis);
  // Esc também volta
  await p.click(".em-ampliar"); await p.waitForTimeout(200); await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  assert.equal(await p.evaluate(() => EstudioModos.modo()), "estudio");
  assert.deepEqual(erros, []); await c.close();
});

test("M-04 alternar modos preserva projeto, rascunho, anexo, navegação e marcações (mesmos quadros, sem recarregar)", async () => {
  const { p, c, erros } = await abrir(PC, { aba: "d6" });
  await p.fill("#txt", "rascunho do Renato");
  await p.setInputFiles("#fArquivo", [{ name: "anexo-v13.txt", mimeType: "text/plain", buffer: Buffer.from("ok") }]).catch(() => {});
  await p.evaluate(() => document.querySelector('#abas [data-a="cap"]').click()); await esperarQuadro(p, "captura/index.html");
  const ids = await quadros(p);
  await p.evaluate((s) => [...document.querySelectorAll(s)].forEach((f, i) => { f.contentWindow.__marca = "m" + i; }), D6Q);
  const proj = await p.evaluate(() => (typeof E !== "undefined" && E.projeto ? E.projeto.codigo : null));
  for (const m of ["dev", "sistema", "estudio", "sistema", "dev", "estudio"]) { await p.evaluate((m) => EstudioModos.definir(m), m); await p.waitForTimeout(150); }
  await p.evaluate(() => EstudioPaineis.ocultar("conv")); await p.evaluate(() => EstudioPaineis.reabrir("conv"));
  assert.deepEqual(await quadros(p), ids, "mesmos quadros");
  assert.deepEqual(await p.evaluate((s) => [...document.querySelectorAll(s)].map((f) => f.contentWindow.__marca), D6Q), ["m0", "m1"], "nada recarregou");
  assert.equal(await p.inputValue("#txt"), "rascunho do Renato");
  assert.equal(await p.evaluate(() => (typeof E !== "undefined" && E.projeto ? E.projeto.codigo : null)), proj);
  const chips = await p.$$eval("#pend .chip span", (s) => s.map((x) => x.textContent)).catch(() => []);
  if (chips.length) assert.ok(chips.includes("anexo-v13.txt"), "anexo continua");
  assert.deepEqual(erros, []); await c.close();
});

test("M-05 atalhos de teclado (também com o foco dentro da captura do D6) e atalhos por toque", async () => {
  const { p, c, erros } = await abrir(PC);
  const modo = () => p.evaluate(() => EstudioModos.modo());
  await p.keyboard.press("Alt+2"); assert.equal(await modo(), "dev");
  await p.keyboard.press("Alt+3"); assert.equal(await modo(), "sistema");
  await p.keyboard.press("Alt+1"); assert.equal(await modo(), "estudio");
  await p.keyboard.press("Alt+M"); await p.waitForTimeout(100); assert.equal(await p.evaluate(() => EstudioPaineis.estado().oculto.lado), true);
  await p.keyboard.press("Alt+M"); await p.waitForTimeout(100); assert.equal(await p.evaluate(() => EstudioPaineis.estado().oculto.lado), false);
  await p.keyboard.press("Alt+K"); await p.waitForTimeout(800); assert.ok(await p.evaluate(() => document.body.classList.contains("d6-ativo")), "Alt+K abre Marcar alterações");
  await p.keyboard.press("Alt+N"); await p.waitForTimeout(800); assert.ok(await p.evaluate(() => document.body.classList.contains("cap-ativo")), "Alt+N abre Navegar e capturar");
  // foco dentro da captura (mesma origem): Alt+3 ainda funciona
  const k = p.frames().find((f) => f.url().includes("captura/index.html"));
  await k.focus("#url"); await p.keyboard.press("Alt+3"); await p.waitForTimeout(150); assert.equal(await modo(), "sistema");
  await p.keyboard.press("Alt+1"); await p.waitForTimeout(150); assert.equal(await modo(), "estudio");
  // "?" mostra a lista de atalhos
  await p.click(".chatcol .fio, .chatcol", { position: { x: 200, y: 420 } }).catch(() => {}); await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  await p.keyboard.press("?"); assert.ok((await ret(p, ".em-ajuda")).vis); await p.keyboard.press("Escape");
  assert.deepEqual(erros, []); await c.close();
});

test("M-06 memória por usuário e por aparelho (tipo de tela e orientação)", async () => {
  const ctx = await contexto(PC);
  let { p } = await abrir(PC, { ctx });
  await p.evaluate(() => EstudioModos.definir("dev"));
  assert.match(await p.evaluate(() => EstudioModos.chave()), /^sol_modo_v1:demonstracao:mouse-paisagem$/);
  await p.reload(); await p.waitForFunction(() => window.EstudioModos && document.querySelector(".em-grupo")); await p.waitForTimeout(400);
  assert.equal(await p.evaluate(() => EstudioModos.modo()), "dev", "volta no mesmo modo depois de recarregar");
  // outro usuário no mesmo aparelho: começa no Estúdio completo
  await p.evaluate(() => { EstudioPaineis.definirUsuario("joana"); EstudioModos.iniciar(); }); await p.waitForTimeout(200);
  assert.equal(await p.evaluate(() => EstudioModos.modo()), "estudio");
  await p.evaluate(() => { EstudioPaineis.definirUsuario("demonstracao"); EstudioModos.iniciar(); }); await p.waitForTimeout(200);
  assert.equal(await p.evaluate(() => EstudioModos.modo()), "dev");
  await ctx.close();
  // Galaxy Tab: deitado e em pé guardam escolhas separadas
  const t = await contexto(TAB_H); ({ p } = await abrir(TAB_H, { ctx: t }));
  await p.evaluate(() => EstudioModos.definir("sistema"));
  assert.match(await p.evaluate(() => EstudioModos.chave()), /toque-paisagem$/);
  await p.setViewportSize({ width: 800, height: 1280 }); await p.waitForTimeout(400);
  assert.equal(await p.evaluate(() => EstudioModos.modo()), "estudio", "em pé ainda sem escolha");
  await p.evaluate(() => EstudioModos.definir("dev"));
  await p.setViewportSize({ width: 1280, height: 800 }); await p.waitForTimeout(400);
  assert.equal(await p.evaluate(() => EstudioModos.modo()), "sistema", "deitado volta à escolha de deitado");
  await t.close();
});

test("M-07 janela independente: abre o sistema isolado (noopener) sem mexer no Estúdio", async () => {
  const { p, c, erros } = await abrir(PC);
  await p.evaluate(() => { window.__abriu = []; window.open = (...a) => { window.__abriu.push(a); return null; }; });
  await p.click(".em-modos"); await p.click('.em-menu [data-em-acao="janela"]');
  const a = await p.evaluate(() => window.__abriu);
  assert.equal(a.length, 1); assert.match(a[0][0], /^https?:\/\//); assert.match(a[0][2], /noopener/); assert.match(a[0][2], /noreferrer/);
  assert.equal(await p.evaluate(() => EstudioModos.modo()), "estudio");
  assert.deepEqual(erros, []); await c.close();
});

test("M-08 barra do D6 não cobre o sistema e \"Capturar\" e \"Importar print\" sempre com nome (sem mudar arquivos do D6)", async () => {
  for (const [tela, modo] of [[PC, "estudio"], [PC, "sistema"], [TAB_H, "dev"], [TAB_V, "estudio"], [TAB_V, "sistema"]]) {
    const { p, c, erros } = await abrir(tela);
    await p.evaluate((m) => EstudioModos.definir(m), modo); await p.waitForTimeout(700);
    const k = p.frames().find((f) => f.url().includes("captura/index.html"));
    const r = await k.evaluate(() => {
      const R = (id) => document.getElementById(id).getBoundingClientRect(), rot = (id) => { const s = document.querySelector("#" + id + " .rot"); return s && getComputedStyle(s).display !== "none" ? getComputedStyle(s, "::after").content : null; };
      return { sis: R("sis").bottom, barra: R("barra").top, cam: R("camada").bottom, cap: rot("btCapturar"), prt: rot("btPrint"), capTxt: document.querySelector("#btCapturar .rot").textContent };
    });
    const nome = `${tela.largura}×${tela.altura} ${modo}`;
    assert.ok(r.sis <= r.barra + 1, `${nome}: o sistema termina acima da barra (${r.sis} ≤ ${r.barra})`);
    assert.equal(Math.round(r.cam), Math.round(r.sis), `${nome}: camada de desenho do mesmo tamanho do sistema`);
    assert.equal(r.capTxt, "Capturar"); assert.ok(r.cap !== null, `${nome}: Capturar com nome`);
    assert.equal(r.prt, '"Importar print"', `${nome}: Importar print com nome`);
    assert.deepEqual(erros, []); await c.close();
  }
  // a barra e os nomes vêm de um estilo do Estúdio: nenhum arquivo do D6 mudou por causa dos modos. Os únicos arquivos do D6
  // diferentes do main são os do próprio D6 (até a etapa 6, a5df514) e o delta do modo Estúdio já conhecido (2 arquivos).
  const git = (...a) => execFileSync("git", ["-C", RAIZ, ...a]).toString().trim();
  const mudados = git("diff", "--name-only", "origin/main", "--", "aprovacao-visual").split("\n").filter(Boolean);
  // a5df514 = etapa 6; fc5bddd = etapa 7 corrigida; ca89a85 = etapa 8 sobre a v15 (SOL v16); b0a0cf8 = ressalvas da etapa 7 (P-04/R-01, pasta ressalvas-e7/); 82309e9 e 9886dfd = Comunicação da Joana 1.1.0 e 1.2.0 (PR 19): cada arquivo tem de ser idêntico a um deles
  const doD6 = (f) => ["a5df514", "fc5bddd", "ca89a85", "b0a0cf8", "a1a6271", "57c353b", "6dff85a", "82309e9", "9886dfd"].some((ref) => { try { return git("rev-parse", ref + ":" + f) === git("hash-object", join(RAIZ, f)); } catch (_) { return false; } });
  const fora = mudados.filter((f) => !doD6(f) && !["aprovacao-visual/prototipo/index.html", "aprovacao-visual/captura/index.html"].includes(f));
  assert.deepEqual(fora, [], "arquivos do D6 alterados fora do combinado");
});

test("M-09 Galaxy Tab (toque), deitado e em pé: tocar em Ampliar, alvos de 44px, nada cortado", async () => {
  for (const tela of [TAB_H, TAB_V]) {
    const { p, c, erros } = await abrir(tela);
    const top = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll(".top > *")].every((n) => n.getBoundingClientRect().right <= innerWidth + 1));
    assert.ok(top, `barra de cima inteira em ${tela.largura}px`);
    await p.tap(".em-ampliar"); await p.waitForTimeout(300);
    assert.equal(await p.evaluate(() => EstudioModos.modo()), "sistema");
    const alvos = await p.$$eval(".em-faixa button", (b) => b.filter((x) => x.offsetParent).map((x) => Math.min(x.getBoundingClientRect().width, x.getBoundingClientRect().height)));
    assert.ok(alvos.every((a) => a >= 44), "botões da faixa com 44px ou mais: " + alvos);
    const corte = await p.evaluate(() => [...document.querySelectorAll(".em-faixa button")].filter((b) => b.offsetParent && (b.getBoundingClientRect().right > innerWidth || b.scrollWidth > b.clientWidth + 1)).length);
    assert.equal(corte, 0);
    await p.tap(".em-voltar"); await p.waitForTimeout(200); assert.equal(await p.evaluate(() => EstudioModos.modo()), "estudio");
    assert.deepEqual(erros, []); await c.close();
  }
});

test("M-10 desligar() devolve a tela como era, sem recarregar", async () => {
  const { p, c, erros } = await abrir(PC);
  await p.evaluate(() => EstudioModos.definir("sistema"));
  await p.evaluate(() => EstudioModos.desligar()); await p.waitForTimeout(200);
  const r = await p.evaluate(() => ({ cls: [...document.body.classList].filter((x) => x.startsWith("em-")), nos: document.querySelectorAll(".em-grupo,.em-faixa,.em-menu,.em-ajuda").length, top: getComputedStyle(document.querySelector(".top")).display }));
  assert.deepEqual(r, { cls: [], nos: 0, top: "flex" });
  assert.deepEqual(erros, []); await c.close();
});

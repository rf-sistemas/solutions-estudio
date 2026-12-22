// Alterações do Maestro (SOL20-BOTAO-01). Uso: node --test testes/alteracoes-maestro/alteracoes.test.mjs   (FOTOS=<pasta> grava os prints)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";
const RAIZ = new URL("../../", import.meta.url).pathname, FOTOS = process.env.FOTOS;
const C = createRequire(import.meta.url)(join(RAIZ, "alteracoes-maestro/alteracoes-core.js"));
const { chromium } = await import(join(process.env.PLAYWRIGHT || "/opt/node-tools/node_modules/playwright", "index.mjs"));
const PIL = { codigo: "SOL20-BOTAO-01", proposta: { fundo: "#1D4ED8", altura: 48 } }, por = "Renato";
const sha = (e) => C.atual(e).sha;

test("N-01 aprovar exige auditoria favorável; publicar exige aprovação e autorização", async () => {
  const e = await C.criar(PIL);
  for (const s of ["aguardando", "em_auditoria", "com_ressalvas"]) { C.auditar(e, s); assert.throws(() => C.aprovar(e, { sha: sha(e), por }), C.Recusa); }
  C.auditar(e, "favoravel");
  assert.throws(() => C.autorizar(e, { sha: sha(e), por, confirmado: true }), /aprovação/);
  assert.throws(() => C.publicarSimulado(e, { sha: sha(e), por }), /aprovação/);
  C.aprovar(e, { sha: sha(e), por });
  assert.equal(e.aprovacao.publicacao_autorizada, false);
  assert.throws(() => C.publicarSimulado(e, { sha: sha(e), por }), /autorização/);
  assert.throws(() => C.autorizar(e, { sha: sha(e), por }), /confirmação/);
  C.autorizar(e, { sha: sha(e), por, confirmado: true });
  C.publicarSimulado(e, { sha: sha(e), por });
  assert.equal(e.publicacao.simulada, true);
});
test("N-02 parecer retirado derruba aprovação e autorização, e elas não voltam sozinhas", async () => {
  const e = await C.criar(PIL); C.auditar(e, "favoravel"); C.aprovar(e, { sha: sha(e), por }); C.autorizar(e, { sha: sha(e), por, confirmado: true });
  C.auditar(e, "com_ressalvas"); C.auditar(e, "favoravel");
  const s = C.situacao(e); assert.equal(s.aprovada, false); assert.equal(s.podePublicar, false);
});
test("N-03 proposta nova pede nova auditoria e nova aprovação; decisão com SHA antigo é recusada", async () => {
  const e = await C.criar(PIL); C.auditar(e, "favoravel"); C.aprovar(e, { sha: sha(e), por }); const velho = sha(e);
  C.pedirAjuste(e, { sha: velho, por, texto: "mais baixo", valores: { altura: 44 } });
  assert.equal(C.situacao(e).aprovada, false); assert.throws(() => C.aprovar(e, { sha: velho, por }), C.Recusa);
  await C.novaProposta(e);
  assert.notEqual(sha(e), velho); assert.equal(C.situacao(e).auditoria, "aguardando");
  C.auditar(e, "favoravel"); assert.throws(() => C.aprovar(e, { sha: velho, por }), /mudou/);
});
test("N-04 ajuste inválido é recusado; estado guardado e adulterado não reabre", async () => {
  const e = await C.criar(PIL);
  for (const a of [{ texto: " " }, { texto: "alto", valores: { altura: 500 } }, { texto: "alto", valores: { altura: NaN } }, { texto: "cor", valores: { fundo: "red;x" } }]) assert.throws(() => C.pedirAjuste(e, { sha: sha(e), por, ...a }), C.Recusa);
  assert.ok(await C.reabrir(structuredClone(e), PIL));
  const m = structuredClone(e); m.propostas[0].estilo.altura = 60; assert.equal(await C.reabrir(m, PIL), null);
});

let srv, base, nav;
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
before(async () => {
  srv = createServer(async (q, r) => { try { const c = new URL(q.url, "http://x").pathname; const b = await readFile(join(RAIZ, c)); r.writeHead(200, { "content-type": T[extname(c)] || "application/octet-stream" }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0, "127.0.0.1");
  await new Promise((ok) => srv.once("listening", ok)); base = `http://127.0.0.1:${srv.address().port}/alteracoes-maestro/index.html`;
  nav = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
});
after(async () => { await nav?.close(); srv?.close(); });
async function abrir(vp = { width: 1366, height: 768 }, toque = false) {
  const ctx = await nav.newContext({ viewport: vp, hasTouch: toque, locale: "pt-BR", timezoneId: "America/Bahia" }), p = await ctx.newPage(); p.erros = []; p.fora = [];
  p.on("pageerror", (x) => p.erros.push(x.message)); p.on("console", (m) => m.type() === "error" && p.erros.push(m.text()));
  p.on("request", (q) => { if (q.method() !== "GET" || !q.url().startsWith(new URL(base).origin)) p.fora.push(q.url()); });
  await p.goto(base); await p.waitForSelector("html[data-pronto]"); return p;
}
const foto = (p, n, cheia = false) => FOTOS && p.screenshot({ path: join(FOTOS, n + ".png"), fullPage: cheia });
const limpo = async (p) => { assert.deepEqual(p.erros, []); assert.deepEqual(p.fora, []); await p.context().close(); };

test("T-01 o piloto é medido na tela: cinza 40 px → #1D4ED8 48 px, sem alteração não pedida", async () => {
  const p = await abrir();
  const med = (id) => p.$eval(`#${id} .botao`, (b) => [getComputedStyle(b).backgroundColor, b.getBoundingClientRect().height]);
  assert.deepEqual(await med("tAntes"), ["rgb(107, 114, 128)", 40]); assert.deepEqual(await med("tDepois"), ["rgb(29, 78, 216)", 48]);
  assert.equal(await p.locator(".mud").count(), 2); assert.match(await p.textContent("#efeito"), /nenhuma alteração não pedida/);
  await limpo(p);
});
test("T-02 três modos, destaque e divisória por arraste e teclado", async () => {
  const p = await abrir(); await foto(p, "01-lado-a-lado-notebook");
  await p.click("button[data-modo=divisoria]"); await p.mouse.move(5, 5); await foto(p, "02-divisoria-notebook");
  const q = await p.locator("#quadro").boundingBox(), v = async () => +(await p.getAttribute("#linha", "aria-valuenow"));
  await p.mouse.move(q.x + q.width * .8, q.y + 80); await p.mouse.down(); await p.mouse.move(q.x + q.width * .3, q.y + 80, { steps: 4 }); await p.mouse.up();
  assert.equal(await v(), 30); await p.focus("#linha"); await p.keyboard.press("ArrowRight"); assert.equal(await v(), 32);
  await p.keyboard.press("3"); assert.equal(await p.isVisible("#tAntes"), false); await p.click("#trocar"); assert.equal(await p.isVisible("#tAntes"), true); assert.equal(await p.isVisible("#tDepois"), false);
  await p.uncheck("#destacar"); assert.equal(await p.isVisible("#tAntes .aro"), false);
  await limpo(p);
});
test("T-03 aprovar não publica; publicar só abre depois da autorização; recarregar mantém", async () => {
  const p = await abrir(); assert.equal(await p.isDisabled("#btPublicar"), true);
  await p.click("#btAprovar"); assert.equal(await p.isDisabled("#btPublicar"), true); assert.match(await p.textContent("#trava"), /autorização/); await foto(p, "03-aprovada-publicacao-bloqueada");
  await p.click("#fAutorizar button"); assert.match(await p.textContent("#erro"), /confirmação/); assert.equal(await p.isDisabled("#btPublicar"), true);
  await p.check("#auConf"); await p.click("#fAutorizar button"); assert.equal(await p.isDisabled("#btPublicar"), false); await foto(p, "04-publicacao-autorizada");
  await p.reload(); await p.waitForSelector("html[data-pronto]"); assert.equal(await p.isDisabled("#btPublicar"), false);
  await p.click("#btPublicar"); assert.match(await p.textContent("#resumo"), /Nenhum sistema foi alterado/); assert.equal(await p.isDisabled("#btPublicar"), true);
  await limpo(p);
});
test("T-04 pedir ajuste gera Proposta 2, que volta para a auditoria; texto do pedido não vira HTML", async () => {
  const p = await abrir(); await p.click("#btAjuste"); await p.fill("#ajTexto", "Deixar com 44 px <img src=x>"); await p.fill("#ajAltura", "44");
  await p.reload(); await p.waitForSelector("html[data-pronto]"); assert.equal(await p.inputValue("#ajAltura"), "44"); await p.fill("#ajTexto", "Deixar o botão um pouco mais baixo, com 44 px"); await foto(p, "05-pedir-ajuste"); await p.fill("#ajTexto", "Deixar com 44 px <b>x</b>");
  await p.click("#fAjuste .a"); assert.equal(await p.isDisabled("#btAprovar"), true); assert.equal(await p.locator("#historico b b, #historico span b").count(), 0);
  await p.evaluate(() => { document.querySelector("#historico li span").textContent.includes("<b>x</b>") || console.error("texto do ajuste perdido"); });
  await p.click("#simNova"); await p.waitForFunction(() => document.getElementById("versao").value === "2");
  assert.equal(await p.$eval("#tDepois .botao", (b) => b.getBoundingClientRect().height), 44); assert.equal(await p.isDisabled("#btAprovar"), true); await foto(p, "06-proposta-2-aguardando-auditoria");
  await p.selectOption("#simAud", "favoravel"); assert.equal(await p.isDisabled("#btAprovar"), false);
  await p.selectOption("#versao", "1"); assert.equal(await p.isDisabled("#btAprovar"), true);
  await limpo(p);
});
test("T-05 auditoria com ressalvas bloqueia; tablet, celular e notebook sem corte lateral", async () => {
  for (const [n, vp] of [["07-tablet-paisagem", [1280, 800]], ["08-tablet-retrato", [800, 1280]], ["09-celular", [390, 844]]]) {
    const p = await abrir({ width: vp[0], height: vp[1] }, true); await foto(p, n, n[1] === "9");
    for (const m of ["lado", "divisoria", "alternar"]) { await p.click(`button[data-modo=${m}]`); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), n + " " + m); }
    await p.selectOption("#simAud", "com_ressalvas"); assert.equal(await p.isDisabled("#btAprovar"), true);
    if (n[1] === "7") { await p.click("button[data-modo=lado]"); await foto(p, "10-auditoria-com-ressalvas"); }
    await limpo(p);
  }
});

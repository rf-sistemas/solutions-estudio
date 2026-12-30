// D4 · menu da mensagem (30/12/2026): Responder, Copiar, Selecionar texto e Excluir mensagem.
// Chromium real sobre a SOL deste ramo; login e rota do D4 simulados (bancada do historico-caixa.test.mjs, lida dele). Dados fictícios; nada sai da máquina.
// Uso: node --test --test-concurrency=1 testes/joana-rapida/menu.test.mjs      (FOTOS=<pasta> grava os PNGs)
import { test } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { pathToFileURL } from "node:url";
const RAIZ = new URL("../../", import.meta.url).pathname, orig = fs.readFileSync(RAIZ + "testes/joana-rapida/historico-caixa.test.mjs", "utf8"), fim = orig.indexOf("\nfor (const tela of Object.keys(TELAS)) test("), raizTxt = 'new URL("../../", import.meta.url).pathname';
assert.ok(fim > 0 && orig.split(raizTxt).length === 2, "a bancada do D7 mudou");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "menu-")), arq = path.join(tmp, "bancada.mjs");
fs.writeFileSync(arq, orig.slice(0, fim).replace(raizTxt, JSON.stringify(RAIZ)) + "\nexport { aparelho, aba, pronta, fio, quieto, projeto, foto, PNG };\n");
const { aparelho, aba, pronta, fio, quieto, projeto, foto, PNG } = await import(pathToFileURL(arq).href); fs.rmSync(tmp, { recursive: true });

const P = "DEM-20261229-MENU0001", LINHA = '<script src="paineis/estudio-menu.js">';
const RESPOSTA = "Pronto. O D3 aprovou a **lista de aniversários**. Nada foi publicado.";
function cenario() {
  const ev = (seq, tipo, autor, texto, hora) => ({ prot: P, seq, tipo, autor, por: autor === "solicitante" ? "Renato" : "joana", texto, em: "2026-12-29T" + hora + "Z" });
  return [ev(11, "pedido", "solicitante", "Joana, crie a lista de aniversários de exemplo, com testes.", "22:34:00"), ev(13, "resposta_joana", "joana", "Certo. Vou passar para o D1 e depois para a auditoria do D3.", "22:35:20"),
    ev(15, "mensagem_solicitante", "solicitante", "Quando ficar pronto, me avise por aqui.", "22:38:00"), ev(20, "resposta_joana", "joana", RESPOSTA, "22:46:30")];
}
/** responder: liga o data-responder, como ficará depois da mudança na função da Joana */
async function abrir(tela = "tablet-paisagem", { responder = true } = {}) {
  const { c, d4 } = await aparelho(tela); d4.ev = cenario(); d4.seq = 100;
  await c.grantPermissions(["clipboard-read", "clipboard-write"]);
  const html = fs.readFileSync(RAIZ + "index.html", "utf8"); assert.equal(html.split(LINHA).length, 2, "a linha do menu não está no index.html");
  if (responder) await c.route((u) => u.pathname === "/index.html", (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: html.replace(LINHA, LINHA.replace(">", ' data-responder="1">')) }));
  const { p, erros } = await aba(c); await quieto(p, 4); return { c, d4, p, erros };
}
const msg = (p, texto) => p.locator("#fio > .m", { hasText: texto }).last();
/** dedo de verdade (CDP): encosta, espera e solta */
async function segurar(p, loc, ms = 700, mover = 0, lado = 0) {
  await loc.scrollIntoViewIfNeeded(); const b = await loc.boundingBox(), s = await p.context().newCDPSession(p), x = b.x + Math.min(120, b.width / 2), y = b.y + b.height / 2;
  await s.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  if (mover || lado) for (let i = 1; i <= 6; i++) await s.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + (lado * i) / 6, y: y + (mover * i) / 6 }] });
  await p.waitForTimeout(ms); await s.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await p.waitForTimeout(150);
}
const itens = (p) => p.locator(".mn-item").allInnerTexts();
const item = (p, nome) => p.locator(".mn-item", { hasText: nome }).click();
const copiado = (p) => p.evaluate(() => navigator.clipboard.readText());

for (const tela of ["tablet-paisagem", "tablet-retrato"]) test("MN-01 " + tela + ": segurar abre o menu com as quatro opções, dentro da tela; soltar não aciona nada; tocar fora fecha", async () => {
  const { c, p, erros } = await abrir(tela); await segurar(p, msg(p, "Nada foi publicado"));
  assert.deepEqual(await itens(p), ["Responder", "Copiar", "Selecionar texto", "Excluir mensagem"]);
  const r = await p.locator(".mn-menu").boundingBox(), v = p.viewportSize(); assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.width <= v.width && r.y + r.height <= v.height, "o menu saiu da tela");
  assert.ok((await p.locator(".mn-item").first().boundingBox()).height >= 44); await foto(p, "menu-" + tela);
  await p.touchscreen.tap(5, v.height / 2); assert.equal(await p.locator(".mn-menu").count(), 0); assert.deepEqual(erros, []); await c.close();
});

test("MN-02 toque curto e rolar com o dedo não abrem o menu", async () => {
  const { c, p, erros } = await abrir(); await segurar(p, msg(p, "Nada foi publicado"), 150); assert.equal(await p.locator(".mn-menu").count(), 0);
  await segurar(p, msg(p, "Nada foi publicado"), 700, 60); assert.equal(await p.locator(".mn-menu").count(), 0);
  await segurar(p, msg(p, "Nada foi publicado"), 700, 0, 60); assert.equal(await p.locator(".mn-menu").count(), 0, "arrastar de lado (a conversa não rola nesse sentido) abriu o menu"); assert.deepEqual(erros, []); await c.close();
});

test("MN-10 tela baixa: o menu abre embaixo do dedo, e soltar não escolhe a opção que ficou ali; o toque seguinte escolhe", async () => {
  const { c, p, erros } = await abrir(); await p.evaluate(() => EstudioCaixa.ocultar()); await p.setViewportSize({ width: 1280, height: 340 }); const m = msg(p, "me avise por aqui"); await m.scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
  await p.evaluate(() => { window.__c = []; window.addEventListener("click", (e) => __c.push(e.target.closest(".mn-item") ? "opção" : "fora"), true); });
  const b = await m.boundingBox(), s = await c.newCDPSession(p), x = b.x + b.width - 60, y = b.y + b.height / 2;
  await s.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }); await p.waitForTimeout(700); await s.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await p.waitForTimeout(250);
  assert.deepEqual(await p.evaluate(() => __c), ["opção"], "o cenário mudou: a opção não está mais embaixo do dedo");
  assert.equal(await p.locator(".mn-menu").count(), 1, "soltar o dedo escolheu uma opção"); assert.equal(await p.locator("#mnCaixa").count(), 0);
  await p.locator(".mn-excluir").tap(); assert.equal(await p.locator(".mn-janela").count(), 1); assert.deepEqual(erros, []); await c.close();
});

test("MN-11 mover o dedo ou a caneta desiste, mesmo quando o navegador não avisa que a pessoa está arrastando", async () => {
  const { c, p, erros } = await abrir(), m = msg(p, "Nada foi publicado");
  const caneta = (dx) => m.evaluate(async (x, dx) => { const e = (t, a) => x.dispatchEvent(new PointerEvent(t, { bubbles: true, isPrimary: true, pointerType: "pen", clientX: 700 + a, clientY: 480 })); e("pointerdown", 0); e("pointermove", dx); await new Promise((ok) => setTimeout(ok, 700)); }, dx);
  await caneta(40); assert.equal(await p.locator(".mn-menu").count(), 0); await caneta(3); assert.equal(await p.locator(".mn-menu").count(), 1, "tremer o dedo não pode impedir o menu"); assert.deepEqual(erros, []); await c.close();
});

test("MN-03 notebook: botão direito e “⋯” abrem; setas, Enter e Esc funcionam; com trecho selecionado vale o menu do navegador", async () => {
  const { c, p, erros } = await abrir("notebook-1366"), m = msg(p, "Nada foi publicado");
  await m.click({ button: "right" }); assert.equal((await itens(p)).length, 4); await p.keyboard.press("Escape"); assert.equal(await p.locator(".mn-menu").count(), 0);
  await m.hover(); await m.locator(".mn-mais").click(); await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter"); assert.equal(await copiado(p), "Pronto. O D3 aprovou a lista de aniversários. Nada foi publicado.");
  await m.locator(".corpo").selectText(); await m.click({ button: "right", position: { x: 60, y: 45 } }); assert.equal(await p.locator(".mn-menu").count(), 0); assert.deepEqual(erros, []); await c.close();
});

test("MN-04 responder: citação acima da caixa, enviada junto, mostrada como citação; copiar e recarregar", async () => {
  const { c, p, d4, erros } = await abrir(); await segurar(p, msg(p, "Nada foi publicado")); await item(p, "Responder");
  assert.match(await p.locator(".mn-barra").innerText(), /Respondendo a Joana · 29\/12 às 19:46\s+Pronto\. O D3 aprovou a lista/); await p.fill("#txt", "Pode publicar amanhã?"); await foto(p, "respondendo");
  await p.click("#btEnv"); await quieto(p, 6);
  const LIN = `[Em resposta a Joana, 29/12 às 19:46, ${P}#20: “Pronto. O D3 aprovou a lista de aniversários. Nada foi publicado.”]\n\nPode publicar amanhã?`;
  assert.equal(d4.posts.length, 1); assert.equal(d4.posts[0].texto, LIN); assert.equal(await p.inputValue("#txt"), ""); assert.equal(await p.locator(".mn-barra").count(), 0);
  const minha = p.locator("#fio > .m.c").last(); assert.equal(await minha.locator(".corpo").evaluate((x) => x.textContent), LIN, "o texto registrado mudou na tela: o histórico deixaria de reconhecer o envio"); assert.equal((await minha.locator(".corpo").innerText()).trim(), "Pode publicar amanhã?"); assert.match(await minha.locator(".mn-cit").innerText(), /^Joana · 29\/12 às 19:46/); await foto(p, "respondida");
  await segurar(p, minha.locator(".corpo")); await item(p, "Copiar"); assert.equal(await copiado(p), "Pode publicar amanhã?");
  await p.reload(); await pronta(p); await quieto(p, 6); assert.equal(await p.locator("#fio > .m.c > .mn-cit").count(), 1); assert.equal((await fio(p)).at(-2)[1], "Pode publicar amanhã?");
  await p.fill("#txt", "outra"); await p.click("#btEnv"); await quieto(p, 8); assert.equal(d4.posts[1].texto, "outra", "a citação foi parar na mensagem seguinte"); assert.deepEqual(erros, []); await c.close();
});

test("MN-05 responder: desistir no ×, trocar de projeto e “+ Nova” não levam a citação; citação longa é cortada e sem quebra do formato", async () => {
  const { c, p, d4, erros } = await abrir("notebook-1366"); const responder = async () => { await msg(p, "Nada foi publicado").click({ button: "right" }); await item(p, "Responder"); };
  await responder(); await p.click(".mn-x"); await p.fill("#txt", "sem citação"); await p.click("#btEnv"); await quieto(p, 6); assert.equal(d4.posts[0].texto, "sem citação");
  await responder(); await projeto(p, "outro"); await p.waitForTimeout(500); assert.equal(await p.locator(".mn-barra").count(), 0); await projeto(p, "teste"); await quieto(p, 6); assert.equal(await p.locator(".mn-barra").count(), 1);
  await p.click("#btNova"); await p.waitForTimeout(400); assert.equal(await p.locator(".mn-barra").count(), 0); await p.reload(); await pronta(p); await quieto(p, 6);
  d4.ev.push({ prot: P, seq: ++d4.seq, tipo: "resposta_joana", autor: "joana", por: "joana", texto: "Ela disse “sim”] e\n\n" + "muito texto ".repeat(40), em: new Date().toISOString() }); await p.evaluate(() => EstudioJoana.buscar()); await quieto(p, 7);
  await msg(p, "Ela disse").click({ button: "right" }); await item(p, "Responder"); await p.fill("#txt", "certo"); await p.click("#btEnv"); await quieto(p, 9);
  const t = d4.posts.at(-1).texto, m = await p.evaluate((t) => { const x = EstudioMenu.CIT.exec(t); return x && [x[4], t.slice(x[0].length)]; }, t); assert.ok(m, "a linha saiu do formato: " + t); assert.ok(m[0].length <= 161 && m[0].endsWith("…")); assert.equal(m[1], "certo"); assert.deepEqual(erros, []); await c.close();
});

test("MN-06 sem rede: a resposta fica pendente uma vez, com a citação, e chega igual quando a rede volta; recusada, volta para a caixa com a citação", async () => {
  const { c, p, d4, erros } = await abrir("notebook-1366"); d4.postFalha = true; await msg(p, "Nada foi publicado").click({ button: "right" }); await item(p, "Responder"); await p.fill("#txt", "pode seguir"); await p.click("#btEnv");
  await p.waitForSelector("#fio > [data-entrega=pendente]"); assert.equal(await p.inputValue("#txt"), ""); assert.equal(await p.locator(".mn-barra").count(), 0); assert.equal(await p.locator("#fio > [data-entrega=pendente] > .mn-cit").count(), 1);
  await p.locator("#fio > [data-entrega=pendente] [data-ee=editar]").click(); assert.equal(await p.inputValue("#txt"), "pode seguir"); assert.equal(await p.locator(".mn-barra").count(), 1);
  await p.click("#btEnv"); await p.waitForSelector("#fio > [data-entrega=pendente]"); d4.postFalha = false; await p.evaluate(() => dispatchEvent(new Event("online"))); await quieto(p, 6);
  assert.equal(d4.posts.length, 1); assert.match(d4.posts[0].texto, /^\[Em resposta a Joana, .*”\]\n\npode seguir$/);
  d4.recusa = 422; await msg(p, "Nada foi publicado").click({ button: "right" }); await item(p, "Responder"); await p.fill("#txt", "recusada"); await p.click("#btEnv"); await p.waitForFunction(() => !document.getElementById("btEnv").disabled);
  assert.equal(await p.inputValue("#txt"), "recusada"); assert.equal(await p.locator(".mn-barra").count(), 1); assert.deepEqual(erros, []); await c.close();
});

test("MN-07 excluir: pede confirmação, some só da tela, nada vai ao servidor, desfazer volta, recarregar mantém; outra pessoa vê tudo", async () => {
  const { c, p, erros } = await abrir(), escritas = []; p.on("request", (r) => { if (!["GET", "OPTIONS"].includes(r.method()) && /estudio-joana/.test(r.url())) escritas.push(r.url()); });
  const excluir = async (t) => { await segurar(p, msg(p, t)); await item(p, "Excluir mensagem"); };
  await excluir("Nada foi publicado"); assert.match(await p.locator(".mn-janela").innerText(), /a ordem continua valendo/); await foto(p, "excluir"); await p.locator(".mn-janela button", { hasText: "Cancelar" }).tap(); assert.equal((await fio(p)).length, 4);
  await excluir("Nada foi publicado"); await p.locator(".mn-perigo").tap(); await quieto(p, 3); await p.locator("#mnDesfazer button").tap(); await quieto(p, 4);
  await excluir("me avise por aqui"); await p.locator(".mn-perigo").tap(); await quieto(p, 3); await p.reload(); await pronta(p); await quieto(p, 3); await p.waitForTimeout(800); assert.ok(!(await fio(p)).some((x) => /me avise/.test(x[1])));
  const g = await p.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith("sol_ocultas"))); assert.deepEqual(g, [["sol_ocultas_v1:u-1", JSON.stringify([P + "#15"])]], "guardou mais que o número da mensagem");
  assert.deepEqual(escritas, []); await p.evaluate(() => { sessao.user = { ...sessao.user, id: "u-2" }; EstudioMenu.restaurar("x"); }); assert.equal((await fio(p)).length, 4); assert.deepEqual(erros, []); await c.close();
});

test("MN-08 selecionar texto: janela com o texto inteiro, copia o trecho escolhido ou tudo", async () => {
  const { c, p, erros } = await abrir(); await segurar(p, msg(p, "Nada foi publicado")); await item(p, "Selecionar texto"); assert.equal(await p.locator(".mn-texto").innerText(), "Pronto. O D3 aprovou a lista de aniversários. Nada foi publicado."); await foto(p, "selecionar");
  await p.evaluate(() => { const n = document.querySelector(".mn-texto").firstChild, r = document.createRange(); r.setStart(n, 0); r.setEnd(n, 6); getSelection().removeAllRanges(); getSelection().addRange(r); });
  await p.locator(".mn-janela button", { hasText: "Copiar" }).tap(); assert.equal(await copiado(p), "Pronto"); await p.locator(".mn-janela button", { hasText: "Selecionar tudo" }).tap(); await p.locator(".mn-janela button", { hasText: "Copiar" }).tap(); assert.match(await copiado(p), /^Pronto\. O D3.*publicado\.$/);
  await p.locator(".mn-janela button", { hasText: "Fechar" }).tap(); assert.equal(await p.locator("#mnCaixa").count(), 0); assert.deepEqual(erros, []); await c.close();
});

test("MN-09 como está no index.html: sem Responder, e o envio não muda", async () => {
  const { c, p, d4, erros } = await abrir("tablet-paisagem", { responder: false }); await segurar(p, msg(p, "Nada foi publicado")); assert.deepEqual(await itens(p), ["Copiar", "Selecionar texto", "Excluir mensagem"]); await item(p, "Copiar");
  await p.fill("#txt", "certo, obrigado"); await p.click("#btEnv"); await quieto(p, 6); assert.equal(d4.posts[0].texto, "certo, obrigado");
  const LIN = `[Em resposta a Joana, ${P}#20: “x”]\n\nsim`; await p.evaluate((t) => EstudioCaixa.devolver(t), LIN); assert.equal(await p.inputValue("#txt"), LIN, "desligado, o menu mexeu na caixa"); assert.equal(await p.locator(".mn-barra").count(), 0); assert.deepEqual(erros, []); await c.close();
});

test("MN-12 notebook: o botão direito sobre um link da mensagem deixa o menu do navegador; ao lado do link, abre este", async () => {
  const { c, p, erros } = await abrir("notebook-1366"), m = msg(p, "Nada foi publicado"); await m.evaluate((x) => { const a = document.createElement("a"); a.href = "https://exemplo.invalid/"; a.innerHTML = "<b>link de exemplo</b>"; x.append(a); window.__p = []; window.addEventListener("contextmenu", (e) => __p.push(e.defaultPrevented)); });
  await m.locator("a b").click({ button: "right" }); assert.equal(await p.locator(".mn-menu").count(), 0); await p.keyboard.press("Escape");
  await m.locator(".q").click({ button: "right" }); assert.equal(await p.locator(".mn-menu").count(), 1); assert.deepEqual(await p.evaluate(() => __p), [false, true]); assert.deepEqual(erros, []); await c.close();
});

test("MN-13 mostrar excluídas: só aparece quando há alguma nesta conversa; traz todas de volta, também depois de recarregar", async () => {
  const { c, p, erros } = await abrir("tablet-paisagem", { responder: false }); const excluir = async (t) => { await segurar(p, msg(p, t)); await item(p, "Excluir mensagem"); await p.locator(".mn-perigo").tap(); };
  await excluir("me avise por aqui"); await quieto(p, 3); await excluir("Vou passar para o D1"); await quieto(p, 2); await p.evaluate(() => localStorage.setItem("sol_ocultas_v1:u-1", JSON.stringify(["DEM-20261229-OUTRA001#9", ...EstudioMenu.ocultas()])));
  await p.reload(); await pronta(p); await quieto(p, 2); await segurar(p, msg(p, "Nada foi publicado")); assert.deepEqual(await itens(p), ["Copiar", "Selecionar texto", "Excluir mensagem", "Mostrar as 2 excluídas"]); await foto(p, "mostrar-excluidas");
  await item(p, "Mostrar as 2"); await quieto(p, 4); assert.deepEqual(await p.evaluate(() => EstudioMenu.ocultas()), ["DEM-20261229-OUTRA001#9"], "mexeu na de outra conversa");
  await segurar(p, msg(p, "Nada foi publicado")); assert.equal((await itens(p)).length, 3); assert.deepEqual(erros, []); await c.close();
});

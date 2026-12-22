// Tela da assinatura no tamanho do Galaxy Tab S9. Uso: node --test testes/assinatura-maestro/tela.test.mjs   (FOTOS=<pasta> grava os prints)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";
const RAIZ = new URL("../../", import.meta.url).pathname, FOTOS = process.env.FOTOS;
const { chromium } = await import(join(process.env.PLAYWRIGHT || "/opt/node-tools/node_modules/playwright", "index.mjs"));
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png" };
// Tab S9: 2560×1600 px; na densidade padrão da Samsung a página tem cerca de 1205×753. "barra" desconta a barra do navegador.
const DEITADO = { width: 1205, height: 753 }, DEPE = { width: 753, height: 1205 }, BARRA = { width: 1205, height: 640 };
let srv, base, nav;
before(async () => { srv = createServer(async (q, r) => { try { const c = new URL(q.url, "http://x").pathname, b = await readFile(join(RAIZ, c)); r.writeHead(200, { "content-type": T[extname(c)] || "application/octet-stream" }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0, "127.0.0.1");
  await new Promise((ok) => srv.once("listening", ok)); base = `http://localhost:${srv.address().port}/assinatura-maestro/index.html`; nav = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] }); });
after(async () => { await nav?.close(); srv?.close(); });
async function abrir(h = "", vp = DEITADO) {
  const c = await nav.newContext({ viewport: vp, hasTouch: true, deviceScaleFactor: 2, locale: "pt-BR", timezoneId: "America/Bahia" }), p = await c.newPage(); p.erros = []; p.urls = [];
  p.on("pageerror", (e) => p.erros.push(e.message)); p.on("console", (m) => m.type() === "error" && p.erros.push(m.text())); p.on("request", (q) => p.urls.push(q.method() + " " + q.url()));
  await p.goto(base + (h && "#" + h)); await p.waitForSelector("html[data-pronto]"); return p;
}
const livre = (p) => p.waitForFunction(() => !document.body.dataset.ocupado && !document.getElementById("folha").open);
const fim = async (p) => { assert.deepEqual(p.erros, []); assert.deepEqual(p.urls.filter((u) => !u.startsWith("GET " + new URL(base).origin) && !/ (data|about|blob):/.test(u)), []); await p.context().close(); };
const foto = async (p, n) => FOTOS && (await p.waitForTimeout(400), p).screenshot({ path: join(FOTOS, n + ".png") });
const titulos = (p) => p.locator("#etapas h3").allTextContents();

test("V-01 caminho completo com toque: aprovar, autorizar, e só a confirmação fecha a publicação", async () => {
  const p = await abrir("", DEPE); assert.deepEqual(await titulos(p), ["Solicitar ajuste", "Aprovar alteração", "Autorizar publicação", "Aguardando publicação"]); assert.equal(await p.locator("#etapas .bt").count(), 2); await foto(p, "01-decidir-vertical");
  await p.tap("[data-acao=aprovar]"); await foto(p, "02-folha-aprovar-vertical"); await p.tap("#fForm button.v"); await p.waitForSelector("[data-r=ok]"); await foto(p, "03-digital-simulada-vertical"); await p.tap("[data-r=ok]"); await livre(p);
  assert.equal((await titulos(p))[1], "Alteração aprovada"); assert.equal(await p.isVisible("[data-acao=autorizar_publicacao]"), true); assert.equal(await p.locator("#folha[open]").count(), 0, "não encadeia a segunda assinatura"); await foto(p, "04-aprovada-vertical");
  await p.tap("[data-acao=autorizar_publicacao]"); await p.tap("#fForm button.a"); await p.tap("[data-r=ok]"); await livre(p); assert.equal((await titulos(p))[2], "Publicação autorizada"); assert.match(await p.textContent("#etapas li:nth-child(4)"), /^Aguardando publicação/); await foto(p, "14-aguardando-publicacao-vertical");
  await p.tap("#simPublicar"); await livre(p); assert.match(await p.textContent("#etapas li:nth-child(4)"), /^Aguardando publicação.*começou às/); assert.equal(await p.isVisible("#voltar"), false); await foto(p, "15-publicacao-iniciada-vertical");
  await p.tap("#simPublicar"); await livre(p); assert.match(await p.textContent("#etapas li:nth-child(4)"), /^Publicação concluída.*Confirmada às/); await p.tap("#historico summary"); assert.equal(await p.locator("#historico li").count(), 4); await foto(p, "16-publicacao-concluida-vertical"); await fim(p);
});
test("V-02 ajuste: valida, assina, trava a decisão e recebe a versão nova", async () => {
  const p = await abrir(); await p.tap("[data-acao=pedir_ajuste]"); await p.tap("#fForm button.a"); assert.match(await p.textContent(".falha"), /5 letras/);
  await p.fill("#ajTexto", "Deixar um pouco mais baixo <b>x</b>"); await p.fill("#ajAltura", "44"); await p.tap("#fForm button.a"); await p.tap("[data-r=cancelar]"); await livre(p); assert.match(await p.textContent("#aviso"), /Assinatura cancelada/);
  await p.tap("[data-acao=assinar]"); assert.equal(await p.inputValue("#ajAltura"), "44", "o texto digitado não se perde"); await p.fill("#ajTexto", "Deixar um pouco mais baixo"); await foto(p, "06-folha-ajuste-horizontal"); await p.tap("#fForm button.a"); await p.tap("[data-r=ok]"); await livre(p);
  assert.equal((await titulos(p))[0], "Ajuste solicitado"); assert.equal(await p.locator("#etapas .bt").count(), 0); await p.tap("#simNova"); await livre(p); await p.waitForFunction(() => document.getElementById("mudancas").textContent.includes("44 px")); assert.equal(await p.locator("#etapas .bt").count(), 2); await fim(p);
});
test("V-03 cada situação de autorização tem aviso próprio e nenhum botão de decidir aberto", async () => {
  const casos = { vencida: [/prazo para autorizar venceu/, "abrir"], cancelada: [/Assinatura cancelada/, "assinar"], cancelada_central: [/cancelada na Central/, "abrir"], recusada: [/Assinatura recusada/, "assinar"], invalidada: [/A versão mudou/, "abrir"], sem_resposta: [/Sem resposta/, "repetir"] };
  let i = 7; for (const [n, [texto, acao]] of Object.entries(casos)) { const p = await abrir(n, i % 2 ? DEITADO : DEPE); assert.match(await p.textContent("#aviso"), texto, n); assert.equal(await p.locator(`#aviso [data-acao=${acao}]`).count(), 1, n); assert.equal(await p.locator("#etapas .bt").count(), 0, n); assert.doesNotMatch((await titulos(p)).join(), /autorizada/, n);
    await foto(p, String(i++).padStart(2, "0") + "-" + n.replace("_", "-") + (i % 2 ? "-vertical" : "-horizontal")); await p.tap("#aviso .bt"); if (acao === "assinar") assert.equal(await p.locator("#folha[open]").count(), 1); else await livre(p); await fim(p); }
});
test("V-04 cabe no Tab S9: sem corte lateral, botões de decidir visíveis sem rolar e com 48 px ou mais", async () => {
  for (const vp of [DEITADO, DEPE, BARRA, { width: 1280, height: 800 }, { width: 800, height: 1280 }]) for (const h of ["decidir", "aprovada", "invalidada", "autorizada", "iniciada", "concluida", "novo_ajuste", "desistencia"]) {
    const p = await abrir(h, vp), r = await p.evaluate(() => ({ lado: document.documentElement.scrollWidth <= innerWidth, bts: [...document.querySelectorAll(".decidir .bt")].filter((b) => b.offsetParent).map((b) => { const c = b.getBoundingClientRect(); return [c.height, c.bottom <= innerHeight]; }) }));
    assert.ok(r.lado, h + vp.width); for (const [a, dentro] of r.bts) { assert.ok(a >= 48); assert.ok(dentro, `${h} ${vp.width}×${vp.height}`); } if (h === "decidir" && vp === DEITADO) await foto(p, "00-decidir-horizontal");
    for (const m of ["lado", "alternar"]) { await p.tap(`button[data-modo=${m}]`); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); } await fim(p);
  }
});
test("V-05 a prévia não carrega a passkey verdadeira; ela funciona com o autenticador virtual do Chrome", async () => {
  const p = await abrir(); assert.equal(p.urls.some((u) => /assinador-passkey/.test(u)), false);
  const c = await p.context().newCDPSession(p); await c.send("WebAuthn.enable"); await c.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  const r = await p.evaluate(async () => { const { assinarComPasskey } = await import("./assinador-passkey.mjs"), b = (x) => btoa(String.fromCharCode(...new Uint8Array(x))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const k = await navigator.credentials.create({ publicKey: { challenge: new Uint8Array(32), rp: { id: "localhost", name: "teste" }, user: { id: new Uint8Array(8), name: "t", displayName: "t" }, pubKeyCredParams: [{ type: "public-key", alg: -7 }], authenticatorSelection: { userVerification: "required" } } });
    const a = await assinarComPasskey("texto de teste", { rp: "localhost", credencial: b(k.rawId) }); return { a, desafio: b(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("texto de teste"))), id: b(k.rawId) }; });
  const cli = JSON.parse(Buffer.from(r.a.cliente, "base64url")); assert.deepEqual([cli.type, cli.challenge, r.a.credencial], ["webauthn.get", r.desafio, r.id]); assert.equal(Buffer.from(r.a.autenticador, "base64url")[32] & 4, 4, "verificação da pessoa"); assert.ok(r.a.assinatura.length > 80); await fim(p);
});
test("V-06 depois de aprovar: pedir novo ajuste ou desistir, com assinatura, e o histórico continua na tela", async () => {
  let p = await abrir("aprovada"); assert.equal(await p.isVisible("#voltar"), true); assert.match(await p.textContent("#voltar"), /simuladas/); await foto(p, "17-aprovada-opcoes-horizontal");
  await p.tap("[data-acao=novo_ajuste]"); await p.tap("#fForm button.a"); assert.match(await p.textContent(".falha"), /5 letras/); await p.fill("#ajTexto", "Deixar um pouco mais baixo"); await p.fill("#ajAltura", "44"); await foto(p, "18-folha-novo-ajuste-horizontal"); await p.tap("#fForm button.a"); await p.tap("[data-r=ok]"); await livre(p);
  let t = await titulos(p); assert.deepEqual([t[0], t[1], t[3]], ["Novo ajuste solicitado", "Aprovação retirada", "Aguardando publicação"]); assert.match(await p.textContent("#historico"), /Alteração aprovada retirada depois.*Novo ajuste solicitado/s); assert.equal(await p.isVisible("#historico li"), true); await foto(p, "19-novo-ajuste-horizontal");
  await p.tap("#simNova"); await livre(p); assert.equal(await p.locator("#etapas .bt").count(), 2); assert.equal(await p.locator("#historico li").count(), 2); await fim(p);
  p = await abrir("autorizada", DEPE); await p.tap("[data-acao=desistir]"); await foto(p, "20-folha-desistir-vertical"); await p.tap("#fForm button.p"); await p.tap("[data-r=cancelar]"); await livre(p); assert.match(await p.textContent("#aviso"), /desistência não foi registrada/); assert.equal((await titulos(p))[2], "Publicação autorizada");
  await p.tap("[data-acao=assinar]"); await p.fill("#sairTexto", "Vou manter o botão atual"); await p.tap("#fForm button.p"); await p.tap("[data-r=ok]"); await livre(p); t = await titulos(p); assert.deepEqual([t[1], t[3]], ["Você desistiu da alteração", "Sem publicação"]); assert.equal(await p.locator("#historico li").count(), 3); assert.equal(await p.isDisabled("#simPublicar"), true); await foto(p, "21-desistencia-vertical"); await fim(p);
});

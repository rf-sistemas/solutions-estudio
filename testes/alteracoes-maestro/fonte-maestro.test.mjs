// Fonte real do Maestro (desligada) com leituras de TESTE. Uso: node --test testes/alteracoes-maestro/fonte-maestro.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { leitura, registro, tela, sha, COMMIT } from "./leitura-exemplo.mjs";
const RAIZ = new URL("../../", import.meta.url).pathname, FOTOS = process.env.FOTOS;
const { chromium } = await import(join(process.env.PLAYWRIGHT || "/opt/node-tools/node_modules/playwright", "index.mjs"));
let srv, base, nav;
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
before(async () => {
  srv = createServer(async (q, r) => { try { const c = new URL(q.url, "http://x").pathname, b = await readFile(join(RAIZ, c)); r.writeHead(200, { "content-type": T[extname(c)] || "application/octet-stream" }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0, "127.0.0.1");
  await new Promise((ok) => srv.once("listening", ok)); base = `http://127.0.0.1:${srv.address().port}/alteracoes-maestro/`;
  nav = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
});
after(async () => { await nav?.close(); srv?.close(); });
// envio: null (só leitura), "ok" ou "falha"
async function abrir(dados, envio = null, vp = { width: 1366, height: 768 }) {
  const ctx = await nav.newContext({ viewport: vp, locale: "pt-BR", timezoneId: "America/Bahia" }), p = await ctx.newPage(); p.erros = []; p.pedidos = [];
  p.on("pageerror", (x) => p.erros.push(x.message)); p.on("request", (q) => p.pedidos.push(q.url())); p.bloqueados = [];
  p.on("requestfailed", (q) => { if (q.failure().errorText === "csp") p.bloqueados.push(q.url()); });
  if (dados) await p.addInitScript(([d, envio]) => { if (window.top !== window) return; window.LEITURA = d; window.ENVIOS = []; window.MAESTRO_ADAPTADOR = { ler: async () => window.LEITURA, ...(envio ? { enviar: async (x) => { window.ENVIOS.push(x); if (envio === "falha") throw new Error("rede"); } } : {}) }; }, [dados, envio]);
  await p.goto(base + "integracao.html"); await p.waitForSelector("html[data-pronto]"); return p;
}
const fim = async (p) => { assert.deepEqual(p.erros, []); assert.deepEqual(p.pedidos.filter((u) => !p.bloqueados.includes(u) && !u.startsWith(new URL(base).origin) && !/^(data|about|blob):/.test(u)), []); await p.context().close(); };
const foto = (p, n) => FOTOS && p.screenshot({ path: join(FOTOS, n + ".png") });
const atualizar = async (p, m) => { await p.evaluate((x) => { window.LEITURA = { ...window.LEITURA, ...x }; }, m); await p.click("#btAtualizar"); await p.waitForTimeout(400); };

test("F-01 sem adaptador a integração fica desligada, sem simulação nem dados fictícios", async () => {
  const p = await abrir(null); assert.equal(await p.isVisible("#vazio"), true); assert.match(await p.textContent("#vazioTxt"), /ainda não foi feita/);
  assert.equal(await p.isVisible(".decisao"), false); assert.equal(await p.locator("#sim").count(), 0);
  assert.equal(p.pedidos.some((u) => /piloto|fonte-simulada/.test(u)), false); await foto(p, "11-integracao-desligada"); await fim(p);
});
test("F-02 a prévia simulada não carrega a fonte real", async () => {
  const p = await nav.newPage(), u = []; p.on("request", (q) => u.push(q.url())); await p.goto(base + "index.html"); await p.waitForSelector("html[data-pronto]");
  assert.equal(u.some((x) => /fonte-maestro/.test(x)), false); assert.equal(await p.evaluate(() => typeof FonteMaestro), "undefined"); await p.close();
});
test("F-03 leitura válida: mede as duas telas entregues e fica só leitura sem o envio ligado", async () => {
  const p = await abrir(leitura()); assert.equal(await p.locator(".mud").count(), 2);
  const t = await p.textContent("#mudancas"); for (const x of ["#6B7280", "#1D4ED8", "40 px", "48 px"]) assert.ok(t.includes(x), x); assert.match(await p.textContent("#efeito"), /nenhuma alteração não pedida/);
  for (const b of ["#btAprovar", "#btAjuste", "#btPublicar"]) assert.equal(await p.isDisabled(b), true, b); assert.match(await p.textContent("#trava"), /Somente leitura/);
  await foto(p, "12-dados-no-formato-real");
  await p.click("button[data-modo=divisoria]"); const larg = await p.$eval("#tDepois", (t) => [t.clientWidth, t.querySelector("iframe").getBoundingClientRect().width]); assert.ok(Math.abs(larg[0] - larg[1]) < 3, "a tela usa a largura toda: " + larg); await foto(p, "13-formato-real-divisoria"); await fim(p);
});
test("F-04 leitura adulterada, de outro formato ou de origem simulada é recusada", async () => {
  const l = leitura(), ruins = { hash: { ...l, propostas: [{ ...l.propostas[0], html: l.propostas[0].html + " " }] }, formato: { ...l, formato: "X/9" }, origem: { ...l, origem: "simulacao" }, ciclo: { ...l, ciclo: { situacao: "constructor" } }, prova: { ...l, decisao: { ...registro("aprovada"), prova: null } }, commit: { ...l, propostas: [{ ...l.propostas[0], commit: "abc" }] } };
  for (const [n, d] of Object.entries(ruins)) { const p = await abrir(d, "ok"); assert.match(await p.textContent("#vazioTxt"), /Leitura recusada/, n); assert.equal(await p.isVisible("#btAprovar"), false, n); await fim(p); }
});
test("F-05 aprovar envia uma decisão com commit, SHA-256 e chave; a tela só marca aprovada quando a leitura trouxer o registro", async () => {
  const p = await abrir(leitura(), "ok"); await p.click("#btAprovar"); await p.waitForTimeout(100);
  const [d, ...mais] = await p.evaluate(() => ENVIOS); assert.equal(mais.length, 0);
  assert.deepEqual([d.formato, d.tipo, d.commit, d.sha256], ["DECISAO-MAESTRO/1", "aprovar", COMMIT.p1, sha(tela("#1D4ED8", 48))]); assert.match(d.chave, /^[0-9a-f-]{36}$/); assert.equal("por" in d, false);
  assert.match(await p.textContent("#passos"), /Sua aprovaçãoPendente/); assert.match(await p.textContent("#trava"), /Aguardando o registro/); assert.equal(await p.isDisabled("#btAprovar"), true);
  await atualizar(p, { lido_em: new Date().toISOString(), decisao: registro("aprovada") });
  assert.match(await p.textContent("#passos"), /Sua aprovaçãoAprovada/); assert.equal(await p.isDisabled("#btPublicar"), true);
  await p.check("#auConf"); await p.click("#fAutorizar button"); await p.waitForTimeout(100); assert.equal((await p.evaluate(() => ENVIOS))[1].tipo, "autorizar_publicacao");
  await atualizar(p, { autorizacao: registro("autorizada", COMMIT.p1, 0) });
  assert.match(await p.textContent("#passos"), /publicarAutorizada/); assert.equal(await p.isDisabled("#btPublicar"), true, "publicar nunca abre nesta tela"); await fim(p);
});
test("F-06 parecer ou decisão de outro commit, decisão anterior ao parecer e leitura velha não valem", async () => {
  const casos = [[{ parecer: { ...leitura().parecer, commit: COMMIT.p2 } }, /auditoria/], [{ parecer: { ...leitura().parecer, resultado: "CORRIGIR" } }, /auditoria/], [{ ciclo: { situacao: "em_decisao" } }, /auditoria/], [{ lido_em: new Date(Date.now() - 11 * 60e3).toISOString() }, /10 minutos/], [{ lido_em: new Date(Date.now() + 5 * 60e3).toISOString() }, /10 minutos/]];
  for (const [m, trava] of casos) { const p = await abrir(leitura(m), "ok"); assert.equal(await p.isDisabled("#btAprovar"), true); assert.match(await p.textContent("#trava"), trava); await fim(p); }
  for (const d of [registro("aprovada", COMMIT.p2), registro("aprovada", COMMIT.p1, 9)]) { const p = await abrir(leitura({ decisao: d }), "ok"); assert.match(await p.textContent("#passos"), /Sua aprovaçãoPendente/); await fim(p); }
});
test("F-07 envio que falha não marca nada; ajuste leva o texto e os valores", async () => {
  const p = await abrir(leitura(), "falha"); await p.click("#btAprovar"); await p.waitForFunction(() => document.getElementById("erro").textContent); assert.match(await p.textContent("#erro"), /não foi confirmado/); assert.match(await p.textContent("#passos"), /Sua aprovaçãoPendente/); await fim(p);
  const q = await abrir(leitura(), "ok"); await q.click("#btAjuste"); await q.fill("#ajTexto", "Mais baixo"); await q.fill("#ajAltura", "44"); await q.click("#fAjuste .a"); await q.waitForTimeout(100);
  const [d] = await q.evaluate(() => ENVIOS); assert.deepEqual([d.tipo, d.texto, d.valores], ["pedir_ajuste", "Mais baixo", { altura: 44 }]); await fim(q);
});
test("F-08 alteração não pedida aparece; script, rede e HTML nos textos não executam", async () => {
  const mau = tela("#1D4ED8", 48).replace("<h1>", '<h1 style="color:#B91C1C">').replace("</table>", '</table><script>top.INVADIU=1</script><img src="https://exemplo.invalid/x.png" onerror="top.INVADIU=1">');
  const l = leitura({ demanda: { codigo: "TESTE-02", titulo: "<img src=x onerror=INVADIU=1>", tela: "Teste" }, historico: [{ em: new Date().toISOString(), quem: "<b>x</b>", texto: "<img src=x onerror=INVADIU=1>" }] }, mau);
  l.anterior.html = l.anterior.html.replace("</table>", '</table><script>top.INVADIU=1</script><img src="https://exemplo.invalid/x.png" onerror="top.INVADIU=1">'); l.anterior.sha256 = sha(l.anterior.html);
  const p = await abrir(l); assert.match(await p.textContent("#mudancas"), /Cor do texto.*Não pedida/); assert.equal(await p.evaluate(() => window.INVADIU), undefined); assert.ok(p.bloqueados.length > 0, "a imagem externa é barrada pela CSP"); assert.equal(await p.locator("#historico img, h1 img").count(), 0); await fim(p);
});
test("F-09 pedido não feito é apontado; tablet e celular sem corte lateral", async () => {
  for (const vp of [{ width: 1280, height: 800 }, { width: 800, height: 1280 }, { width: 390, height: 844 }]) {
    const p = await abrir(leitura({}, tela("#1D4ED8", 40)), null, vp); assert.match(await p.textContent("#mudancas"), /Altura.*Pedida, não feita/);
    for (const m of ["lado", "divisoria", "alternar"]) { await p.click(`button[data-modo=${m}]`); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), vp.width + m); } await fim(p);
  }
});

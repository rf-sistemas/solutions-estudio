// SOL v13 (D7) — correções do parecer do D5 80c063d sobre a SOL v12: A-1, I-1, I-2, I-3, F-1, F-2 e R-1.
// Navegador real (Chromium), servidor em 127.0.0.1, Supabase SIMULADO por interceptação (nada sai da máquina; o
// estudio-motor é respondido aqui e contado). Uso: node --test testes/parecer-d5/parecer.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

const RAIZ = new URL("../../", import.meta.url).pathname;
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const { chromium } = await import(PW);
const CHROME = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".png": "image/png", ".css": "text/css", ".webmanifest": "application/manifest+json" };
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGP8z8Dwn4GBgYGJgYGBAQAh9gIDXb5NAQAAAABJRU5ErkJggg==";
const PROJETOS = [
  { id: "aaa", sigla: "AA", nome: "Projeto A (teste)", codigo: "AAA", versao: 3, cor: "#2f6bff", repo: "x/a", arquivo: "index.html", site: "", ordem: 1, ativo: true },
  { id: "bbb", sigla: "BB", nome: "Projeto B (teste)", codigo: "BBB", versao: 7, cor: "#e5484d", repo: "x/b", arquivo: "index.html", site: "", ordem: 2, ativo: true },
];
const USU = { a: { access_token: "tA", user: { email: "usuario.a@teste.invalid", user_metadata: { usuario: "usuario.a", nome: "Usuário A" } } },
  b: { access_token: "tB", user: { email: "usuario.b@teste.invalid", user_metadata: { usuario: "usuario.b", nome: "Usuário B" } } } };

let srv, base, nav, troca = {};
before(async () => {
  srv = createServer((q, r) => {
    const cam = decodeURIComponent(new URL(q.url, "http://x").pathname);
    if (cam in troca) { r.writeHead(200, { "Content-Type": "text/javascript", "Cache-Control": "no-store" }); return r.end(troca[cam]); }
    const f = join(RAIZ, cam);
    if (!f.startsWith(RAIZ) || !existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "Content-Type": TIPOS[extname(f)] || "application/octet-stream", "Cache-Control": "no-store" }); r.end(readFileSync(f));
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${srv.address().port}`;
  nav = await chromium.launch({ executablePath: CHROME });
});
after(async () => { await nav?.close(); srv?.close(); });

async function contexto(usuario, { motorOk = true } = {}) {
  const c = await nav.newContext({ viewport: { width: 1400, height: 820 } });
  c.motor = []; c.motorOk = motorOk;
  await c.route((u) => !u.href.startsWith(base), (r) => {
    const q = r.request(), u = q.url();
    if (!/supabase\.co/.test(u)) return r.abort();
    if (u.includes("/functions/v1/estudio-motor")) { c.motor.push(q.postData() || ""); return /"acao"\s*:\s*"pedido"/.test(q.postData() || "") && !c.motorOk ? r.fulfill({ status: 500, json: { erro: "falhou" } }) : r.fulfill({ json: { pedido: null, mensagens: [], versoes: [] } }); }
    if (u.includes("/rest/v1/projetos")) return r.fulfill({ json: PROJETOS });
    if (u.includes("/rest/v1/")) return r.fulfill({ json: [] });
    if (/painel/.test(u)) {   // como o estudio-painel: SHA-256 dos bytes recebidos; 422 se o sha256 informado não bater
      const b = JSON.parse(q.postData() || "{}"); if (b.acao !== "anexo_enviar") return r.fulfill({ json: {} });
      c.anexos = (c.anexos || 0) + 1;
      const real = createHash("sha256").update(Buffer.from(b.conteudo_base64 || "", "base64")).digest("hex");
      if (b.sha256 && b.sha256 !== real) return r.fulfill({ status: 422, json: { erro: "sha256 não confere com o conteúdo" } });
      return r.fulfill({ status: 201, json: { ok: true, anexo: { id: c.anexos, nome: b.nome, sha256: real } } });
    }
    return r.fulfill({ json: {} });
  });
  // a sessão de teste entra só na 1ª abertura da aba (depois de Sair, a SOL v14 recarrega e mostra a tela de entrada)
  if (usuario) await c.addInitScript((s) => { if (window.top === window && !sessionStorage.getItem("__sessao_teste")) { sessionStorage.setItem("__sessao_teste", "1"); sessionStorage.setItem("sol_sessao", JSON.stringify(s)); } }, USU[usuario]);
  return c;
}
async function entrar(c, caminho = "/index.html") {
  const p = await c.newPage(), erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(base + caminho); await p.waitForSelector("#devp", { state: "attached", timeout: 15000 }); await p.waitForTimeout(600);
  return { p, erros };
}
async function aba(p, a, trecho) {
  await p.evaluate(() => { if (document.body.classList.contains("semdev")) EstudioPaineis.reabrir("dev"); });
  await p.evaluate((a) => document.querySelector(`#abas [data-a="${a}"]`).click(), a);
  await p.waitForFunction((t) => [...document.querySelectorAll("iframe")].some((f) => f.src.includes(t) && f.contentDocument && f.contentDocument.readyState === "complete" && (f.contentWindow.SolD6 || f.contentWindow.SolCaptura)), trecho, { timeout: 15000 });
  await p.waitForTimeout(600); return p.frames().find((f) => f.url().includes(trecho));
}
const chavesD6 = (p) => p.evaluate(() => Object.keys(localStorage).filter((k) => /^sol-d6-|^sol_rascunho_v1:/.test(k)).sort());
const entrarComo = (p, u) => p.evaluate((s) => { sessao = s; sessionStorage.setItem("sol_sessao", JSON.stringify(s)); document.getElementById("login").style.display = "none"; return iniciar(); }, USU[u]);
const projetoAbrir = (p, id) => p.evaluate((id) => document.querySelector(`#listaProj [data-p="${id}"]`).click(), id);

test("A-1 ditado com privacidade do D6: módulo carregado, microfone desligado até a pessoa escolher, sem SpeechRecognition direto", async () => {
  const fonte = readFileSync(join(RAIZ, "index.html"), "utf8");
  assert.match(fonte, /aprovacao-visual\/ditado\/ditado-privado\.js/); assert.doesNotMatch(fonte, /new SR\(\)/);
  const c = await contexto("a"); const { p, erros } = await entrar(c);
  const r = await p.evaluate(() => ({ mod: !!window.DitadoPrivado, estado: document.getElementById("tMic").dataset.ditado }));
  assert.deepEqual(r, { mod: true, estado: "desligado" });
  assert.deepEqual(erros, []); await c.close();
});

test("I-1 Sair apaga do aparelho marcações, imagens, áudios, rascunhos e print pendente; as telas do D6 esvaziam e voltam no próximo login", async () => {
  const c = await contexto("a"); const { p, erros } = await entrar(c);
  await aba(p, "d6", "prototipo/index.html");
  await p.evaluate((png) => D6NoEstudio.enviar({ tipo: "importar", dados: { imagem: "data:image/png;base64," + png, projeto: "AAA", versao: 3, metodo: "print" } }), PNG);
  await p.waitForTimeout(1200); await aba(p, "cap", "captura/index.html");
  await p.evaluate(() => caches.open("sol-compartilhado-v1").then((ch) => ch.put("/aprovacao-visual/captura/compartilhado/zz", new Response("x"))));
  assert.ok((await chavesD6(p)).length >= 1, "havia dados do D6");
  await Promise.all([p.waitForEvent("load"), p.evaluate(() => { document.getElementById("txt").value = "texto da pessoa A"; sair(""); })]);   // v14: Sair recarrega
  await p.waitForSelector("#login", { state: "visible" }); await p.waitForTimeout(600);
  const r = await p.evaluate(async () => ({ chaves: Object.keys(localStorage).filter((k) => /^sol-d6-|^sol_rascunho_v1:/.test(k)), caches: await caches.keys(),
    quadros: [window.D6NoEstudio && D6NoEstudio.quadro, window.CapturaNoEstudio && CapturaNoEstudio.quadro].filter(Boolean).length, txt: (document.getElementById("txt") || { value: "" }).value }));
  assert.deepEqual(r.chaves, []); assert.ok(!r.caches.includes("sol-compartilhado-v1")); assert.equal(r.quadros, 0, "página nova: nenhuma tela do D6 carregada"); assert.equal(r.txt, "");
  await entrarComo(p, "b"); await p.waitForTimeout(900);
  const f = await aba(p, "d6", "prototipo/index.html");
  assert.equal(await f.evaluate(() => SolD6.T.eu), "usuario.b");
  assert.deepEqual(erros, []); await c.close();
});

test("I-2 marcações separadas por usuário E projeto: A não aparece em B e volta ao abrir A de novo", async () => {
  const c = await contexto("a"); const { p, erros } = await entrar(c);
  await projetoAbrir(p, "aaa"); await p.waitForTimeout(900);
  let f = await aba(p, "d6", "prototipo/index.html");
  await p.evaluate((png) => D6NoEstudio.enviar({ tipo: "importar", dados: { imagem: "data:image/png;base64," + png, projeto: "AAA", versao: 3, metodo: "print" } }), PNG);
  await p.waitForTimeout(1200);
  const revsA = await f.evaluate(() => Object.keys(SolD6.T.revs));
  assert.ok(revsA.length >= 2, "revisão nova em A: " + revsA);
  await projetoAbrir(p, "bbb"); await p.waitForTimeout(1200);
  f = await aba(p, "d6", "prototipo/index.html");
  const revsB = await f.evaluate(() => Object.values(SolD6.T.revs).map((r) => r.exportar().titulo || ""));
  assert.equal(revsB.length, 1); assert.doesNotMatch(revsB.join(), /AAA/);
  await projetoAbrir(p, "aaa"); await p.waitForTimeout(1200);
  f = await aba(p, "d6", "prototipo/index.html");
  assert.deepEqual(await f.evaluate(() => Object.keys(SolD6.T.revs)), revsA, "A continua com as suas marcações");
  assert.ok((await chavesD6(p)).some((k) => /:usuario\.a:AAA$/.test(k)) && (await chavesD6(p)).some((k) => /:usuario\.a:BBB$/.test(k)));
  assert.deepEqual(erros, []); await c.close();
});

test("I-3 + D-2 (v14) print que chegou na tela de entrada é descartado na hora: ninguém recebe, nem confirmando; aviso depois do login", async () => {
  const c = await contexto(null); const p = await c.newPage();
  await p.goto(base + "/index.html"); await p.evaluate(() => caches.open("sol-compartilhado-v1").then((ch) => ch.put("/aprovacao-visual/captura/compartilhado/printx", new Response("x"))));
  await p.goto(base + "/index.html?compartilhado=printx"); await p.waitForSelector("#login", { state: "visible" }); await p.waitForTimeout(400);
  assert.equal(await p.evaluate(() => EstudioCompartilhar.pendente()), null, "descartado ainda na tela de entrada");
  await entrarComo(p, "b"); await p.waitForTimeout(1500);
  const r = await p.evaluate(async () => ({ src: window.CapturaNoEstudio && CapturaNoEstudio.quadro ? CapturaNoEstudio.quadro.src : "", cartao: !!document.querySelector(".ec-cartao"),
    noCache: !!(await (await caches.open("sol-compartilhado-v1")).match("/aprovacao-visual/captura/compartilhado/printx")), aviso: document.getElementById("aviso").textContent }));
  assert.doesNotMatch(r.src, /compartilhado=/); assert.equal(r.cartao, false, "sem cartão 'Ele é seu?'"); assert.equal(r.noCache, false, "apagado do cache");
  assert.match(r.aviso, /descartado por segurança/);
  await c.close();
});

test("I-3 print que chegou com a pessoa A no Estúdio nunca vai para B; print velho (mais de 10 min) não vai para ninguém", async () => {
  const c = await contexto("a"); const { p } = await entrar(c, "/index.html?compartilhado=printdea");
  await p.waitForTimeout(800);   // com A logado: é entregue a A
  assert.match(await p.evaluate(() => CapturaNoEstudio.quadro.src), /compartilhado=printdea/);
  // simula: chegou com A, mas quem está no Estúdio agora é B
  await p.evaluate(() => sessionStorage.setItem("sol_compartilhado_pendente", JSON.stringify({ id: "printdea2", em: Date.now(), dono: "usuario.a" })));
  await Promise.all([p.waitForEvent("load"), p.evaluate(() => sair(""))]); await p.waitForSelector("#login", { state: "visible" });
  await entrarComo(p, "b"); await p.waitForTimeout(400);
  await p.evaluate(() => { sessionStorage.setItem("sol_compartilhado_pendente", JSON.stringify({ id: "printdea2", em: Date.now(), dono: "usuario.a" })); EstudioCompartilhar.tentar(); });
  await p.evaluate(() => sessionStorage.setItem("sol_compartilhado_pendente", JSON.stringify({ id: "velho", em: Date.now() - 11 * 60000, dono: null })));
  await p.evaluate(() => EstudioCompartilhar.tentar()); await p.waitForTimeout(300);
  const r = await p.evaluate(() => ({ src: CapturaNoEstudio.quadro ? CapturaNoEstudio.quadro.src : "", pend: sessionStorage.getItem("sol_compartilhado_pendente"), cartao: !!document.querySelector(".ec-cartao") }));
  assert.doesNotMatch(r.src, /printdea2|velho/); assert.equal(r.pend, null); assert.equal(r.cartao, false);
  await c.close();
});

test("F-1 o que vem do D6 é RASCUNHO: não aparece como PEDIDO; volta depois de recarregar e de envio que falhou; sai só com a confirmação do Motor", async () => {
  const c = await contexto("a", { motorOk: false }); const { p, erros } = await entrar(c);
  const f = await aba(p, "d6", "prototipo/index.html");
  await f.evaluate((png) => parent.postMessage({ origem: "sol-d6", tipo: "mensagem", dados: { texto: "ajuste do botão X", imagem: "data:image/png;base64," + png } }, location.origin), PNG);
  const k = await aba(p, "cap", "captura/index.html");
  await k.evaluate(() => parent.postMessage({ origem: "sol-d6-captura", tipo: "pedido", dados: { texto: "pedido pela captura", anexos: [] } }, location.origin));
  await p.waitForTimeout(700);
  const st = () => p.evaluate(() => ({ txt: document.getElementById("txt").value, pend: E.pendentes.map((x) => x.f.name), pedidos: [...document.querySelectorAll("#fio .m.c")].filter((m) => /ajuste do botão X|pedido pela captura/.test(m.innerText)).length, r: (EstudioRascunho.pendentes() || { itens: [] }).itens.length }));
  let s = await st();
  assert.equal(s.pedidos, 0, "nada enviado como mensagem do solicitante sem envio (antes: rótulo PEDIDO)"); assert.match(s.txt, /ajuste do botão X[\s\S]*pedido pela captura/); assert.deepEqual(s.pend, ["imagem-marcada.png"]); assert.equal(s.r, 2);
  assert.equal(c.motor.filter((x) => /"pedido"/.test(x)).length, 0, "nenhum envio automático ao Motor");
  await p.reload(); await p.waitForSelector("#devp", { state: "attached" }); await p.waitForTimeout(1200);
  s = await st(); assert.match(s.txt, /ajuste do botão X/); assert.deepEqual(s.pend, ["imagem-marcada.png"], "rascunho voltou depois de recarregar");
  await p.click("#btEnv"); await p.waitForTimeout(1500);
  s = await st(); assert.match(s.txt, /ajuste do botão X/, "envio falhou: o rascunho volta para a caixa"); assert.equal(s.r, 2);
  // Sair com rascunho pendente: o 1º toque só avisa
  await p.evaluate(() => sair("")); assert.equal(await p.evaluate(() => getComputedStyle(document.getElementById("login")).display), "none", "1º Sair não saiu");
  c.motorOk = true; await p.click("#btEnv"); await p.waitForTimeout(1500);
  s = await st(); assert.equal(s.r, 0, "confirmado pelo Motor: rascunho resolvido"); assert.equal(s.txt, "");
  assert.deepEqual(erros, []); await c.close();
});

test("F-2 captura no Estúdio começa com o projeto real; no endereço oficial, as telas do D6 sozinhas não mostram dados de exemplo", async () => {
  const c = await contexto("a"); const { p } = await entrar(c);
  const k = await aba(p, "cap", "captura/index.html");
  const r = await k.evaluate(() => ({ est: SolCaptura.T.estudio, cad: SolCaptura.T.cadastro, url: SolCaptura.T.url, txt: document.body.innerText }));
  assert.ok(r.est && r.est.projeto !== "EXE", JSON.stringify(r.est)); assert.deepEqual(r.cad, []); assert.doesNotMatch(r.url, /sistema-exemplo/); assert.doesNotMatch(r.txt, /Sistema Exemplo|fictíci/);
  await c.close();
  // endereço oficial simulado (o mesmo arquivo servido como se fosse rf-sistemas.github.io)
  const o = await nav.newContext();
  await o.route("https://rf-sistemas.github.io/**", (rt) => { const cam = new URL(rt.request().url()).pathname.replace(/^\/solutions-estudio/, ""); const f = join(RAIZ, cam);
    return existsSync(f) ? rt.fulfill({ body: readFileSync(f), contentType: TIPOS[extname(f)] || "application/octet-stream" }) : rt.fulfill({ status: 404 }); });
  await o.route((u) => !u.href.startsWith("https://rf-sistemas.github.io"), (rt) => rt.abort());
  const q = await o.newPage();
  for (const pg of ["prototipo/index.html", "captura/index.html"]) {
    await q.goto("https://rf-sistemas.github.io/solutions-estudio/aprovacao-visual/" + pg); await q.waitForTimeout(500);
    const t = await q.evaluate(() => document.body.innerText);
    assert.match(t, /funciona dentro do Solutions Estúdio/, pg); assert.doesNotMatch(t, /Ana Lima|Clínica Horizonte|Sistema Exemplo/, pg);
  }
  await q.goto("https://rf-sistemas.github.io/solutions-estudio/aprovacao-visual/prototipo/index.html?demo=1"); await q.waitForTimeout(500);
  assert.ok(await q.evaluate(() => !!window.SolD6), "?demo=1 continua como demonstração");
  await o.close();
});

test("R-1 reversão: o desligador tira o service worker e o cache de prints; o script de reversão só mostra os passos sem --executar", async () => {
  troca = {}; const c = await nav.newContext(); await c.route((u) => !u.href.startsWith(base), (r) => r.abort());
  const p = await c.newPage(); await p.goto(base + "/aprovacao-visual/captura/sistema-exemplo/index.html");
  await p.evaluate(async () => { await navigator.serviceWorker.register("/sw.js"); await navigator.serviceWorker.ready; });
  await p.reload(); await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  await p.evaluate(() => caches.open("sol-compartilhado-v1").then((ch) => ch.put("/aprovacao-visual/captura/compartilhado/x1", new Response("print"))));
  troca = { "/sw.js": readFileSync(join(RAIZ, "paineis/sw-desligar.js"), "utf8") };
  await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
  await p.waitForTimeout(1500); await p.reload(); await p.waitForTimeout(800);
  const e = await p.evaluate(async () => ({ regs: (await navigator.serviceWorker.getRegistrations()).length, caches: await caches.keys() }));
  troca = {}; await c.close();
  assert.deepEqual(e, { regs: 0, caches: [] });
  const s = execFileSync("bash", [join(RAIZ, "paineis/reverter.sh"), "v11"], { cwd: RAIZ, env: { ...process.env, MERGE_V13: "abc1234" }, encoding: "utf8" });
  assert.match(s, /git revert --no-edit -m 1 abc1234/); assert.match(s, /sw-desligar\.js > sw\.js/); assert.match(s, /nada foi feito/);
});

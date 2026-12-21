// D7 — preparação pedida em 20/12 21:25Z: ensaio da etapa 7 do D6 e Aprovar/Publicar separados. Supabase SIMULADO.
// Uso: node --test testes/etapa7/preparacao.test.mjs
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
  c.motor = []; c.motorOk = motorOk; c.versao = 4; c.previa = "<html><head></head><body><h1>Prévia 1</h1></body></html>";
  await c.route((u) => !u.href.startsWith(base), (r) => {
    const q = r.request(), u = q.url();
    if (!/supabase\.co/.test(u)) return r.abort();
    if (u.includes("/functions/v1/estudio-motor")) { const b = JSON.parse(q.postData() || "{}"); c.motor.push(b);
      if (b.acao === "aprovar") return r.fulfill({ json: { pedido: { id: 21, etapa: 5, versao: c.versao }, versoes: [], mensagens: ["publicado"] } });
      return r.fulfill({ json: b.projeto === "aaa" ? { pedido: { id: 21, etapa: 4, versao: c.versao, titulo: "pedido A", previa_url: "https://previa.supabase.co/p21.html" }, mensagens: [], versoes: [] } : { pedido: null, mensagens: [], versoes: [] } }); }
    if (u.includes("previa.supabase.co")) return r.fulfill({ contentType: "text/html", body: c.previa });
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



const publicacoes = (c) => c.motor.filter((m) => m.acao === "aprovar").length;
async function previa(p) {
  await projetoAbrir(p, "aaa"); await p.waitForTimeout(900);
  await p.evaluate(() => { if (document.body.classList.contains("semdev")) EstudioPaineis.reabrir("dev"); E.aba = "previa"; telaConversaAbas(); });
  await p.waitForSelector("#btAp"); await p.waitForFunction(() => !!E.previaSha, null, { timeout: 5000 }); await p.waitForTimeout(200);
}
const estadoTxt = (p) => p.textContent("#apEstado");

test("E7-01 Publicar sem aprovar não publica: o Motor não é chamado e a pessoa é orientada a aprovar", async () => {
  const c = await contexto("a"); const { p, erros } = await entrar(c); p.on("dialog", (d) => d.accept());
  await previa(p);
  assert.deepEqual(await p.$$eval(".acoes .bt", (b) => b.map((x) => x.textContent.trim()).filter((t) => /Aprovar|Publicar|ajuste/.test(t))), ["Pedir ajuste", "✓ Aprovar", "Publicar"]);
  await p.click("#btAp"); await p.waitForTimeout(500);
  assert.equal(publicacoes(c), 0); assert.match(await p.textContent("#aviso"), /Publicar só depois de aprovar/);
  assert.deepEqual(erros, []); await c.close();
});

test("E7-02 Aprovar não publica; Publicar depois da aprovação chama o Motor uma vez", async () => {
  const c = await contexto("a"); const { p, erros } = await entrar(c); const dialogos = []; p.on("dialog", (d) => { dialogos.push(d.message()); d.accept(); });
  await previa(p);
  await p.click("#btAprovar"); await p.waitForTimeout(300);
  assert.equal(publicacoes(c), 0, "aprovar não publica"); assert.match(dialogos[0], /Aprovar NÃO publica/); assert.match(await estadoTxt(p), /Aprovada por usuario\.a[\s\S]*não publicada/);
  const reg = await p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith("sol_aprovacao_v1:")))));
  assert.equal(reg.versao, 4); assert.match(reg.previa_sha256, /^[0-9a-f]{64}$/); assert.equal(reg.publicacao_autorizada, false);
  await p.click("#btAp"); await p.waitForTimeout(600);
  assert.equal(publicacoes(c), 1); assert.match(dialogos[1], /Publicar AAA v4/);
  assert.deepEqual(erros, []); await c.close();
});

test("E7-03 a aprovação vale só para a versão e o conteúdo aprovados; Pedir ajuste retira", async () => {
  const c = await contexto("a"); const { p } = await entrar(c); p.on("dialog", (d) => d.accept());
  await previa(p); await p.click("#btAprovar"); await p.waitForTimeout(200);
  c.previa = "<html><head></head><body><h1>Prévia 2 (outra)</h1></body></html>"; await previa(p);
  assert.match(await estadoTxt(p), /conteúdo da prévia mudou/); await p.click("#btAp"); await p.waitForTimeout(300); assert.equal(publicacoes(c), 0);
  await p.click("#btAprovar"); await p.waitForTimeout(200); c.versao = 5; await previa(p);
  assert.match(await estadoTxt(p), /mudou de versão/); await p.click("#btAp"); await p.waitForTimeout(300); assert.equal(publicacoes(c), 0);
  await p.click("#btAprovar"); await p.waitForTimeout(200); assert.match(await estadoTxt(p), /Aprovada/);
  await p.click("#btAj"); await p.waitForTimeout(200); assert.match(await estadoTxt(p), /Ainda não aprovada/);
  await p.click("#btAp"); await p.waitForTimeout(300); assert.equal(publicacoes(c), 0);
  await c.close();
});

test("E7-04 ajuste pedido na comparação do D6 aparece no aviso de Aprovar; Sair apaga a aprovação", async () => {
  const c = await contexto("a"); const { p } = await entrar(c); const dialogos = []; p.on("dialog", (d) => { dialogos.push(d.message()); d.accept(); });
  await previa(p);
  await p.evaluate(() => document.dispatchEvent(new CustomEvent("comparacao:decisao", { detail: { decisao: "ajustar", id: "A1" } })));
  await p.click("#btAprovar"); await p.waitForTimeout(200); assert.match(dialogos[0], /1 ajuste\(s\) pedido\(s\) na comparação/);
  await Promise.all([p.waitForEvent("load"), p.evaluate(() => sair(""))]); await p.waitForSelector("#login", { state: "visible" });
  assert.deepEqual(await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("sol_aprovacao_v1:"))), []);
  await c.close();
});

test("E7-05 etapa 7 (fc5bddd) integrada: a marcação abre com a produtividade do D6; atalhos do Estúdio e do D6 não colidem", async () => {
  const c = await contexto("a"); const { p, erros } = await entrar(c);
  const f = await aba(p, "d6", "prototipo/index.html");
  assert.match(f.url(), /embutido=1&produtividade=1/);
  await p.waitForTimeout(800); assert.ok(await f.evaluate(() => !!window.ProdutividadeD6), "camada de produtividade do D6 carregada");
  await f.evaluate(() => document.body.focus());
  await p.keyboard.press("l"); await p.waitForTimeout(200);   // L = lupa no D6 (sem Alt): o Estúdio não reage
  assert.equal(await p.evaluate(() => document.body.classList.contains("cmp-aberto")), false);
  await p.keyboard.press("Alt+v"); await p.waitForTimeout(600);
  assert.equal(await p.evaluate(() => document.body.classList.contains("cmp-aberto")), true, "Alt+V do Estúdio com o foco no D6");
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  assert.deepEqual(erros, []); await c.close();
});

test("E7-06 E7-7: Sair mantém os atalhos personalizados da pessoa e apaga o resto do D6 e o armazém de imagens/áudios", async () => {
  const c = await contexto("a"); const { p } = await entrar(c);
  await p.evaluate(() => new Promise((ok) => { const r = indexedDB.open("sol-d6-armazem"); r.onsuccess = () => { r.result.close(); ok(); }; r.onerror = ok; }));
  await p.evaluate(() => { localStorage.setItem("sol-d6-estudio-atalhos-v1:usuario.a", JSON.stringify({ lupa: "q" })); localStorage.setItem("sol-d6-caso-teste", "x"); });
  await Promise.all([p.waitForEvent("load"), p.evaluate(() => sair(""))]); await p.waitForSelector("#login", { state: "visible" });
  const r = await p.evaluate(async () => ({ atalhos: localStorage.getItem("sol-d6-estudio-atalhos-v1:usuario.a"), caso: localStorage.getItem("sol-d6-caso-teste"),
    bancos: indexedDB.databases ? (await indexedDB.databases()).map((d) => d.name) : [] }));
  assert.equal(r.atalhos, JSON.stringify({ lupa: "q" }), "atalhos da pessoa ficam");
  assert.equal(r.caso, null, "o resto do D6 sai");
  assert.ok(!r.bancos.includes("sol-d6-armazem"), "armazém do D6 apagado: " + r.bancos.join(","));
  await c.close();
});

// SOL v14 (D7) — parecer do D5 36fc512 (D-1 a D-5), rascunho no mesmo projeto, etapa 5 (comparação) e etapa 6 (anexos) do D6.
// Navegador real (Chromium), Supabase SIMULADO por interceptação (nada sai da máquina). Uso: node --test testes/v14/v14.test.mjs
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


const PNG2 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const sairE = async (p, msg = "") => { await Promise.all([p.waitForEvent("load"), p.evaluate((m) => sair(m), msg)]); await p.waitForSelector("#login", { state: "visible" }); await p.waitForTimeout(300); };
const ditado = (p) => p.evaluate(() => ({ g: localStorage.getItem("sol-ditado-v1"), dono: localStorage.getItem("sol-ditado-dono-v1"), est: DitadoPrivado.estado }));

test("V14-01 D-1 o ditado é de cada pessoa: autorização externa não passa para B e é apagada ao sair; 'ligado' volta só para A", async () => {
  const c = await contexto("a"); const { p, erros } = await entrar(c);
  assert.equal((await ditado(p)).dono, "usuario.a");
  await p.evaluate(() => { localStorage.setItem("sol-ditado-v1", JSON.stringify({ ligado: true, consentimento: { externo: true, modo: "sempre", versao_aviso: 1, em: "x" } })); ligarVoz(); });
  assert.equal((await ditado(p)).est.ligado, true);
  await sairE(p);
  let d = await p.evaluate(() => ({ g: localStorage.getItem("sol-ditado-v1"), a: JSON.parse(localStorage.getItem("sol-ditado-v1@usuario.a")) }));
  assert.equal(d.g, null, "chave do aparelho vazia na tela de entrada"); assert.deepEqual(d.a, { ligado: true, consentimento: null }, "A guarda só 'ligado'; a autorização externa foi apagada");
  await entrarComo(p, "b"); await p.waitForTimeout(500);
  d = await ditado(p); assert.equal(d.est.ligado, false, "B não herda o ditado de A"); assert.equal(d.est.consentimento, null); assert.equal(d.dono, "usuario.b");
  await sairE(p); await entrarComo(p, "a"); await p.waitForTimeout(500);
  d = await ditado(p); assert.equal(d.est.ligado, true, "A reencontra o ditado ligado"); assert.equal(d.est.consentimento, null, "mas a autorização externa é pedida de novo");
  assert.deepEqual(erros, []); await c.close();
});

test("V14-02 D-1 aba fechada sem Sair: a autorização de A no aparelho não vale para B", async () => {
  const c = await contexto(null); const p = await c.newPage(); await p.goto(base + "/index.html"); await p.waitForSelector("#login", { state: "visible" });
  await p.evaluate(() => { localStorage.setItem("sol-ditado-v1", JSON.stringify({ ligado: true, consentimento: { externo: true, modo: "sempre", versao_aviso: 1, em: "x" } })); localStorage.setItem("sol-ditado-dono-v1", "usuario.a"); });
  await entrarComo(p, "b"); await p.waitForTimeout(500);
  const d = await ditado(p); assert.equal(d.est.ligado, false); assert.equal(d.est.consentimento, null);
  assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem("sol-ditado-v1@usuario.a"))), { ligado: true, consentimento: null });
  await c.close();
});

test("V14-03 D-3 sessão vencida: rascunho fica guardado 30 min só para a mesma pessoa; outra pessoa apaga", async () => {
  for (const quem of ["a", "b"]) {
    const c = await contexto("a"); const { p } = await entrar(c);
    const f = await aba(p, "d6", "prototipo/index.html");
    await f.evaluate(() => parent.postMessage({ origem: "sol-d6", tipo: "mensagem", dados: { texto: "rascunho que não pode sumir" } }, location.origin)); await p.waitForTimeout(500);
    await Promise.all([p.waitForEvent("load"), p.evaluate(() => { sair("Sessão vencida. Entre de novo."); sair("Sessão vencida. Entre de novo."); })]);   // dois 401 ao mesmo tempo
    await p.waitForSelector("#login", { state: "visible" }); await p.waitForTimeout(300);
    const tela = await p.evaluate(() => ({ msg: document.getElementById("lErro").textContent, k: Object.keys(localStorage).filter((k) => k.startsWith("sol_rascunho_v1:")), g: !!localStorage.getItem("sol_rascunho_guarda_v1") }));
    assert.match(tela.msg, /Sessão vencida.*30 minutos/); assert.equal(tela.k.length, 1); assert.ok(tela.g);
    await entrarComo(p, quem); await p.waitForTimeout(1200);
    const r = await p.evaluate(() => ({ txt: document.getElementById("txt").value, k: Object.keys(localStorage).filter((k) => k.startsWith("sol_rascunho_v1:")), g: localStorage.getItem("sol_rascunho_guarda_v1") }));
    if (quem === "a") { assert.match(r.txt, /rascunho que não pode sumir/, "A recebe o rascunho de volta"); assert.equal(r.k.length, 1); }
    else { assert.doesNotMatch(r.txt, /rascunho/, "B não vê o rascunho de A"); assert.deepEqual(r.k, [], "rascunho de A apagado"); }
    assert.equal(r.g, null); await c.close();
  }
});

test("V14-04 D-3 prazo de 30 min vencido: o rascunho guardado é apagado ao abrir a página", async () => {
  const c = await contexto(null); const p = await c.newPage(); await p.goto(base + "/index.html");
  await p.evaluate(() => { localStorage.setItem("sol_rascunho_v1:usuario.a:AAA", JSON.stringify({ itens: [{ id: "x", em: "", origem: "t", texto: "velho", anexos: [] }] })); localStorage.setItem("sol_rascunho_guarda_v1", JSON.stringify({ dono: "usuario.a", ate: Date.now() - 1 })); });
  await p.reload(); await p.waitForSelector("#login", { state: "visible" });
  assert.deepEqual(await p.evaluate(() => Object.keys(localStorage).filter((k) => /^sol_rascunho/.test(k))), []);
  await c.close();
});

test("V14-05 tocar de novo no MESMO projeto não some com o rascunho (achado da v13 no ar)", async () => {
  const c = await contexto("a"); const { p, erros } = await entrar(c);
  await projetoAbrir(p, "aaa"); await p.waitForTimeout(800);
  const f = await aba(p, "d6", "prototipo/index.html");
  await f.evaluate(() => parent.postMessage({ origem: "sol-d6", tipo: "mensagem", dados: { texto: "ajuste do mesmo projeto" } }, location.origin)); await p.waitForTimeout(500);
  for (let i = 0; i < 2; i++) { await projetoAbrir(p, "aaa"); await p.waitForTimeout(700); assert.match(await p.inputValue("#txt"), /ajuste do mesmo projeto/, "volta " + (i + 1)); }
  await projetoAbrir(p, "bbb"); await p.waitForTimeout(700); assert.doesNotMatch(await p.inputValue("#txt"), /ajuste do mesmo projeto/, "não aparece em outro projeto");
  await projetoAbrir(p, "aaa"); await p.waitForTimeout(700); assert.match(await p.inputValue("#txt"), /ajuste do mesmo projeto/);
  assert.equal(await p.evaluate(() => (document.getElementById("txt").value.match(/ajuste do mesmo projeto/g) || []).length), 1, "sem repetir o texto");
  assert.deepEqual(erros, []); await c.close();
});

test("V14-06 D-4 envio que falha depois de subir o anexo: o reenvio não sobe de novo (mesmo nº), com SHA-256 conferido pelo servidor", async () => {
  const c = await contexto("a", { motorOk: false }); const { p, erros } = await entrar(c);
  await p.setInputFiles("#fArquivo", [{ name: "planta.png", mimeType: "image/png", buffer: Buffer.from(PNG, "base64") }]);
  await p.fill("#txt", "pedido com anexo"); await p.click("#btEnv"); await p.waitForTimeout(1200);
  assert.equal(c.anexos, 1, "1º envio: 1 anexo subiu");
  await p.setInputFiles("#fArquivo", [{ name: "planta.png", mimeType: "image/png", buffer: Buffer.from(PNG, "base64") }]);   // o mesmo arquivo de novo
  c.motorOk = true; await p.fill("#txt", "pedido com anexo"); await p.click("#btEnv"); await p.waitForTimeout(1200);
  assert.equal(c.anexos, 1, "reenvio reaproveitou o anexo já subido");
  const corpo = c.motor.filter((x) => /"pedido"/.test(x)).pop();
  assert.match(corpo, /anexo nº 1, sha256/);
  assert.equal(await p.evaluate(() => sessionStorage.getItem("sol_anexos_subidos_v1")), null, "lista zerada depois que o Motor aceitou");
  assert.deepEqual(erros, []); await c.close();
});

test("V14-07 D-5 aviso acima da caixa de texto (e abaixo da faixa na tela cheia), sem bloquear toque", async () => {
  for (const [w, h, t] of [[1400, 820, false], [1280, 800, true], [800, 1280, true], [400, 800, true]]) {
    const c = await contexto("a"); await c.close();
    const c2 = await nav.newContext({ viewport: { width: w, height: h }, hasTouch: t }); c2.motor = []; c2.motorOk = true;
    await c2.route((u) => !u.href.startsWith(base), (r) => { const u = r.request().url(); return u.includes("/rest/v1/projetos") ? r.fulfill({ json: PROJETOS }) : /supabase\.co/.test(u) ? r.fulfill({ json: [] }) : r.abort(); });
    await c2.addInitScript((s) => { if (window.top === window && !sessionStorage.getItem("__sessao_teste")) { sessionStorage.setItem("__sessao_teste", "1"); sessionStorage.setItem("sol_sessao", JSON.stringify(s)); } }, USU.a);
    const { p, erros } = await entrar(c2);
    await p.evaluate(() => aviso("Aviso de teste com um texto um pouco mais longo para ocupar espaço", 8000)); await p.waitForTimeout(200);
    const r = await p.evaluate(() => { const a = document.getElementById("aviso").getBoundingClientRect(), x = document.querySelector(".caixa").getBoundingClientRect(); return { a: a.bottom, x: x.top, pe: getComputedStyle(document.getElementById("aviso")).pointerEvents }; });
    assert.ok(r.a <= r.x, `${w}x${h}: aviso (${r.a}) acima da caixa (${r.x})`); assert.equal(r.pe, "none");
    if (w > 760) {
      await p.evaluate(() => EstudioModos.definir("sistema")); await p.evaluate(() => aviso("Na tela cheia", 8000)); await p.waitForTimeout(200);
      const s = await p.evaluate(() => ({ a: document.getElementById("aviso").getBoundingClientRect().top, f: document.querySelector(".em-faixa").getBoundingClientRect().bottom }));
      assert.ok(s.a >= s.f, `${w}x${h}: abaixo da faixa`);
    }
    assert.deepEqual(erros, []); await c2.close();
  }
});

test("V14-08 etapa 6 do D6: o pacote 'anexos' conferido troca os anexos do rascunho (original + marcada); pacote adulterado é recusado", async () => {
  for (const adulterar of [false, true]) {
    const c = await contexto("a"); const { p, erros } = await entrar(c);
    const f = await aba(p, "d6", "prototipo/index.html");
    let ouviu = 0; await p.exposeFunction("__ouviu", () => { ouviu++; }); await p.evaluate(() => document.addEventListener("d6:anexos", () => window.__ouviu()));
    await f.evaluate(async ({ png, png2, adulterar }) => {
      const I = window.IntegridadeAnexosD6, marcada = "data:image/png;base64," + png, original = "data:image/png;base64," + png2;
      parent.postMessage({ origem: "sol-d6", tipo: "mensagem", dados: { texto: "marcação com original", imagem: marcada } }, location.origin);
      const pk = await I.montar({ origem: "marcacao", texto: "marcação com original", itens: I.daMarcacao({ imagem: marcada, original }) });
      if (adulterar) pk.anexos[0].sha256 = "0".repeat(64);
      parent.postMessage({ origem: "sol-d6", tipo: "anexos", dados: pk }, location.origin);
    }, { png: PNG, png2: PNG2, adulterar });
    await p.waitForTimeout(1200);
    const r = await p.evaluate(() => ({ pend: E.pendentes.map((x) => x.f.name).sort(), it: EstudioRascunho.pendentes().itens[0], aviso: document.getElementById("aviso").textContent }));
    assert.equal(ouviu, 1, "o evento d6:anexos continua chegando ao Estúdio (encaixe do D8)");
    if (!adulterar) { assert.equal(r.pend.length, 2, "original e marcada: " + r.pend); assert.ok(r.it.pacote && r.it.anexos.every((a) => /^[0-9a-f]{64}$/.test(a.sha256))); }
    else { assert.deepEqual(r.pend, ["imagem-marcada.png"], "ficou com o que já tinha"); assert.match(r.aviso, /não conferiram/); }
    assert.deepEqual(erros, []); await c.close();
  }
});

test("V14-09 comparação visual do D6: aba própria, menu Modos, faixa da tela cheia, Alt+V (também com foco no D6), Esc fecha só a comparação; Alt+C continua na conversa", async () => {
  const c = await contexto("a"); const { p, erros } = await entrar(c);
  const aberta = () => p.evaluate(() => document.body.classList.contains("cmp-aberto"));
  assert.ok(await p.evaluate(() => !!document.querySelector('#abas [data-a="cmp"]')), "aba Comparar versões");
  await p.keyboard.press("Alt+v"); await p.waitForTimeout(800); assert.equal(await aberta(), true, "Alt+V abre");
  const cam = await p.evaluate(() => { const r = document.getElementById("cmp-camada").getBoundingClientRect(); return [r.left, r.top, Math.round(r.width), Math.round(r.height)]; });
  assert.deepEqual(cam, [0, 0, 1400, 820], "camada cobre o Estúdio inteiro");
  await p.keyboard.press("Escape"); await p.waitForTimeout(300); assert.equal(await aberta(), false);
  await p.evaluate(() => EstudioModos.definir("sistema")); await p.click('.em-faixa [data-em-acao="cmp"]'); await p.waitForTimeout(600);
  assert.equal(await aberta(), true, "botão Comparar da faixa");
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  assert.deepEqual([await aberta(), await p.evaluate(() => EstudioModos.modo())], [false, "sistema"], "Esc fechou só a comparação");
  await p.evaluate(() => EstudioModos.definir("estudio"));
  await p.click(".em-modos"); await p.click('.em-menu [data-em-acao="cmp"]'); await p.waitForTimeout(600); assert.equal(await aberta(), true, "item do menu Modos");
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  const f = await aba(p, "d6", "prototipo/index.html");
  await f.focus("body"); await f.evaluate(() => document.body.focus()); await p.keyboard.press("Alt+v"); await p.waitForTimeout(600);
  assert.equal(await aberta(), true, "Alt+V com o foco no D6"); await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  const antes = await p.evaluate(() => EstudioPaineis.estado().oculto.conv);
  await p.keyboard.press("Alt+c"); await p.waitForTimeout(300);
  assert.notEqual(await p.evaluate(() => EstudioPaineis.estado().oculto.conv), antes, "Alt+C ainda mostra/oculta a conversa");
  assert.equal(await aberta(), false, "Alt+C não abre a comparação");
  assert.deepEqual(erros, []); await c.close();
});

test("V14-10 toque, mouse e caneta: os controles respondem a pointerType touch, mouse e pen", async () => {
  for (const tipo of ["mouse", "touch", "pen"]) {
    const c = await nav.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: tipo !== "mouse" }); c.motor = []; c.motorOk = true;
    await c.route((u) => !u.href.startsWith(base), (r) => { const u = r.request().url(); return u.includes("/rest/v1/projetos") ? r.fulfill({ json: PROJETOS }) : /supabase\.co/.test(u) ? r.fulfill({ json: [] }) : r.abort(); });
    await c.addInitScript((s) => { if (window.top === window && !sessionStorage.getItem("__sessao_teste")) { sessionStorage.setItem("__sessao_teste", "1"); sessionStorage.setItem("sol_sessao", JSON.stringify(s)); } }, USU.a);
    const { p, erros } = await entrar(c);
    const tocar = (sel) => p.evaluate(({ sel, tipo }) => { const b = document.querySelector(sel), r = b.getBoundingClientRect(), o = { bubbles: true, cancelable: true, pointerType: tipo, isPrimary: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerId: 7 };
      b.dispatchEvent(new PointerEvent("pointerdown", o)); b.dispatchEvent(new PointerEvent("pointerup", o)); b.dispatchEvent(new MouseEvent("click", o)); }, { sel, tipo });
    await tocar(".em-ampliar"); await p.waitForTimeout(300); assert.equal(await p.evaluate(() => EstudioModos.modo()), "sistema", tipo + ": Ampliar");
    await tocar('.em-faixa [data-em-acao="cmp"]'); await p.waitForTimeout(500); assert.ok(await p.evaluate(() => document.body.classList.contains("cmp-aberto")), tipo + ": Comparar");
    await p.evaluate(() => ComparacaoNoEstudio.fechar()); await tocar(".em-voltar"); await p.waitForTimeout(300);
    assert.equal(await p.evaluate(() => EstudioModos.modo()), "estudio", tipo + ": Voltar");
    assert.deepEqual(erros, []); await c.close();
  }
});

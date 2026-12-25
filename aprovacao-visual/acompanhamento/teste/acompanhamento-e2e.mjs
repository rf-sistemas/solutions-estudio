// Acompanhamento D1–D8 (D6) no navegador real (Chromium), sem internet: Supabase e GitHub SIMULADOS por interceptação.
// Uso: node --test aprovacao-visual/acompanhamento/teste/acompanhamento-e2e.mjs        (SALVAR_IMAGENS=1 grava as telas em ../saidas/)
//  Parte 1: o quadro sozinho, com o exemplo fictício, em Galaxy Tab (paisagem/retrato) e Dell 2 em 1 (notebook/tablet), toque e teclado.
//  Parte 2: a SOL v15 (index.html do main) com a linha do patch, logada: menu, vista, leitura real simulada, atualização, modo demonstração.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const AQUI = new URL("./", import.meta.url).pathname;
const RAIZ = new URL("../../../", import.meta.url).pathname;
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const { chromium } = await import(PW);
const CHROME = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const FIC = require("./exemplo-ficticio.js");
const SAIDAS = join(AQUI, "../saidas"); const IMG = process.env.SALVAR_IMAGENS === "1";
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".png": "image/png", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json" };
// a linha é a do pacote do D7 (integracao/sol-vNN-acompanhamento.patch), não uma cópia escrita no teste. ACOMP_PATCH=sol-v16 escolhe o da v16.
const PATCH = process.env.ACOMP_PATCH || "sol-v15";
const LINHA = readFileSync(join(AQUI, `../integracao/${PATCH}-acompanhamento.patch`), "utf8").split("\n").find((l) => l.startsWith("+<script")).slice(1);
const APARELHOS = {
  "galaxy-tab-paisagem": { viewport: { width: 1138, height: 712 }, deviceScaleFactor: 2.25, hasTouch: true, isMobile: true },
  "galaxy-tab-retrato": { viewport: { width: 712, height: 1138 }, deviceScaleFactor: 2.25, hasTouch: true, isMobile: true },
  "dell-notebook": { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5, hasTouch: true },
  "dell-tablet": { viewport: { width: 800, height: 1280 }, deviceScaleFactor: 1.5, hasTouch: true },
};
const PROJETOS = [{ id: "aaa", sigla: "AA", nome: "Projeto A (teste)", codigo: "AAA", versao: 3, cor: "#2f6bff", repo: "x/a", arquivo: "index.html", site: "", ordem: 1, ativo: true }];
const SESSAO = { access_token: "TOKEN-DE-TESTE-NAO-PODE-VAZAR", user: { email: "usuario.a@teste.invalid", user_metadata: { usuario: "usuario.a", nome: "Usuário A" } } };

let srv, base, nav, troca = {}, PAINEIS_CORRIGIDO = "", JA_CORRIGIDO = false;
const comCorrecaoD7 = (sim) => { if (sim) troca["/paineis/estudio-paineis.js"] = PAINEIS_CORRIGIDO; else delete troca["/paineis/estudio-paineis.js"]; };
before(async () => {
  const idx = readFileSync(join(RAIZ, "index.html"), "utf8");
  const jaTem = idx.split("\n").find((l) => l.includes("acompanhamento-no-estudio.js"));   // o main já traz a linha (com os atributos do D7): o teste usa a do pacote no lugar
  if (idx.includes(LINHA)) troca["/index.html"] = idx;   // ensaio: o patch já foi aplicado de verdade
  else if (jaTem) troca["/index.html"] = idx.replace(jaTem, LINHA);
  else {
    const ancora = idx.split("\n").find((l) => l.includes("comparacao-no-estudio.js"));
    assert.ok(ancora, "a SOL v15 tem a linha da comparação (âncora do patch)");
    troca["/index.html"] = idx.replace(ancora, ancora + "\n" + LINHA);
  }
  // proposta ao D7 (integracao/proposta-d7-gestao-largura.patch): aplicada só onde o teste diz "com a correção do D7"
  const pt = readFileSync(join(AQUI, "../integracao/proposta-d7-gestao-largura.patch"), "utf8").split("\n");
  const menos = pt.find((l) => l.startsWith("-  ")).slice(1), mais = pt.find((l) => l.startsWith("+  ")).slice(1);
  const ep = readFileSync(join(RAIZ, "paineis/estudio-paineis.js"), "utf8");
  JA_CORRIGIDO = ep.includes(mais);   // ramo isolado da correção (claude/d6-correcao-largura-*): o arquivo já vem corrigido
  assert.ok(JA_CORRIGIDO || ep.includes(menos), "a proposta ainda casa com o arquivo do D7");
  PAINEIS_CORRIGIDO = JA_CORRIGIDO ? ep : ep.replace(menos, mais);
  srv = createServer((q, r) => {
    const cam = decodeURIComponent(new URL(q.url, "http://x").pathname);
    if (cam in troca) { r.writeHead(200, { "Content-Type": TIPOS[extname(cam)] || "text/html; charset=utf-8", "Cache-Control": "no-store" }); return r.end(troca[cam]); }
    const f = join(RAIZ, cam);
    if (!f.startsWith(RAIZ) || !existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "Content-Type": TIPOS[extname(f)] || "application/octet-stream", "Cache-Control": "no-store" }); r.end(readFileSync(f));
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${srv.address().port}`;
  nav = await chromium.launch({ executablePath: CHROME });
  if (IMG) mkdirSync(SAIDAS, { recursive: true });
});
after(async () => { await nav?.close(); srv?.close(); });

const pronto = async (p) => { await p.waitForSelector("#menuGestao [data-v]", { state: "attached", timeout: 15000 }); await p.waitForSelector("#devp", { state: "attached", timeout: 15000 }); await p.waitForTimeout(800); };
const semRolagemLateral = (p) => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

for (const [nome, ap] of Object.entries(APARELHOS)) {
  test(`E-${nome}: visão executiva com os 8 de uma vez (se a tela permite), detalhada com 8 cartões, toque ≥ 44 px, detalhe abre e fecha`, async () => {
    const c = await nav.newContext(ap); const p = await c.newPage(), erros = [];
    p.on("pageerror", (e) => erros.push(e.message));
    await c.route((u) => !u.href.startsWith(base), (r) => r.abort());
    await p.goto(base + "/aprovacao-visual/acompanhamento/index.html?fonte=ficticio");
    await p.waitForSelector("#exec .ex");
    assert.equal(await p.locator("#exec .ex").count(), 8, "a visão executiva é a inicial");
    assert.ok(await semRolagemLateral(p), "sem rolagem lateral");
    const cabe = ap.viewport.width >= 760 && ap.viewport.height >= 520;
    const caixas = await p.$$eval("#exec .ex", (xs) => xs.map((x) => { const r = x.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, corta: window.AcompanhamentoPainel.transborda(x) }; }));
    if (cabe) {
      assert.ok(caixas.every((x) => x.l >= 0 && x.r <= ap.viewport.width + 0.5 && x.t >= 0 && x.b <= ap.viewport.height + 0.5), "os 8 cabem na tela sem rolar: " + JSON.stringify(caixas));
      assert.equal(new Set(caixas.map((x) => Math.round(x.t))).size, 2, "duas linhas de quatro");
      assert.ok(caixas.every((x) => !x.corta), "nenhum cartão com conteúdo cortado");
    }
    const txt = await p.textContent("#exec");
    for (const rot of ["Atividade", "Início", "Atualizado", "Motivo", "Aguarda", "Entrega", "Demandas"]) assert.ok(txt.includes(rot), rot);
    assert.match(await p.textContent('[data-dev="D4"]'), /Comunicação e integração/);
    assert.match(await p.textContent('[data-dev="D6"]'), /Aprovação visual e painéis/);
    assert.match(await p.textContent('[data-dev="D8"]'), /Integração e validação ponta a ponta/);
    // as cinco situações do monitoramento (🟢 🔴 🟡 🔵 ⚪), cada uma com marca própria (classe, emoji e contorno), e o alerta à parte
    assert.deepEqual(await p.$$eval("#exec .ex", (xs) => xs.map((x) => x.querySelector("[data-sit]").dataset.sit)), ["trabalhando", "impedido", "aguardando", "trabalhando", "aguardando", "disponivel", "sem_info", "impedido"]);
    assert.deepEqual(await p.$$eval("#exec .ex", (xs) => xs.map((x) => !!x.querySelector("[data-alerta]"))), [true, false, false, false, false, false, false, false]);
    const contagem = {};
    for (const k of ["trabalhando", "impedido", "aguardando", "disponivel", "sem_info", "alerta"]) contagem[k] = Number(await p.locator(`#filtros [data-f="${k}"] b`).textContent());
    assert.deepEqual(contagem, { trabalhando: 2, impedido: 2, aguardando: 2, disponivel: 1, sem_info: 1, alerta: 1 });
    assert.equal(await p.getAttribute('#filtros [data-f="disponivel"]', "title"), "Disponível para nova atividade");
    assert.match(await p.textContent('#exec [data-dev="D8"]'), /ambiente de homologação fictício fora do ar/, "motivo do impedimento manual");
    assert.match(await p.textContent('#exec [data-dev="D4"]'), /Demanda nº 101[\s\S]*também com D5|Demanda 101/, "demanda atribuída");
    const cortes = await p.$$eval("#exec .fit", (xs) => xs.filter((x) => x.scrollHeight > x.clientHeight + 1).length);
    assert.equal(cortes, 0, "nenhuma linha transbordando");
    assert.match(await p.textContent('#exec [data-dev="D1"]'), /Montar a tela fictícia de cadastro/, "D1: atividade inteira quando cabe");
    await p.locator('#filtros [data-f="disponivel"]').tap();
    assert.deepEqual(await p.$$eval("#exec .sig", (s) => s.map((x) => x.textContent)), ["D6"]);
    await p.locator('#filtros [data-f="alerta"]').tap();
    assert.deepEqual(await p.$$eval("#exec .sig", (s) => s.map((x) => x.textContent)), ["D1"]);
    await p.locator('#filtros [data-f="todos"]').tap();
    const pequenosEx = await p.evaluate(() => [...document.querySelectorAll("button")].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 44).map((b) => b.textContent.trim()));
    assert.deepEqual(pequenosEx, []);
    if (IMG) await p.screenshot({ path: join(SAIDAS, `acomp-exec-${nome}.png`), fullPage: false });
    // cartão executivo abre os detalhes já existentes + estado operacional, progresso comprovado e Maestro
    await p.locator('#exec [data-dev="D1"]').tap();
    await p.waitForSelector("#janela.on");
    assert.match(await p.textContent("#jbox"), /Monitoramento agora[\s\S]*Trabalhando agora[\s\S]*Base: Central[\s\S]*sem atualização há 4 h[\s\S]*Sessões manuais \(0\)[\s\S]*Situação na Central[\s\S]*Estado operacional[\s\S]*Progresso comprovado[\s\S]*Maestro \(D1\) · simulação[\s\S]*Impedimentos atuais/);
    await p.locator("[data-fechar]").tap();
    assert.equal(await p.evaluate(() => document.activeElement && document.activeElement.dataset.dev), "D1");
    // visão detalhada (a da primeira entrega), lembrada no aparelho
    await p.locator('[data-visao="detalhada"]').tap();
    await p.waitForSelector(".dev");
    assert.equal(await p.locator(".dev").count(), 8);
    assert.equal(await p.evaluate(() => localStorage.getItem("sol-d6-acomp-visao")), "detalhada");
    assert.ok(await semRolagemLateral(p), "sem rolagem lateral");
    assert.match(await p.textContent("#avisoModo"), /Dados fictícios/);
    const pequenos = await p.evaluate(() => [...document.querySelectorAll("button")].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 44).map((b) => b.textContent.trim()));
    assert.deepEqual(pequenos, []);
    const selos = await p.$$eval(".dev .selo, .ex .selo", (s) => s.map((x) => x.textContent));
    assert.ok(!selos.some((t) => /parad/i.test(t) && t !== "Central: parado"), "só a marcação da Central pode dizer parado: " + selos.join(" | "));
    if (IMG) await p.screenshot({ path: join(SAIDAS, `acomp-${nome}.png`), fullPage: false });
    // toque no filtro e no cartão
    await p.locator('#filtros [data-f="impedidos"]').tap();
    assert.deepEqual(await p.$$eval(".dev .sig", (s) => s.map((x) => x.textContent)), ["D2"]);
    await p.locator('[data-dev="D2"]').tap();
    await p.waitForSelector("#janela.on");
    assert.match(await p.textContent("#jbox"), /Impedimentos atuais \(1\)[\s\S]*cifra guardada/);
    assert.ok(await p.evaluate(() => { const b = document.getElementById("jbox").getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && b.top >= 0; }), "detalhe cabe na tela");
    await p.locator("[data-fechar]").tap();
    assert.equal(await p.locator("#janela.on").count(), 0);
    // teclado (Dell): Tab até um cartão, Enter abre, Esc fecha e devolve o foco
    await p.locator('#filtros [data-f="todos"]').click();
    await p.locator('[data-dev="D1"]').focus(); await p.keyboard.press("Enter");
    await p.waitForSelector("#janela.on"); await p.keyboard.press("Escape");
    assert.equal(await p.evaluate(() => document.activeElement && document.activeElement.dataset.dev), "D1");
    assert.deepEqual(erros, []); await c.close();
  });
}

function rotas(c, registro) {
  c.lidos = []; c.mensagens = [];
  return c.route((u) => !u.href.startsWith(base), (r) => {
    const u = r.request().url();
    if (u.startsWith("https://api.github.com/repos/")) {
      c.lidos.push("github"); const R = c.ramos || FIC.repositorio;
      if (u.includes("/git/matching-refs/")) return r.fulfill({ json: R.filter((x) => x.ramo.startsWith("claude/d")).map((x) => ({ ref: "refs/heads/" + x.ramo, object: { sha: x.sha } })) });
      if (u.includes("activity_type=branch_creation")) return r.fulfill({ json: R.map((x) => ({ ref: "refs/heads/" + x.ramo, after: x.criadoCom || x.sha, timestamp: x.criadoEm || x.em })) });
      if (/\/commits\//.test(u)) { const x = R.find((y) => u.endsWith("/" + y.sha)); (c.datas = c.datas || []).push(x.ramo); return r.fulfill({ json: { commit: { message: x.titulo, committer: { date: x.em } } } }); }
      return r.fulfill({ status: 404, json: {} });
    }
    if (!/supabase\.co/.test(u)) return r.abort();
    if (u.includes("/pts-hml/pts/v1/painel/central")) { c.lidos.push("central"); return c.falharCentral ? r.fulfill({ status: 503, json: { erro: "fora do ar (teste)" } }) : r.fulfill({ json: c.central || FIC.central }); }
    if (u.includes("/pts-hml/pts/v1/painel/resumo")) { c.lidos.push("resumo"); return r.fulfill({ json: c.resumo || FIC.resumo }); }
    if (u.includes("/pts-hml/pts/v1/painel/operacional")) { c.lidos.push("operacional"); const d = new URL(u).searchParams.get("cursor"); (c.tarefas = c.tarefas || []).push(new URL(u).searchParams.get("tarefas")); (c.desdes = c.desdes || []).push(d); return c.operacional ? r.fulfill({ json: c.operacional(d) }) : r.fulfill({ status: 404, json: { erro: "rota não publicada" } }); }
    if (u.includes("/pts-hml/pts/v1/painel/sessoes")) { c.lidos.push("sessoes"); return r.fulfill({ json: { formato: "SESSAO-MANUAL/1", eventos: c.sessoes || FIC.sessoes } }); }
    if (u.includes("/pts-hml/pts/v1/sessoes") && r.request().method() === "POST") { (c.gravados = c.gravados || []).push({ corpo: JSON.parse(r.request().postData()), auth: r.request().headers().authorization }); return r.fulfill({ json: { ok: true, id: 1 } }); }
    if (u.includes("/rest/v1/projetos")) return r.fulfill({ json: PROJETOS });
    if (u.includes("/rest/v1/aprovacoes_classe")) c.lidos.push("classes");
    if (u.includes("/rest/v1/aprovacoes_classe")) return r.fulfill({ json: FIC.classes });
    if (u.includes("/rest/v1/demandas")) { c.lidos.push("demandas"); return r.fulfill({ json: FIC.demandas }); }
    if (u.includes("/rest/v1/")) return r.fulfill({ json: [] });
    if (/(\/insert|\/update|\/delete)|method=(post|patch|delete)/i.test(u)) c.lidos.push("ESCRITA " + u);
    return r.fulfill({ json: {} });
  });
}

test("E-SOL-00 achado A-1 (D7): em tela larga, telas de gestão ficam com largura 0; a correção proposta resolve", async () => {
  const largura = async (corrigido) => {
    comCorrecaoD7(corrigido);
    const c = await nav.newContext({ ...APARELHOS["dell-notebook"] }); await rotas(c);
    const p = await c.newPage(); await p.goto(base + "/index.html?demo=1"); await pronto(p);
    await p.evaluate(() => document.querySelector('#menuGestao [data-v="painel"]').click()); await p.waitForTimeout(700);
    const w = await p.evaluate(() => Math.round(document.getElementById("conteudo").getBoundingClientRect().width));
    if (IMG) await p.screenshot({ path: join(SAIDAS, `achado-gestao-${corrigido ? "corrigido" : "v15"}.png`) });
    await c.close(); return w;
  };
  if (JA_CORRIGIDO) assert.ok(await largura(false) > 900, "ramo da correção: a tela de gestão já aparece sem troca nenhuma");
  else assert.equal(await largura(false), 0, "Painel geral (tela já existente) some no main atual: não é efeito do acompanhamento");
  assert.ok(await largura(true) > 900, "com a linha proposta ao D7 a tela de gestão volta a aparecer");
  comCorrecaoD7(false);
});

test("E-SOL-01 SOL logada (com a correção do D7): item no menu logo após Desenvolvimento, vista com dados lidos pela sessão, sem token no quadro", async () => {
  comCorrecaoD7(true);
  const c = await nav.newContext({ ...APARELHOS["dell-notebook"] }); await rotas(c);
  await c.addInitScript((s) => { if (window.top === window && !sessionStorage.getItem("__t")) { sessionStorage.setItem("__t", "1"); sessionStorage.setItem("sol_sessao", JSON.stringify(s)); } }, SESSAO);
  await c.exposeBinding("__msg", (_, m) => c.mensagens.push(m));
  await c.addInitScript(() => { if (window.top !== window) window.addEventListener("message", (e) => window.__msg(JSON.stringify(e.data))); });
  const p = await c.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(base + "/index.html"); await pronto(p);
  const menu = await p.$$eval("#menuGestao [data-v]", (b) => b.map((x) => x.dataset.v));
  assert.equal(menu[menu.indexOf("dev") + 1], "acompanhamento", menu.join(","));
  assert.equal(menu.filter((m) => m === "acompanhamento").length, 1);
  assert.ok(await p.evaluate(() => !!document.querySelector('#menuGestao [data-v="acompanhamento"] svg path, #menuGestao [data-v="acompanhamento"] svg circle')), "ícone próprio");
  await p.evaluate(() => document.querySelector('#menuGestao [data-v="acompanhamento"]').click());
  assert.equal(await p.textContent("#local"), "Acompanhamento D1–D8");
  const f = await (await p.waitForSelector('iframe[src*="acompanhamento/index.html"]')).contentFrame();
  await f.waitForSelector("#exec .ex", { timeout: 10000 });
  assert.equal(await f.locator("#exec .ex").count(), 8);
  assert.match(await f.textContent('[data-dev="D1"]'), /Trabalhando agora/);
  const quadroCabe = await f.evaluate(() => innerWidth >= 760 && innerHeight >= 520);
  if (quadroCabe) assert.ok(await f.evaluate(() => [...document.querySelectorAll("#exec .ex")].every((x) => { const r = x.getBoundingClientRect(); return r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5; })), "os 8 cabem no Estúdio");
  assert.match(await f.textContent("#fontes"), /Central[\s\S]*ok[\s\S]*Repositórios/);
  assert.doesNotMatch(await f.textContent("#fontes"), /falha/);
  assert.equal((await f.textContent("#avisoModo")).trim(), "", "no Estúdio não há aviso de dados fictícios (nem exemplo)");
  assert.ok(c.lidos.includes("central") && c.lidos.includes("resumo") && c.lidos.includes("demandas") && c.lidos.includes("github"));
  assert.ok(!c.mensagens.some((m) => m.includes(SESSAO.access_token)), "o token nunca vai ao quadro");
  assert.ok(!c.lidos.some((x) => x.startsWith("ESCRITA")), "só leitura");
  const antes = c.lidos.filter((x) => x === "central").length;
  await f.click("#btAtualizar"); await p.waitForTimeout(600);
  assert.equal(c.lidos.filter((x) => x === "central").length, antes + 1, "Atualizar lê a Central de novo");
  if (IMG) await p.screenshot({ path: join(SAIDAS, "acomp-sol-v15-dell.png") });
  // sair da vista para outra e voltar: sem leitura órfã
  await p.evaluate(() => document.querySelector('#menuGestao [data-v="dev"]').click()); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#menuGestao [data-v="acompanhamento"]').click());
  await (await (await p.waitForSelector('iframe[src*="acompanhamento/index.html"]')).contentFrame()).waitForSelector("#exec .ex");
  assert.deepEqual(erros, []); await c.close(); comCorrecaoD7(false);
});

test("E-SOL-02 SOL em Galaxy Tab retrato: cabe sem rolagem lateral dentro do Estúdio", async () => {
  const c = await nav.newContext({ ...APARELHOS["galaxy-tab-retrato"] }); await rotas(c);
  await c.addInitScript((s) => { if (window.top === window && !sessionStorage.getItem("__t")) { sessionStorage.setItem("__t", "1"); sessionStorage.setItem("sol_sessao", JSON.stringify(s)); } }, SESSAO);
  const p = await c.newPage(); await p.goto(base + "/index.html"); await pronto(p);
  await p.evaluate(() => ir("acompanhamento"));
  const f = await (await p.waitForSelector('iframe[src*="acompanhamento/index.html"]')).contentFrame();
  await f.waitForSelector("#exec .ex");
  assert.ok(await f.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
  if (IMG) await p.screenshot({ path: join(SAIDAS, "acomp-sol-v15-galaxy-retrato.png") });
  await c.close();
});

test("E-SOL-03 modo demonstração do Estúdio (com a correção do D7): aviso, nenhum dado fictício, nenhuma leitura da Central", async () => {
  comCorrecaoD7(true);
  const c = await nav.newContext({ ...APARELHOS["dell-notebook"] }); await rotas(c);
  const p = await c.newPage(); await p.goto(base + "/index.html?demo=1"); await pronto(p);
  await p.evaluate(() => document.querySelector('#menuGestao [data-v="acompanhamento"]').click());
  const f = await (await p.waitForSelector('iframe[src*="acompanhamento/index.html"]')).contentFrame();
  await f.waitForFunction(() => /Modo demonstração/.test(document.body.textContent));
  assert.equal(await f.locator(".dev, .ex").count(), 0);
  assert.ok(!c.lidos.includes("central"));
  await c.close(); comCorrecaoD7(false);
});

test("E-SOL-04 linha duplicada não liga duas vezes; sem a linha, o Estúdio não muda", async () => {
  const c = await nav.newContext({ ...APARELHOS["dell-notebook"] }); await rotas(c);
  await c.addInitScript((s) => { if (window.top === window && !sessionStorage.getItem("__t")) { sessionStorage.setItem("__t", "1"); sessionStorage.setItem("sol_sessao", JSON.stringify(s)); } }, SESSAO);
  const salvo = troca["/index.html"];
  troca["/index.html"] = salvo.replace(LINHA, LINHA + "\n" + LINHA);
  let p = await c.newPage(); await p.goto(base + "/index.html"); await pronto(p);
  assert.equal((await p.$$eval("#menuGestao [data-v]", (b) => b.map((x) => x.dataset.v))).filter((m) => m === "acompanhamento").length, 1);
  troca["/index.html"] = salvo.replace("\n" + LINHA, "");
  p = await c.newPage(); await p.goto(base + "/index.html"); await pronto(p);
  assert.ok(!(await p.$$eval("#menuGestao [data-v]", (b) => b.map((x) => x.dataset.v))).includes("acompanhamento"));
  troca["/index.html"] = salvo; await c.close();
});

test("E-SOL-05 integração preparada: data-registro (Registro do D7) e data-maestro (sugestões do Maestro do D1, simulação) só leem e aparecem como fontes", async () => {
  comCorrecaoD7(true);
  const salvo = troca["/index.html"];
  const reg = FIC.registro, mae = { A: Object.assign({}, FIC.maestro, { simulado: undefined }) };
  troca["/teste-registro.json"] = JSON.stringify({ agentes: reg }); troca["/teste-maestro.json"] = JSON.stringify(mae);
  troca["/index.html"] = salvo.replace(LINHA, LINHA.replace("<script ", '<script data-registro="teste-registro.json" data-maestro="teste-maestro.json" data-maestro-cenario="A" data-maestro-simulado="1" '));
  const c = await nav.newContext({ ...APARELHOS["galaxy-tab-paisagem"] }); await rotas(c);
  await c.addInitScript((s) => { if (window.top === window && !sessionStorage.getItem("__t")) { sessionStorage.setItem("__t", "1"); sessionStorage.setItem("sol_sessao", JSON.stringify(s)); } }, SESSAO);
  const p = await c.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(base + "/index.html"); await pronto(p);
  await p.evaluate(() => ir("acompanhamento"));
  const f = await (await p.waitForSelector('iframe[src*="acompanhamento/index.html"]')).contentFrame();
  await f.waitForSelector("#exec .ex");
  await f.waitForFunction(() => /Maestro/.test(document.getElementById("fontes").textContent));
  const fontes = await f.textContent("#fontes");
  assert.match(fontes, /Registro de Agentes \(D7\)[\s\S]*cadastros/); assert.match(fontes, /Sugestões do Maestro \(D1\)[\s\S]*SIMULAÇÃO[\s\S]*cenário A/);
  assert.doesNotMatch(fontes, /falha/);
  assert.match(await f.textContent("#legenda"), /Maestro \(D1\) · simulação/);
  assert.equal(await f.evaluate(() => window.AcompanhamentoPainel.estado().desenvolvedores[6].disponibilidade.chave), "indisponivel", "cadastro proposto no Registro");
  assert.match(fontes, /Sessões manuais \(D1\/D4\)[\s\S]*rota de leitura do D1 ainda não publicada/, "sem data-sessoes: fonte pendente, dito com clareza");
  const tam = await f.evaluate(() => [innerWidth, innerHeight]); console.log("# quadro no Estúdio (Galaxy Tab deitado): " + tam.join("x"));
  if (tam[0] >= 760 && tam[1] >= 520) assert.ok(await f.evaluate(() => [...document.querySelectorAll("#exec .ex")].every((x) => { const r = x.getBoundingClientRect(); return r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5 && x.scrollHeight <= x.clientHeight + 1; })), "os 8 cabem no Estúdio, sem corte");
  if (IMG) await p.screenshot({ path: join(SAIDAS, "acomp-sol-galaxy-paisagem-exec.png") });
  // formato errado: a fonte falha e o painel continua
  troca["/teste-maestro.json"] = JSON.stringify({ nada: 1 });
  await f.click("#btAtualizar");
  await f.waitForFunction(() => /Sugestões do Maestro \(D1\)[\s\S]*formato não reconhecido/.test(document.getElementById("fontes").textContent));
  assert.equal(await f.locator("#exec .ex").count(), 8);
  assert.deepEqual(erros, []);
  troca["/index.html"] = salvo; delete troca["/teste-registro.json"]; delete troca["/teste-maestro.json"];
  await c.close(); comCorrecaoD7(false);
});

test("E-SOL-06 atualização automática configurável, horário da última leitura, alerta de dados antigos e falha que não apaga a última leitura boa", async () => {
  comCorrecaoD7(true);
  const c = await nav.newContext({ ...APARELHOS["galaxy-tab-paisagem"] }); await rotas(c);
  await c.addInitScript((s) => { if (window.top === window && !sessionStorage.getItem("__t")) { sessionStorage.setItem("__t", "1"); sessionStorage.setItem("sol_sessao", JSON.stringify(s)); } }, SESSAO);
  const p = await c.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(base + "/index.html"); await pronto(p);
  await p.evaluate(() => ir("acompanhamento"));
  const f = await (await p.waitForSelector('iframe[src*="acompanhamento/index.html"]')).contentFrame();
  await f.waitForSelector("#exec .ex");
  assert.match(await f.textContent("#lidoEm"), /Lida \d{2}\/\d{2} \d{2}:\d{2}/);
  assert.equal(await f.inputValue("#selIntervalo"), "60", "padrão da linha: 1 min");
  assert.equal(await p.evaluate(() => window.AcompanhamentoNoEstudio.intervalo()), 60);
  assert.ok(await p.evaluate(() => window.AcompanhamentoNoEstudio.armado()));
  await f.selectOption("#selIntervalo", "0");
  await p.waitForFunction(() => window.AcompanhamentoNoEstudio.intervalo() === 0);
  assert.ok(!(await p.evaluate(() => window.AcompanhamentoNoEstudio.armado())), "desligada: nenhum relógio");
  assert.equal(await f.evaluate(() => localStorage.getItem("sol-d6-acomp-intervalo")), "0");
  await f.selectOption("#selIntervalo", "300");
  await p.waitForFunction(() => window.AcompanhamentoNoEstudio.intervalo() === 300);
  assert.ok(await p.evaluate(() => window.AcompanhamentoNoEstudio.armado()));
  assert.ok(await f.locator("#alertaAntigo").isHidden(), "leitura nova: sem alerta");
  // a Central falha: o quadro mantém a última leitura boa e avisa
  c.falharCentral = true; await f.click("#btAtualizar");
  await f.waitForFunction(() => /Falha ao ler a Central/.test(document.getElementById("alertaAntigo").textContent));
  assert.equal(await f.locator("#exec .ex").count(), 8);
  assert.match(await f.textContent('[data-dev="D1"]'), /Trabalhando agora/);
  c.falharCentral = false; await f.click("#btAtualizar");
  await f.waitForFunction(() => document.getElementById("alertaAntigo").hidden);
  // leitura antiga (35 min) com atualização a cada 5 min: alerta de dados antigos (limite = maior entre 10 min e 2 intervalos)
  const velho = JSON.parse(JSON.stringify(FIC)); velho.agora = new Date(Date.now() - 35 * 60000).toISOString();
  await f.evaluate((e) => window.AcompanhamentoPainel.receber(e, "estudio"), velho);
  await f.waitForFunction(() => !document.getElementById("alertaAntigo").hidden);
  assert.match(await f.textContent("#alertaAntigo"), /Dados antigos: última leitura há 35 min[\s\S]*limite 10 min/);
  assert.equal(await f.locator("#exec .ex").count(), 8);
  assert.ok(await f.evaluate(() => [...document.querySelectorAll("#exec .ex")].every((x) => !window.AcompanhamentoPainel.transborda(x) && x.getBoundingClientRect().bottom <= innerHeight + 0.5)), "com o alerta, os 8 continuam cabendo sem corte");
  await f.waitForTimeout(300);
  assert.match(await f.textContent('#exec [data-dev="D1"]'), /Montar a tela fictícia de cadastro/, "D1 com a atividade inteira no Galaxy Tab deitado, dentro do Estúdio");
  assert.equal(await f.$$eval("#exec .el.pg", (xs) => xs.filter((x) => x.scrollWidth > x.clientWidth + 1).length), 0, "progresso sem corte lateral");
  if (IMG) await p.screenshot({ path: join(SAIDAS, "acomp-sol-galaxy-dados-antigos.png") });
  assert.deepEqual(erros, []);
  await c.close(); comCorrecaoD7(false);
});

test("E-MON-01 monitoramento na prévia: resumo para a Joana (texto e JSON) e sessão manual em SIMULAÇÃO, com aviso de demanda já atribuída", async () => {
  const c = await nav.newContext({ ...APARELHOS["galaxy-tab-paisagem"], permissions: ["clipboard-read", "clipboard-write"] }); const p = await c.newPage(), erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  await c.route((u) => !u.href.startsWith(base), (r) => r.abort());
  await p.goto(base + "/aprovacao-visual/acompanhamento/index.html?fonte=ficticio");
  await p.waitForSelector("#exec .ex");
  // resumo estruturado
  await p.locator("#btResumo").tap(); await p.waitForSelector("#janela.on #resumoTxt");
  const t = await p.textContent("#resumoTxt");
  assert.match(t, /^ACOMPANHAMENTO D1–D8/); assert.match(t, /🔵 D6 — Disponível para nova atividade/); assert.match(t, /⚠ atividade sem atualização há 4 h/);
  assert.match(t, /nunca indica parado nem disponível/);
  assert.ok(await p.evaluate(() => { const b = document.getElementById("jbox").getBoundingClientRect(); return b.bottom <= innerHeight && b.right <= innerWidth; }), "resumo cabe na tela");
  await p.locator("#cpJson").tap();
  const json = JSON.parse(await p.evaluate(() => navigator.clipboard.readText()));
  assert.equal(json.formato, "ACOMPANHAMENTO-RESUMO/1"); assert.equal(json.desenvolvedores.length, 8); assert.equal(json.texto, undefined);
  await p.locator("[data-fechar]").tap();
  // sessão manual simulada: D7 inicia a demanda 101 (já com D4 e D5) → aviso; vira 🟢; desfazer volta a ⚪
  await p.locator("#btSessao").tap(); await p.waitForSelector("#fSessao");
  assert.match(await p.textContent("#jbox"), /Simulação:[\s\S]*não grava em lugar nenhum/);
  await p.selectOption('#fSessao [name="dev"]', "D7");
  await p.fill('#fSessao [name="demanda"]', "101");
  assert.match(await p.textContent("#msgSessao"), /já está atribuída a D4, D5/);
  await p.fill('#fSessao [name="texto"]', "Integração fictícia da demanda 101");
  await p.locator('#fSessao [type="submit"]').tap();
  assert.match(await p.textContent("#msgSessao"), /Simulado: D7 · inicio · atenção: demanda também com D4, D5/);
  // impedimento sem motivo é recusado
  await p.selectOption('#fSessao [name="tipo"]', "impedimento"); await p.fill('#fSessao [name="texto"]', "");
  await p.locator('#fSessao [type="submit"]').tap();
  assert.match(await p.textContent("#msgSessao"), /Não registrado: impedimento exige o motivo/);
  // linha do canal
  await p.fill('#fSessao [name="linha"]', "SESSÃO: andamento dev=D7 | metade feita");
  await p.locator('#fSessao [type="submit"]').tap();
  assert.match(await p.textContent("#msgSessao"), /Simulado: D7 · andamento/);
  await p.locator("[data-fechar]").tap();
  assert.equal(await p.getAttribute('#exec [data-dev="D7"]', "data-situacao"), "trabalhando");
  assert.match(await p.textContent("#avisoSimulacao"), /2 evento\(s\)/);
  const caixas = await p.$$eval("#exec .ex", (xs) => xs.map((x) => { const r = x.getBoundingClientRect(); return r.bottom <= innerHeight + 0.5 && !window.AcompanhamentoPainel.transborda(x); }));
  assert.deepEqual(caixas, Array(8).fill(true), "os 8 continuam cabendo com o aviso de simulação");
  await p.locator("#btDesfazer").tap();
  assert.equal(await p.getAttribute('#exec [data-dev="D7"]', "data-situacao"), "sem_info");
  assert.ok(await p.locator("#avisoSimulacao").isHidden());
  if (IMG) { await p.locator("#btResumo").tap(); await p.waitForSelector("#resumoTxt"); await p.screenshot({ path: join(SAIDAS, "monitor-resumo-galaxy-ficticio.png") }); await p.locator("[data-fechar]").tap(); }
  assert.deepEqual(erros, []); await c.close();
});

test("E-SOL-07 no Estúdio: data-sessoes lê as sessões pela Central; data-sessoes-registrar grava pelo POST da Central; sem eles, nada grava", async () => {
  comCorrecaoD7(true);
  const salvo = troca["/index.html"];
  troca["/index.html"] = salvo.replace(LINHA, LINHA.replace("<script ", '<script data-sessoes="/pts/v1/painel/sessoes?horas=48" data-sessoes-registrar="/pts/v1/sessoes" data-alerta-min="45" '));
  const c = await nav.newContext({ ...APARELHOS["dell-notebook"] }); await rotas(c);
  const agoraReal = Date.now();
  c.sessoes = [{ formato: "SESSAO-MANUAL/1", sessao_id: "manual-d5-real", dev: "D5", tipo: "inicio", em: new Date(agoraReal - 20 * 60000).toISOString(), demanda: 7, texto: "Revisão fictícia" }];
  await c.addInitScript((s) => { if (window.top === window && !sessionStorage.getItem("__t")) { sessionStorage.setItem("__t", "1"); sessionStorage.setItem("sol_sessao", JSON.stringify(s)); } }, SESSAO);
  const p = await c.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(base + "/index.html"); await pronto(p);
  await p.evaluate(() => ir("acompanhamento"));
  const f = await (await p.waitForSelector('iframe[src*="acompanhamento/index.html"]')).contentFrame();
  await f.waitForSelector('#exec [data-dev="D5"][data-situacao="trabalhando"]');
  assert.ok(c.lidos.includes("sessoes"));
  assert.match(await f.textContent("#fontes"), /Sessões manuais \(D1\/D4\)[\s\S]*1 evento/);
  assert.equal(await f.evaluate(() => window.AcompanhamentoPainel.estado().alertaMin), 45);
  assert.deepEqual(await p.evaluate(() => window.AcompanhamentoNoEstudio.sessoes), { leitura: "/pts/v1/painel/sessoes?horas=48", gravacao: "/pts/v1/sessoes", alertaMin: 45 });
  // gravação real (rota simulada no teste): POST com o token só na ponte, nunca dentro do quadro
  await f.click("#btSessao"); await f.waitForSelector("#fSessao");
  assert.match(await f.textContent("#jbox"), /Grava:/);
  await f.selectOption('#fSessao [name="dev"]', "D5"); await f.selectOption('#fSessao [name="tipo"]', "conclusao");
  await f.fill('#fSessao [name="texto"]', "revisão entregue"); await f.check('#fSessao [name="disponivel"]');
  await f.fill('#fSessao [name="entrega"]', "exemplo/ficticio@claude/d5-x@abcdef1");
  await f.click('#fSessao [type="submit"]');
  await p.waitForFunction(() => true); await f.waitForTimeout(600);
  assert.equal(c.gravados.length, 1); const g = c.gravados[0];
  assert.equal(g.corpo.dev, "D5"); assert.equal(g.corpo.tipo, "conclusao"); assert.equal(g.corpo.sessao_id, "manual-d5-real"); assert.equal(g.corpo.disponivel, true);
  assert.equal(g.auth, "Bearer " + SESSAO.access_token);
  assert.ok(!(await f.evaluate(() => JSON.stringify(window.AcompanhamentoPainel.estado()))).includes(SESSAO.access_token), "token nunca entra no quadro");
  // abrir o resumo deixa uma cópia na ponte (para a Joana/Estúdio)
  await f.click("[data-fechar]"); await f.click("#btResumo"); await f.waitForSelector("#resumoTxt");
  await p.waitForFunction(() => window.AcompanhamentoNoEstudio.resumo() && window.AcompanhamentoNoEstudio.resumo().formato === "ACOMPANHAMENTO-RESUMO/1");
  assert.ok(!c.lidos.some((x) => x.startsWith("ESCRITA")));
  // sem data-sessoes-registrar: botão indisponível, nada é gravado
  troca["/index.html"] = salvo;
  const c2 = await nav.newContext({ ...APARELHOS["dell-notebook"] }); await rotas(c2);
  await c2.addInitScript((s) => { if (window.top === window && !sessionStorage.getItem("__t")) { sessionStorage.setItem("__t", "1"); sessionStorage.setItem("sol_sessao", JSON.stringify(s)); } }, SESSAO);
  const p2 = await c2.newPage(); await p2.goto(base + "/index.html"); await pronto(p2);
  await p2.evaluate(() => ir("acompanhamento"));
  const f2 = await (await p2.waitForSelector('iframe[src*="acompanhamento/index.html"]')).contentFrame();
  await f2.waitForSelector("#exec .ex"); await f2.click("#btSessao"); await f2.waitForSelector("#fSessao");
  assert.match(await f2.textContent("#jbox"), /Indisponível:[\s\S]*data-sessoes-registrar/);
  assert.ok(await f2.locator('#fSessao [type="submit"]').isDisabled());
  assert.ok(!c2.lidos.includes("sessoes")); assert.equal((c2.gravados || []).length, 0);
  assert.deepEqual(erros, []);
  await c.close(); await c2.close(); comCorrecaoD7(false);
});

/* ---- estado_operacional do D1 (d4497e6), 25/12: a rota é SIMULADA; o relógio da página é acelerado para medir uma hora de uso ---- */
const FOP = require("../operacional/exemplo-operacional.js");
const contar = (l) => ({ central: l.filter((x) => ["central", "resumo", "classes", "demandas"].includes(x)).length, operacional: l.filter((x) => x === "operacional").length, github: l.filter((x) => x === "github").length });
async function abrirComRelogio(atributos, { ponte, ramos, operacional } = {}) {
  comCorrecaoD7(true);
  const salvo = troca["/index.html"], arq = "/aprovacao-visual/acompanhamento/acompanhamento-no-estudio.js";
  troca["/index.html"] = salvo.replace(LINHA, LINHA.replace("<script ", `<script data-intervalo="300" ${atributos} `));
  if (ponte) troca[arq] = ponte;
  const c = await nav.newContext({ ...APARELHOS["galaxy-tab-paisagem"] }); await rotas(c); c.ramos = ramos; c.operacional = operacional; if (operacional) c.central = FOP.central();
  await c.addInitScript((s) => { if (window.top === window && !sessionStorage.getItem("__t")) { sessionStorage.setItem("__t", "1"); sessionStorage.setItem("sol_sessao", JSON.stringify(s)); } }, SESSAO);
  const p = await c.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await p.clock.install({ time: new Date(FOP.AGORA) });
  await p.goto(base + "/index.html"); await p.waitForSelector("#menuGestao [data-v]", { state: "attached" }); 
  await p.waitForFunction(() => typeof VISTAS !== "undefined" && VISTAS.acompanhamento); await new Promise((ok) => setTimeout(ok, 1000));
  c.lidos.length = 0;   // as leituras que o próprio Estúdio faz ao abrir não são do painel
  await p.evaluate(() => ir("acompanhamento"));
  const f = await (await p.waitForSelector('iframe[src*="acompanhamento/index.html"]')).contentFrame(); await f.waitForSelector("#exec .ex");
  const passar = async (min) => { const n = c.lidos.length; await p.clock.fastForward(min * 60000); for (let i = 0, u = -1; i < 40 && (u !== c.lidos.length || u === n); i++) { u = c.lidos.length; await new Promise((ok) => setTimeout(ok, 120)); } };
  const fim = async () => { troca["/index.html"] = salvo; delete troca[arq]; await c.close(); comCorrecaoD7(false); assert.deepEqual(erros, []); };
  return { c, p, f, passar, fim, agora: () => p.evaluate(() => Date.now()) };
}

test("E-OP-01 uma hora a cada 5 min: com o estado_operacional a Central é consultada menos vezes que hoje; sem o atributo, nenhuma consulta nova", async () => {
  const medir = async (atr, op) => {
    let t = Date.parse(FOP.AGORA);
    const v = await abrirComRelogio(atr, { operacional: op && (() => { const d = FOP.doc(); d.lido_em = new Date(t).toISOString(); return d; }) });
    for (let i = 0; i < 12; i++) { t += 300000; await v.passar(5); }
    const r = { ...contar(v.c.lidos), daPonte: await v.p.evaluate(() => window.AcompanhamentoNoEstudio.consultas()), desdes: v.c.desdes || [], fontes: await v.f.textContent("#fontes") };
    await v.fim(); return r;
  };
  const sem = await medir("", null), com = await medir('data-operacional="/pts/v1/painel/operacional"', true);
  console.log("# 1 h, a cada 5 min · sem: " + JSON.stringify([sem.central, sem.operacional]) + " · com: " + JSON.stringify([com.central, com.operacional]));
  assert.deepEqual([sem.central, sem.operacional], [13 * 4, 0], "sem o atributo: as 4 leituras de sempre, nada novo");
  assert.equal(com.operacional, 13, "uma leitura do estado_operacional por atualização"); assert.equal(com.central, 3 * 4, "leitura completa só na abertura e a cada 30 min");
  assert.deepEqual([com.daPonte.central, com.daPonte.operacional], [com.central, com.operacional], "a contagem da ponte confere com a rede");
  assert.equal(com.desdes[0], null); assert.equal(com.desdes[1], FOP.doc().cursor, "da segunda em diante, o cursor volta igual");
  assert.match(com.fontes, /okestado_operacional \(D1\)/);
});

test("E-OP-05 quando duas ordens somem da lista sem explicação, uma só leitura completa responde por elas", async () => {
  let t = Date.parse(FOP.AGORA), some = false;
  const v = await abrirComRelogio('data-operacional="/pts/v1/painel/operacional"', { operacional: () => { const d = FOP.doc(); d.lido_em = new Date(t).toISOString(); if (some) d.ordens_abertas = d.ordens_abertas.slice(2); return d; } });
  some = true; for (let i = 0; i < 4; i++) { t += 300000; await v.passar(5); }
  assert.deepEqual([contar(v.c.lidos).central, contar(v.c.lidos).operacional], [2 * 4, 5]); assert.match(await v.f.textContent("#fontes"), /leitura completa às/); await v.fim();
});

test("E-OP-06 contrato e8b99c1: 1 h dá as mesmas 25 leituras; página cheia segue do cursor, sem leitura completa; resposta perdida repete do mesmo ponto", async () => {
  let t = Date.parse(FOP.AGORA), paginas = 0, falha = false, k = 0; const cur = () => "JO2~" + (++k) + "~1~~~~~0~~~~0";
  const doc = () => { if (falha) return null; const mais = paginas > 0; if (mais) paginas--; return { ...FOP.doc(), lido_em: new Date(t).toISOString(), cursor: cur(), ha_mais: mais }; };
  const v = await abrirComRelogio('data-operacional="/pts/v1/painel/operacional"', { operacional: doc });
  for (let i = 0; i < 12; i++) { t += 300000; await v.passar(5); }
  let n = contar(v.c.lidos); assert.deepEqual([n.central, n.operacional], [12, 13]);
  const ds = v.c.desdes; assert.equal(ds[0], null); assert.equal(ds[1], "JO2~1~1~~~~~0~~~~0"); assert.equal(ds[2], "JO2~2~1~~~~~0~~~~0", "o cursor vai como veio");
  paginas = 9; t += 300000; await v.passar(5); let m = contar(v.c.lidos); assert.deepEqual([m.central - n.central, m.operacional - n.operacional], [0, 4], "no máximo 4 páginas por atualização, nenhuma completa");
  assert.match(await v.f.textContent("#fontes"), /há mais novidades/); const ult = "JO2~" + k + "~1~~~~~0~~~~0";
  paginas = 0; t += 300000; await v.passar(5); assert.equal(v.c.desdes.at(-1), ult, "a atualização seguinte continua de onde parou"); const antes = "JO2~" + k + "~1~~~~~0~~~~0";
  falha = true; t += 300000; await v.passar(5); assert.equal(v.c.desdes.at(-1), antes);
  assert.match(await v.f.textContent("#fontes"), /estado_operacional \(D1\)[\s\S]*usando as leituras completas/); m = contar(v.c.lidos);
  falha = false; t += 300000; await v.passar(5); assert.equal(v.c.desdes.at(-1), antes, "a leitura perdida é repetida do mesmo cursor"); assert.equal(contar(v.c.lidos).central, m.central, "sem outra leitura completa"); await v.fim();
});

test("E-OP-07 impedimento de uma finalidade: já na abertura o cartão mostra disponível para outras, com o impedimento à vista e sem corte; as tarefas vão na mesma leitura", async () => {
  const T = "TSK-20270101-FICT01", c0 = FOP.central, central = () => { const c = c0(); c.ordens.push(FOP.ordem("ORD-FICT-OP9", "desenvolvedor-3", "impedida", 30, [["impedimento", 29, "d3-hml", "falta acesso fictício"]], T)); return c; };
  FOP.central = central; let v;
  try {
    v = await abrirComRelogio('data-operacional="/pts/v1/painel/operacional"', { operacional: () => { const d = FOP.doc(); d.ordens_abertas.push(FOP.aberta("ORD-FICT-OP9", "desenvolvedor-3", "impedida", 30, true, ["impedimento", 29, "d3-hml"], null, T));
      d.tarefas = [{ id: T, chaves_ocupadas: [{ codigo: "ORD-FICT-OP9", para: "desenvolvedor-3", finalidade: "auditar", situacao: "impedida" }] }]; return d; } });
  } finally { FOP.central = c0; }
  assert.deepEqual(v.c.tarefas, [T], "uma leitura só, com a tarefa da ordem impedida"); assert.equal(contar(v.c.lidos).central, 4);
  const k = v.f.locator('#exec [data-dev="D3"]'); assert.equal(await k.getAttribute("data-situacao"), "disponivel"); assert.match(await k.textContent(), /só na finalidade da ordem ORD-FICT-OP9[\s\S]*Nova ordem/);
  await v.f.waitForFunction(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(true)))));
  assert.deepEqual(await v.f.$$eval("#exec .ex", (xs) => xs.filter((x) => window.AcompanhamentoPainel.transborda(x)).map((x) => x.dataset.dev)), []);
  await k.click(); assert.match(await v.f.textContent("#jbox"), /Impedimentos atuais \(1\)[\s\S]*Validade: vencida[\s\S]*mesma finalidade só depois da baixa desta ordem; outra finalidade pode agora/); await v.fim();
});

test("E-OP-02 os oito com o estado_operacional no Galaxy Tab: situações, motivo da Central, detalhe e nenhum corte", async () => {
  const v = await abrirComRelogio('data-operacional="/pts/v1/painel/operacional"', { operacional: () => FOP.doc() });
  const sit = await v.f.$$eval("#exec .ex", (xs) => xs.map((x) => x.dataset.situacao)); assert.equal(sit.length, 8); assert.equal(sit[1], "impedido");
  assert.match(await v.f.textContent('#exec [data-dev="D1"]'), /Nova ordem\s*não agora/i);
  await v.f.waitForFunction(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(true)))));
  assert.deepEqual(await v.f.$$eval("#exec .ex", (xs) => xs.filter((x) => window.AcompanhamentoPainel.transborda(x)).map((x) => x.dataset.dev)), []);
  await v.f.locator('#exec [data-dev="D1"]').click(); assert.match(await v.f.textContent("#jbox"), /Nova ordem \(estado_operacional da Central\)[\s\S]*janela 4 de 12[\s\S]*24 h: 4 de 24/);
  await v.f.locator("[data-fechar]").click(); await v.f.locator('#exec [data-dev="D7"]').click(); assert.match(await v.f.textContent("#jbox"), /fora da Central[\s\S]*não cobre o D7/);
  await v.fim();
});

test("E-OP-03 rota ainda não publicada (404): volta às leituras de hoje, avisa e não insiste até o \"Atualizar agora\"", async () => {
  const v = await abrirComRelogio('data-operacional="/pts/v1/painel/operacional"');
  for (let i = 0; i < 3; i++) await v.passar(5);
  const n = contar(v.c.lidos); assert.equal(n.operacional, 1, "uma tentativa só"); assert.equal(n.central, 16);
  assert.match(await v.f.textContent("#fontes"), /estado_operacional \(D1\)[\s\S]*404[\s\S]*leituras completas/); assert.equal(await v.f.locator("#exec .ex").count(), 8);
  v.c.operacional = () => FOP.doc(); await v.f.click("#btAtualizar"); await v.f.waitForFunction(() => /estado_operacional \(D1\)[\s\S]*3 agentes/.test(document.getElementById("fontes").textContent));
  await v.fim();
});

test("E-OP-04 ramos: os envios da ponte não escondem mais o D4 ao D8; ramo parado não gera consulta, ramo que mudou gera uma", async () => {
  const em = (h) => FOP.H(h);
  const ramos = [{ ramo: "ponte-agentes", sha: "p1", em: em(0.01), titulo: "" }, { ramo: "claude/d4-a", sha: "a1", em: em(5), titulo: "D4 · a" }, { ramo: "claude/d8-b", sha: "b2", criadoCom: "b1", criadoEm: em(50), em: em(3), titulo: "D8 · b" }];
  const v = await abrirComRelogio("", { ramos });
  await v.passar(6); const antes = contar(v.c.lidos).github;   // abertura: lista + criações + 1 data; depois: só a lista
  const d8 = await v.f.evaluate(() => window.AcompanhamentoPainel.estado().desenvolvedores[7].monitor.ultimaAtualizacao); assert.equal(Date.parse(d8.em), Date.parse(em(3)));
  assert.equal(await v.f.evaluate(() => window.AcompanhamentoPainel.estado().desenvolvedores[3].evidencia.chave), "comprovada");
  assert.deepEqual(v.c.datas, ["claude/d8-b"]); assert.equal(antes, 4);
  ramos[1].sha = "a2"; ramos[1].em = em(-0.15); await v.passar(5);
  assert.deepEqual(v.c.datas, ["claude/d8-b", "claude/d4-a"]); assert.equal(contar(v.c.lidos).github, antes + 2);
  await v.fim();
});

/* ---- espera de recebimento (parecer do D5 sobre 857bb3a): TL-01 a TL-04 e PN-14; linha do tempo em operacional/exemplo-espera.js ---- */
const ESP = require("../operacional/exemplo-espera.js"), FOTOS = process.env.FOTOS_ESPERA || "";
const LIGADO = 'data-operacional="/pts/v1/painel/operacional"';
async function telaDaEspera(ligado, op) {
  const doc = (m, desde) => { const x = ESP.cenario(m, { ...op, desde }), d = FOP.doc(); return { ...d, ...x.doc, agentes: [...d.agentes.filter((a) => a.agente !== ESP.AG), ...x.doc.agentes], ordens_abertas: [...x.doc.ordens_abertas, ...d.ordens_abertas.filter((o) => o.para !== ESP.AG)] }; };
  const central = (m) => { const c = FOP.central(), x = ESP.cenario(m, op).central; return { ...c, limites: x.limites, ordens: [...x.ordens, ...c.ordens] }; };
  let m = 0, ant = -Infinity;
  const v = await abrirComRelogio(ligado ? LIGADO : "", { operacional: ligado ? () => { const d = doc(m, ant); ant = m - 1; return d; } : null }); v.c.central = central(0);
  const ir = async (min) => { const falta = min - m; m = min; v.c.central = central(min); await v.passar(falta); await v.f.click("#btAtualizar"); await new Promise((ok) => setTimeout(ok, 500)); await v.f.waitForFunction(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(true))))); };
  const k = v.f.locator('#exec [data-dev="D1"]');
  const ver = async (foto) => { if (FOTOS && foto) await v.p.screenshot({ path: join(FOTOS, foto + ".png") });
    assert.deepEqual(await v.f.$$eval("#exec .ex", (xs) => xs.filter((x) => window.AcompanhamentoPainel.transborda(x)).map((x) => x.dataset.dev)), [], "nenhum corte");
    return { sit: await k.getAttribute("data-situacao"), t: (await k.innerText()).replace(/\s+/g, " "), nome: await k.getAttribute("aria-label") }; };
  return { v, ir, ver, k };
}

test("TL-01 e TL-04 leitura antiga aos 14 min: Aguardando, com o tempo de espera e a tentativa à vista no cartão e no detalhe", async () => {
  const { v, ir, ver, k } = await telaDaEspera(false); await ir(14); const a = await ver("espera-leitura-antiga-14min");
  assert.equal(a.sit, "aguardando"); assert.match(a.t, /há 14 min/); assert.match(a.t, /14 min sem receber/); assert.match(a.nome, /tentativa 1 de 2/); assert.equal(contar(v.c.lidos).operacional, 0);
  await k.click(); assert.match(await v.f.textContent("#jbox"), /há 14 min · tentativa 1 de 2 · ordem ORD-FICT-ESP acionada, ainda sem recebimento registrado; se nada chegar até 12:20/); await v.fim();
});

test("TL-02 e TL-04 leitura nova: espera, retomada, redisparo e segunda falha, sem nunca indicar nova ordem", async () => {
  const { v, ir, ver } = await telaDaEspera(true);
  const passos = [[6, "aguardando", /há 6 min/, "tentativa 1 de 2"], [20.5, "aguardando", /há 20 min/, "em retomada automática"], [24, "aguardando", /há 24 min/, "tentativa 2 de 2"], [42, "impedido", /precisa da decisão do Renato/, null]];
  for (const [m, sit, tempo, nome] of passos) { await ir(m); const a = await ver("espera-leitura-nova-" + Math.floor(m) + "min"); assert.equal(a.sit, sit, "min " + m); assert.match(a.t, tempo); if (nome) assert.ok(a.nome.includes(nome), a.nome); assert.doesNotMatch(a.t, /pode agora|só outra finalidade/); }
  await v.f.locator('#exec [data-dev="D1"]').click(); assert.match(await v.f.textContent("#jbox"), /não foi recebida em 2 tentativas; reabrir ou cancelar/); await v.fim();
});

test("TL-03 duas sessões na mesma ordem: alerta no cartão e no detalhe, sem mudar a situação", async () => {
  const rec = (m, s) => [m, "recebida", "dev1-claude", "", s], { v, ir, ver, k } = await telaDaEspera(true, { fases: ["emitida", "acionada", "retomada", "redisparo", rec(23, "session_AAAAAAAAAAAA"), rec(25, "session_BBBBBBBBBBBB")] });
  await ir(26); const a = await ver("duas-sessoes"); assert.equal(a.sit, "trabalhando"); assert.match(a.t, /duas sessões|possíveis 2 sessões/); await k.click(); assert.match(await v.f.textContent("#jbox"), /Conferir qual sessão vale antes de aceitar a entrega/); await v.fim();
});

for (const [nome, ligado] of [["antiga", false], ["nova", true]]) test("LV-T3 leitura " + nome + ": página aberta e Central em 503, os limites passam de 15 min e o cartão, o detalhe e o Resumo informam, sem prever acionamento", async () => {
  const PREVE = /aciona a mesma ordem de novo|vai acionar|em retomada|recuperação automática|tentativa \d de \d/, AVISO = /desatualizados há mais de 15 min(?:,| \() ?última leitura 10\/01 12:08\)/;
  const { v, ir, ver, k } = await telaDaEspera(ligado, { fases: ["emitida", "acionada"] }), caixa = () => v.f.textContent("#jbox"), lida = () => v.f.textContent("#lidoEm b"), resumo = () => v.f.evaluate(() => window.AcompanhamentoPainel.resumo());
  await ir(8); let a = await ver(); assert.match(a.nome, /aciona a mesma ordem de novo/); assert.doesNotMatch(a.t, /desatualizados/); const hora = await lida();
  v.c.falharCentral = true; v.c.operacional = () => null; await k.click(); assert.match(await caixa(), PREVE);
  await v.passar(14); assert.match(await caixa(), PREVE, "14 min: ainda vale"); assert.match(await v.f.textContent("#alertaAntigo"), /503/);
  const n = contar(v.c.lidos); await v.p.clock.fastForward(75000); await v.f.waitForFunction(() => /desatualizados/.test(document.getElementById("jbox").textContent)); assert.deepEqual(contar(v.c.lidos).github, n.github);
  assert.match(await caixa(), AVISO); assert.doesNotMatch(await caixa(), PREVE, "o detalhe aberto muda sozinho"); assert.match(await caixa(), /Limites da Central/);
  if (FOTOS) await v.p.screenshot({ path: join(FOTOS, "limites-detalhe-" + nome + ".png") }); await v.f.click("[data-fechar]");
  a = await ver("limites-cartao-" + nome); assert.equal(a.sit, "aguardando"); assert.match(a.t, /Limites\s*indisponíveis/i); assert.match(a.nome, AVISO); assert.doesNotMatch(a.nome + a.t, PREVE); assert.equal(await lida(), hora, "a hora da última leitura não muda");
  await v.f.click("#btResumo"); assert.match(await v.f.textContent("#resumoTxt"), AVISO); assert.doesNotMatch(await v.f.textContent("#resumoTxt"), PREVE); if (FOTOS) await v.p.screenshot({ path: join(FOTOS, "limites-resumo-" + nome + ".png") });
  await v.f.waitForFunction(() => true); const j = await v.p.evaluate(() => window.AcompanhamentoNoEstudio.resumo()); assert.ok(j.desenvolvedores[0].espera.limitesDesatualizados); assert.equal((await resumo()).desenvolvedores[0].espera.previsao, null);
  v.c.falharCentral = false; const x = ESP.cenario(24, { fases: ["emitida", "acionada"] }); v.c.central = { ...FOP.central(), ...x.central }; v.c.operacional = ligado ? () => x.doc : null; await v.f.evaluate(() => document.getElementById("btAtualizar").click());
  await v.f.waitForFunction(() => !/desatualizados/.test(document.getElementById("resumoTxt").textContent)); await v.fim();
});

for (const [nome, ligado] of [["antiga", false], ["nova", true]]) test("FP-03 leitura " + nome + ": com a Central em 503, 'pode agora' vira 'Disponibilidade não confirmada'; quando ela responde, a atualização automática restabelece tudo sozinha", async () => {
  const { v, ir, ver } = await telaDaEspera(ligado, { fases: ["emitida", "acionada"] }), k3 = v.f.locator('#exec [data-dev="D3"]'), t3 = async () => (await k3.innerText()).replace(/\s+/g, " "), PODE = /pode agora/i;
  await ir(8); const antes = [await t3(), await k3.getAttribute("data-situacao"), (await ver()).nome]; if (ligado) { assert.match(antes[0], PODE); assert.equal(antes[1], "disponivel"); }
  const bom = v.c.operacional; v.c.falharCentral = true; v.c.operacional = () => null; await k3.click(); if (ligado) assert.match(await v.f.textContent("#jbox"), PODE); await v.passar(14); await v.p.clock.fastForward(75000);
  await v.f.waitForFunction(() => /indisponíveis/.test(document.querySelector('#exec [data-dev="D1"]').textContent)); const caixa = await v.f.textContent("#jbox"); assert.doesNotMatch(caixa, PODE, "o detalhe aberto muda sozinho");
  if (ligado) { assert.match(caixa, /Disponibilidade não confirmada/); assert.match(await t3(), /Disponibilidade não confirmada/); assert.notEqual(await k3.getAttribute("data-situacao"), "disponivel"); if (FOTOS) await v.p.screenshot({ path: join(FOTOS, "nao-confirmada-detalhe.png") }); }
  assert.doesNotMatch(await v.f.evaluate(() => window.AcompanhamentoPainel.resumo().texto), PODE); await v.f.click("[data-fechar]"); await ver("nao-confirmada-" + nome); if (!ligado) { assert.equal(await k3.getAttribute("data-situacao"), antes[1]); assert.doesNotMatch(await t3(), /não confirmada/, "sem o estado_operacional não há permissão a vencer"); }
  // a Central volta: nenhum clique, só a atualização automática de 5 em 5 min
  const agora = ESP.cenario(28, { fases: ["emitida", "acionada", "retomada", "redisparo"] }), op = () => { const d = FOP.doc(); return { ...d, ...agora.doc, lido_em: ESP.iso(28), limites: ESP.limitesHml(28), agentes: [...d.agentes.filter((a) => a.agente !== ESP.AG), ...agora.doc.agentes], ordens_abertas: [...agora.doc.ordens_abertas, ...d.ordens_abertas.filter((o) => o.para !== ESP.AG)] }; };
  const c = FOP.central(); v.c.central = { ...c, limites: ESP.limitesHml(28), ordens: [...agora.central.ordens, ...c.ordens] }; v.c.falharCentral = false; if (ligado) v.c.operacional = op; assert.ok(bom || !ligado);
  await v.passar(5); await v.f.waitForFunction(() => document.getElementById("alertaAntigo").hidden && !/indisponíveis|não confirmada/.test(document.getElementById("exec").textContent));
  assert.match((await ver("restabelecida-" + nome)).nome, /tentativa 2 de 2/); assert.equal(await k3.getAttribute("data-situacao"), antes[1]); if (ligado) assert.match(await t3(), PODE); await v.fim();
});

test("R-1 modo operacional desligado: página aberta com a Central em 503, depois de 15 min 'Disponível' vira 'Disponibilidade não confirmada' no cartão, no detalhe e no Resumo; volta sozinho quando a Central responde", async () => {
  const v = await abrirComRelogio('data-sessoes="/pts/v1/painel/sessoes"'), sits = () => v.f.$$eval("#exec .ex", (xs) => xs.map((x) => x.dataset.situacao)), k = (d) => v.f.locator(`#exec [data-dev="${d}"]`);
  const central = FOP.central(); central.ordens.push(FOP.ordem("ORD-FICT-OP5", "dev1-claude", "concluida", 2, [["recebida", 1.9, "dev1-claude"], ["conclusao", 1, "dev1-claude", "pronto"]])); v.c.central = central; v.c.resumo = FOP.resumo();
  await v.passar(5); await v.f.waitForFunction(() => document.querySelector('#exec [data-dev="D1"]').dataset.situacao === "disponivel"); const antes = await sits(), hora = await v.f.textContent("#lidoEm b"); assert.equal(antes[0], "disponivel", "pela Central"); assert.equal(antes[5], "disponivel", "por sessão manual"); assert.equal(contar(v.c.lidos).operacional, 0);
  v.c.falharCentral = true; await k("D1").click(); await v.passar(14); assert.deepEqual(await sits(), antes, "14 min: ainda vale"); await v.p.clock.fastForward(75000);
  await v.f.waitForFunction(() => /Disponibilidade não confirmada/.test(document.getElementById("jbox").textContent)); assert.doesNotMatch(await v.f.textContent("#jbox"), /Disponível para nov/, "o detalhe aberto muda sozinho"); if (FOTOS) await v.p.screenshot({ path: join(FOTOS, "r1-detalhe.png") }); await v.f.click("[data-fechar]"); await new Promise((ok) => setTimeout(ok, 400));
  const depois = await sits(); assert.ok(!depois.includes("disponivel")); depois.forEach((x, i) => { if (antes[i] !== "disponivel") assert.equal(x, antes[i]); }); for (const d of ["D1", "D6"]) assert.match(await k(d).textContent(), /Disponibilidade não confirmada/); assert.equal(await v.f.textContent("#lidoEm b"), hora, "a hora da leitura não muda");
  if (FOTOS) await v.p.screenshot({ path: join(FOTOS, "r1-cartao.png") }); assert.deepEqual(await v.f.$$eval("#exec .ex", (xs) => xs.filter((x) => window.AcompanhamentoPainel.transborda(x)).map((x) => x.dataset.dev)), [], "nenhum corte");
  await v.f.click("#btResumo"); const t = await v.f.textContent("#resumoTxt"); assert.match(t, /🔵 Disponível: —/); assert.match(t, /Disponibilidade não confirmada: última leitura da Central 10\/01 12:05, há mais de 15 min/);
  v.c.falharCentral = false; await v.passar(5); await v.f.waitForFunction(() => !/não confirmada/.test(document.getElementById("resumoTxt").textContent)); await v.f.click("[data-fechar]"); assert.deepEqual(await sits(), antes, "voltou sem nenhum clique em Atualizar"); await v.fim();
});

test("PN-14 oito painéis ao mesmo tempo durante a retomada: só leituras, nenhum disparo, e a mesma resposta em todos", async () => {
  const pedidos = [], abertos = [];
  for (let i = 0; i < 8; i++) { const x = await telaDaEspera(true); x.v.c.on("request", (r) => { if (!r.url().startsWith(base)) pedidos.push(r.method() + " " + r.url()); }); abertos.push(x); }
  await Promise.all(abertos.map((x) => x.ir(20.5))); const vistos = await Promise.all(abertos.map((x) => x.k.getAttribute("aria-label")));
  assert.equal(new Set(vistos).size, 1); assert.match(vistos[0], /em retomada automática/); assert.equal(pedidos.filter((u) => u.includes("/painel/operacional")).length % 8, 0); assert.ok(abertos.every((x) => x.v.c.lidos.includes("operacional")));
  assert.deepEqual(pedidos.filter((u) => !u.startsWith("GET ") || /ciclo|acionar|\/ordens?\b/.test(u)), []); for (const x of abertos.reverse()) { assert.ok(!x.v.c.lidos.some((l) => l.startsWith("ESCRITA"))); await x.v.fim(); }
});

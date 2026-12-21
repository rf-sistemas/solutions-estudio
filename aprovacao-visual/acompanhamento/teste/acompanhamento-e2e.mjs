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
  if (idx.includes(LINHA)) troca["/index.html"] = idx;   // ensaio: o patch já foi aplicado de verdade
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
    for (const rot of ["Atividade", "Atualizado", "Progresso", "Impedimentos", "Aprovação"]) assert.ok(txt.includes(rot), rot);
    assert.match(await p.textContent('[data-dev="D4"]'), /Comunicação e integração/);
    assert.match(await p.textContent('[data-dev="D6"]'), /Aprovação visual e painéis/);
    assert.match(await p.textContent('[data-dev="D8"]'), /Integração e validação ponta a ponta/);
    // as cinco situações, cada uma com marca própria (classe e ícone), e nenhuma linha resumida no meio de uma palavra
    assert.deepEqual(await p.$$eval("#exec .ex", (xs) => xs.map((x) => x.querySelector("[data-sit]").dataset.sit)), ["trabalhando", "impedido", "sem_info", "comprovada", "sem_info", "sem_info", "sem_info", "sem_info"]);
    assert.deepEqual(await p.$$eval("#exec .ex", (xs) => xs.map((x) => x.querySelector("[data-disp]").dataset.disp)), ["disponivel", "indisponivel", "indisponivel", "indisponivel", "sem_dados", "a_confirmar", "indisponivel", "sem_dados"]);
    const f = await p.textContent("#filtros");
    for (const k of ["trabalhando", "comprovada", "disponiveis", "impedido", "sem_info"]) assert.equal(await p.locator(`#filtros [data-f="${k}"]`).count(), 1, k);
    assert.match(f, /Trabalhando[\s\S]*1[\s\S]*Comprovada[\s\S]*Disponíveis[\s\S]*Impedidos[\s\S]*Sem informação/);
    const cortes = await p.$$eval("#exec .fit", (xs) => xs.filter((x) => x.scrollHeight > x.clientHeight + 1).length);
    assert.equal(cortes, 0, "nenhuma linha transbordando");
    assert.match(await p.textContent('#exec [data-dev="D1"]'), /Montar a tela fictícia de cadastro/, "D1: atividade inteira quando cabe");
    await p.locator('#filtros [data-f="disponiveis"]').tap();
    assert.deepEqual(await p.$$eval("#exec .sig", (s) => s.map((x) => x.textContent)), ["D1"]);
    await p.locator('#filtros [data-f="todos"]').tap();
    const pequenosEx = await p.evaluate(() => [...document.querySelectorAll("button")].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 44).map((b) => b.textContent.trim()));
    assert.deepEqual(pequenosEx, []);
    if (IMG) await p.screenshot({ path: join(SAIDAS, `acomp-exec-${nome}.png`), fullPage: false });
    // cartão executivo abre os detalhes já existentes + estado operacional, progresso comprovado e Maestro
    await p.locator('#exec [data-dev="D1"]').tap();
    await p.waitForSelector("#janela.on");
    assert.match(await p.textContent("#jbox"), /Situação agora[\s\S]*Trabalhando agora[\s\S]*Estado operacional[\s\S]*Progresso comprovado[\s\S]*Maestro \(D1\) · simulação[\s\S]*Impedimentos atuais/);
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
    if (u.startsWith("https://api.github.com/repos/")) { c.lidos.push("github"); return r.fulfill({ json: FIC.repositorio.map((x) => ({ ref: "refs/heads/" + x.ramo, after: x.sha, timestamp: x.em })) }); }
    if (!/supabase\.co/.test(u)) return r.abort();
    if (u.includes("/pts-hml/pts/v1/painel/central")) { c.lidos.push("central"); return c.falharCentral ? r.fulfill({ status: 503, json: { erro: "fora do ar (teste)" } }) : r.fulfill({ json: FIC.central }); }
    if (u.includes("/pts-hml/pts/v1/painel/resumo")) { c.lidos.push("resumo"); return r.fulfill({ json: FIC.resumo }); }
    if (u.includes("/rest/v1/projetos")) return r.fulfill({ json: PROJETOS });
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
  assert.match(await f.textContent('[data-dev="D7"]'), /indisponível/i, "cadastro proposto no Registro");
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

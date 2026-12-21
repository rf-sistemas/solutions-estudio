// D6 · Demanda nº 20, etapa 7 (APROVADA) — produtividade DENTRO do Estúdio (SOL v14 + patch sol-v14-produtividade.patch).
// Roda na cópia da SOL com o patch (o ensaio copia este arquivo para lá). Navegador real (Chromium/Playwright), servidor em 127.0.0.1;
// o Supabase é SIMULADO por interceptação, como nos testes do D7 (nada sai da máquina, nada é gravado no banco).
// Uso (na raiz da cópia): node --test aprovacao-visual/teste/produtividade-sol.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";

const RAIZ = new URL("../../", import.meta.url).pathname;
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync) || "playwright";
const { chromium } = await import(PW);
const CHROME = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".png": "image/png", ".css": "text/css", ".webmanifest": "application/manifest+json", ".json": "application/json" };
const FICTICIOS = /Ana Lima|Bruno|Carla|Clínica Horizonte|Sistema Exemplo|fictíci/;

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

async function contexto({ largura = 1400, altura = 800, toque = false, login = false } = {}) {
  const c = await nav.newContext({ viewport: { width: largura, height: altura }, hasTouch: toque });
  await c.route((u) => !u.href.startsWith(base), (r) => {
    const u = r.request().url();
    if (!/supabase\.co/.test(u)) return r.abort();
    if (u.includes("/rest/v1/projetos")) return r.fulfill({ json: [{ id: "tst", sigla: "TS", nome: "Projeto de teste", codigo: "TST", versao: 3, cor: "#2f6bff", repo: "x/y", arquivo: "index.html", site: base + "/paineis/LEIA-ME.md", ordem: 1, ativo: true }] });
    if (u.includes("/functions/v1/estudio-motor")) return r.fulfill({ json: { pedido: null, mensagens: [], versoes: [] } });
    if (u.includes("/rest/v1/")) return r.fulfill({ json: [] });
    return r.fulfill({ json: {} });
  });
  if (login) await c.addInitScript(() => { if (window.top === window) sessionStorage.setItem("sol_sessao", JSON.stringify({ access_token: "teste", user: { email: "comercial@rflogistica.com.br", user_metadata: {} } })); });
  return c;
}
async function abrir(opc = {}) {
  const c = await contexto(opc), p = await c.newPage(), erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  p.on("console", (m) => m.type() === "error" && !/net::ERR_FAILED|ERR_BLOCKED/.test(m.text()) && erros.push(m.text()));
  await p.goto(base + (opc.login ? "/index.html" : "/index.html?demo=1"));
  await p.waitForFunction(() => window.EstudioPaineis && window.SOL_VISUAL && window.D6NoEstudio);
  if (!opc.login) await p.evaluate(() => { const a = [...document.querySelectorAll("*")].find((n) => n.children.length === 0 && /Sistema MR/.test(n.textContent)); a && a.click(); });
  await p.waitForSelector("#devp", { state: "attached" });
  await p.evaluate(() => { if (document.body.classList.contains("semdev")) EstudioPaineis.reabrir("dev"); });
  await p.waitForSelector('#abas [data-a="d6"]'); await p.waitForTimeout(200);
  return { p, c, erros };
}
async function marcacao(p, { comCamada = true } = {}) {
  await p.click('#abas [data-a="d6"]');
  await p.waitForFunction(() => { const f = window.D6NoEstudio && D6NoEstudio.quadro; return f && f.contentWindow && f.contentWindow.SolD6 && f.contentWindow.SolD6.pronto; }, null, { timeout: 15000 });
  const f = p.frames().find((x) => x.url().includes("prototipo/index.html"));
  if (comCamada) await f.waitForFunction(() => window.SolProdutividade && SolProdutividade.pronto, null, { timeout: 10000 });
  else await f.waitForTimeout(1200);
  return f;
}
// print real (400×300) entra pela ponte, como a captura faz; depois 3 marcações pela API da marcação
async function telaComMarcas(p, f) {
  const png = await f.evaluate(() => { const c = document.createElement("canvas"); c.width = 400; c.height = 300; const g = c.getContext("2d");
    g.fillStyle = "#f4f6fb"; g.fillRect(0, 0, 400, 300); g.fillStyle = "#0a2a6b"; g.fillRect(0, 0, 400, 40); g.fillStyle = "#1e8e3e"; g.fillRect(40, 200, 140, 36); return c.toDataURL("image/png"); });
  await p.evaluate((img) => D6NoEstudio.enviar({ tipo: "importar", dados: { imagem: img, projeto: "TST", versao: 3, metodo: "print" } }), png);
  await f.waitForFunction(() => SolD6.T.ativa && SolD6.T.ativa !== "REV-0001" && SolD6.r().estado.versoes.length > 0, null, { timeout: 8000 });
  return f.evaluate(() => { const T = SolD6.T, r = SolD6.r(), vid = r.estado.proposta;
    const a = r.marcar(T.eu, vid, { tipo: "retangulo", cor: "#e53935", espessura: 4, pontos: [[40, 200], [180, 236]] });
    const b = r.marcar(T.eu, vid, { tipo: "seta", cor: "#2f6bff", espessura: 4, pontos: [[300, 150], [200, 210]] });
    const c = r.marcar(T.eu, vid, { tipo: "circulo", cor: "#fb8c00", espessura: 4, pontos: [[20, 10], [120, 34]] });
    SolD6.depois(); return { vid, ids: [a.id, b.id, c.id] }; }).then(async (x) => {
    await f.waitForFunction(() => document.querySelectorAll("#listaObs [data-n]").length === 3, null, { timeout: 5000 }); return x; });   // o painel se refaz no próximo quadro
}

test("S01 modo Estúdio (login real simulado): a ponte liga a produtividade, com a pessoa e o projeto reais e sem nada fictício", async () => {
  const { p, c, erros } = await abrir({ login: true });
  assert.equal(await p.evaluate(() => SOL_VISUAL.modo), "estudio");
  const src = await p.evaluate(() => D6NoEstudio.quadro ? D6NoEstudio.quadro.src : null);
  const f = await marcacao(p);
  const src2 = await p.evaluate(() => D6NoEstudio.quadro.src);
  assert.match(src2, /prototipo\/index\.html\?embutido=1&produtividade=1$/, "a ponte não pediu a produtividade: " + (src2 || src));
  const d = await f.evaluate(() => ({ eu: SolD6.T.eu, estudio: document.documentElement.classList.contains("modo-estudio"), selo: !!document.querySelector(".selo-prev"),
    card: !!document.getElementById("cardObs"), lupa: !!document.getElementById("btLupa"), at: !!document.getElementById("btAtalhos"), txt: document.body.innerText }));
  assert.equal(d.eu, "renato.couto"); assert.equal(d.estudio, true);
  assert.equal(d.selo, false, "faixa de demonstração dentro do Estúdio"); assert.ok(d.card && d.lupa && d.at, "camada da etapa 7 incompleta");
  assert.doesNotMatch(d.txt, FICTICIOS);
  assert.deepEqual(erros, []); await c.close();
});

test("S02 no Estúdio: numeração, anotação presa à marcação (no histórico), navegação e relatório sem “dados fictícios”", async () => {
  const { p, c, erros } = await abrir({ login: true });
  const f = await marcacao(p); const { vid, ids } = await telaComMarcas(p, f);
  const o = await f.evaluate(() => SolProdutividade.obsAtivas().map((x) => [x.n, x.marcacao]));
  assert.deepEqual(o.map((x) => x[0]), [1, 2, 3]); assert.deepEqual(o.map((x) => x[1]), ids);
  assert.equal(await f.evaluate(() => document.querySelectorAll("#listaObs [data-n]").length), 3);
  assert.ok(await f.evaluate(() => SolProdutividade.anotar(2, { texto: "Botão mais à direita" })), "anotação recusada");
  const an = await f.evaluate(() => { const s = SolD6.r().estado; return { a: s.anotacoes.map((x) => [x.autor, x.marcacao, x.texto]), ev: s.registro.filter((e) => e.tipo === "anotou_marcacao").length, ok: SolD6.r().conferirCadeia().ok }; });
  assert.deepEqual(an.a, [["renato.couto", ids[1], "Botão mais à direita"]]); assert.equal(an.ev, 1); assert.equal(an.ok, true);
  await f.evaluate(() => SolProdutividade.ir(3)); assert.equal(await f.evaluate(() => SolProdutividade.st.foco), 3);
  await f.evaluate(() => SolProdutividade.executar("proxima")); assert.equal(await f.evaluate(() => SolProdutividade.st.foco), 1, "não deu a volta");
  const rel = await f.evaluate(async () => { const d = await SolProdutividade.dadosRelatorio(); const h = await SolProdutividade.relatorio({ baixar: false });
    return { demo: d.demonstracao, pessoas: d.pessoas, n: d.versoes.reduce((s, v) => s + v.observacoes.length, 0), h }; });
  assert.equal(rel.demo, false); assert.deepEqual(rel.pessoas, { "renato.couto": "renato.couto" }); assert.equal(rel.n, 3);
  assert.doesNotMatch(rel.h, FICTICIOS); assert.match(rel.h, /publicacao_autorizada: false/); assert.match(rel.h, /Botão mais à direita/); assert.ok(!/<script/i.test(rel.h));
  // o pacote do canal (etapa 6) leva as anotações; sem imagens, o áudio iria como referência
  const pac = await f.evaluate(() => SolD6.pacote()); assert.equal(pac.anotacoes.length, 1); assert.equal(pac.anotacoes[0].versao, vid);
  assert.deepEqual(erros, []); await c.close();
});

test("S03 atalhos no Estúdio: guardados por pessoa logada; depois de Sair nada é gravado no aparelho", async () => {
  const { p, c, erros } = await abrir({ login: true });
  const f = await marcacao(p);
  await f.evaluate(() => { SolProdutividade.abrirAtalhos(); document.querySelector('[data-ac="lupa"]').value = "k"; document.getElementById("atSalvar").click(); });
  const k = await f.evaluate(() => Object.keys(localStorage).filter((x) => /atalhos/.test(x)));
  assert.deepEqual(k, ["sol-d6-estudio-atalhos-v1:renato.couto"]);
  assert.equal(await f.evaluate(() => JSON.parse(localStorage.getItem("sol-d6-estudio-atalhos-v1:renato.couto")).lupa), "k");
  // Sair (I-1 da v13): a sessão some; a tela do D6 não grava mais nada
  await f.evaluate(() => { localStorage.removeItem("sol-d6-estudio-atalhos-v1:renato.couto"); SolD6.vivo = () => false;
    SolProdutividade.abrirAtalhos(); document.querySelector('[data-ac="lupa"]').value = "j"; document.getElementById("atSalvar").click(); });
  assert.equal(await f.evaluate(() => localStorage.getItem("sol-d6-estudio-atalhos-v1:renato.couto")), null, "gravou depois de Sair");
  assert.deepEqual(erros, []); await c.close();
});

test("S04 Galaxy Tab (1280×800, toque) e Dell 2 em 1 (1366×768): painel de observações inteiro e alvos ≥ 44 px dentro do Estúdio", async () => {
  for (const [w, h, toque] of [[1280, 800, true], [1366, 768, true], [800, 1280, true]]) {
    const { p, c, erros } = await abrir({ login: true, largura: w, altura: h, toque });
    const f = await marcacao(p); await telaComMarcas(p, f);
    // o título do cartão (.abre) segue o padrão dos cartões aprovados nas etapas 1–4 (Decisão, Conversa…); os botões de uso têm 44 px
    const r = await f.evaluate(() => {
      const card = document.getElementById("cardObs"); card.scrollIntoView();
      const alvos = [...card.querySelectorAll("button:not(.abre)")].filter((b) => b.getClientRects().length).map((b) => { const q = b.getBoundingClientRect(); return [b.id || b.textContent.trim(), Math.round(q.width), Math.round(q.height)]; });
      const cortados = [...card.querySelectorAll("*")].filter((n) => n.children.length === 0 && n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).overflow !== "visible").map((n) => n.textContent.slice(0, 30));
      return { pequenos: alvos.filter((a) => a[1] < 44 || a[2] < 44), cortados, n: card.querySelectorAll("#listaObs [data-n]").length };
    });
    assert.equal(r.n, 3, `${w}×${h}: lista`); assert.deepEqual(r.pequenos, [], `${w}×${h}: alvos pequenos`); assert.deepEqual(r.cortados, [], `${w}×${h}: texto cortado`);
    assert.deepEqual(erros, []); await c.close();
  }
});

test("S05 modo demonstração do Estúdio: a produtividade aparece marcada como demonstração; nada do Estúdio muda", async () => {
  const { p, c, erros } = await abrir();
  const f = await marcacao(p);
  const d = await f.evaluate(() => ({ estudio: document.documentElement.classList.contains("modo-estudio"), selo: (document.querySelector(".selo-prev") || {}).textContent || "" }));
  assert.equal(d.estudio, false); assert.match(d.selo, /Demonstração/);
  const abas = await p.evaluate(() => [...document.querySelectorAll("#abas button")].map((b) => b.dataset.a));
  assert.ok(abas.includes("d6") && abas.includes("cap"), "abas do Estúdio: " + abas);
  assert.deepEqual(erros, []); await c.close();
});

test("S06 reversão por aparelho: localStorage “sol-d6-produtividade” = “0” desliga a camada e a marcação aprovada segue igual", async () => {
  const { p, c, erros } = await abrir({ login: true });
  await p.evaluate(() => localStorage.setItem("sol-d6-produtividade", "0"));
  const f = await marcacao(p, { comCamada: false });
  const d = await f.evaluate(() => ({ camada: !!window.SolProdutividade, card: !!document.getElementById("cardObs"), lupa: !!document.getElementById("btLupa"), pronto: SolD6.pronto, ferr: !!document.querySelector(".ferr") }));
  assert.deepEqual(d, { camada: false, card: false, lupa: false, pronto: true, ferr: true });
  assert.deepEqual(erros, []); await c.close();
});

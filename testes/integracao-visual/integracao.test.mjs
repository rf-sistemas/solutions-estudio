// Demanda 20 — integração visual (SOL v12, D7): Estúdio real + painéis do D7 + navegação/captura/marcação do D6
// + compartilhar prints do Android. Navegador real (Chromium), servidor em 127.0.0.1; o Supabase é SIMULADO
// por interceptação (nada sai da máquina, nada é gravado no banco).
// Uso: node --test testes/integracao-visual/integracao.test.mjs
//      (PLAYWRIGHT=<index.mjs do playwright> e CHROME=<executável> se estiverem em outro lugar)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";

const RAIZ = new URL("../../", import.meta.url).pathname;
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const { chromium } = await import(PW);
const CHROME = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".png": "image/png", ".css": "text/css", ".webmanifest": "application/manifest+json", ".json": "application/json" };
const FICTICIOS = /Ana Lima|Bruno|Carla|Clínica Horizonte|Sistema Exemplo|fictíci/;
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGP8z8Dwn4GBgYGJgYGBAQAh9gIDXb5NAQAAAABJRU5ErkJggg==";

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

// Supabase simulado: um projeto real de teste, sem conversas; o resto da internet é cortado.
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
async function abrir(opc = {}, caminho = opc.login ? "/index.html" : "/index.html?demo=1") {
  const c = await contexto(opc), p = await c.newPage(), erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  p.on("console", (m) => m.type() === "error" && !/net::ERR_FAILED|ERR_BLOCKED/.test(m.text()) && erros.push(m.text()));
  await p.goto(base + caminho);
  await p.waitForFunction(() => window.EstudioPaineis && window.SOL_VISUAL && window.D6NoEstudio && window.CapturaNoEstudio);
  if (!opc.login) { await p.evaluate(() => { const a = [...document.querySelectorAll("*")].find((n) => n.children.length === 0 && /Sistema MR/.test(n.textContent)); a && a.click(); }); }
  await p.waitForSelector("#devp", { state: "attached" });
  await p.evaluate(() => { if (document.body.classList.contains("semdev")) EstudioPaineis.reabrir("dev"); });
  await p.waitForSelector('#abas [data-a="d6"]'); await p.waitForTimeout(200);
  return { p, c, erros };
}
const quadro = (p, trecho) => p.frames().find((f) => f.url().includes(trecho));
async function aba(p, a, trecho) {
  await p.click(`#abas [data-a="${a}"]`);
  await p.waitForFunction((t) => [...document.querySelectorAll("iframe")].some((f) => f.src.includes(t) && f.contentWindow && f.contentDocument && f.contentDocument.readyState === "complete"), trecho);
  await p.waitForTimeout(600); return quadro(p, trecho);
}

test("I-01 SOL v17 com as abas do D6 e os painéis do D7, sem erros (modo demonstração)", async () => {
  const { p, c, erros } = await abrir();
  const r = await p.evaluate(() => ({ v: document.querySelector('meta[name="rf-versao"]').content, abas: [...document.querySelectorAll("#abas button")].map((b) => b.dataset.a), ep: document.body.classList.contains("ep-ativo"), modo: SOL_VISUAL.modo, manifest: !!document.querySelector('link[rel="manifest"]') }));
  assert.equal(r.v, "17"); assert.ok(r.ep, "painéis ligados"); assert.equal(r.modo, "demonstracao"); assert.ok(r.manifest);
  assert.ok(r.abas.includes("d6") && r.abas.includes("cap") && r.abas.includes("cmp"), "abas Marcar alterações, Navegar e capturar e Comparar versões: " + r.abas);
  const f = await aba(p, "d6", "prototipo/index.html");
  assert.ok(await f.evaluate(() => !!window.SolD6), "D6 carregou dentro da prévia");
  assert.deepEqual(erros, []); await c.close();
});

test("I-02 abas e etapas nunca cortadas: computador, tablet (toque) e prévia no mínimo", async () => {
  for (const [w, h, toque, estreito] of [[1400, 800, false, false], [1280, 800, true, false], [1100, 760, false, true], [900, 1200, true, true]]) {
    const { p, c } = await abrir({ largura: w, altura: h, toque });
    if (estreito) { const b = await p.locator('[data-div="dev"]').boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + 200); await p.mouse.down(); await p.mouse.move(w - 10, b.y + 200, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(200); }
    const r = await p.evaluate(() => {
      const abas = document.getElementById("abas"), ra = abas.getBoundingClientRect();
      const bts = [...abas.querySelectorAll("button")].filter((b) => b.offsetParent);
      return { dev: Math.round(document.getElementById("devp").getBoundingClientRect().width),
        fora: bts.filter((b) => { const x = b.getBoundingClientRect(); return x.right > ra.right + 1 || x.left < ra.left - 1 || b.scrollWidth > b.clientWidth + 1; }).map((b) => b.textContent.trim()),
        rola: abas.scrollWidth > abas.clientWidth + 1,
        etapas: [...document.querySelectorAll(".chathead .passos span")].filter((s) => s.getClientRects().length > 1).map((s) => s.textContent) };
    });
    if (estreito) assert.ok(r.dev <= (await p.evaluate(() => EstudioPaineis.MIN.dev)) + 2, `prévia no mínimo em ${w}: ${r.dev}`);
    assert.deepEqual(r.fora, [], `abas cortadas em ${w}px`); assert.equal(r.rola, false, `abas com rolagem escondida em ${w}px`);
    assert.deepEqual(r.etapas, [], `etapa partida em ${w}px`); await c.close();
  }
});

test("I-03 modo Estúdio com login: D6 e captura usam a pessoa e o projeto reais, sem dados fictícios", async () => {
  const { p, c, erros } = await abrir({ login: true });
  const vis = await p.evaluate(() => ({ modo: SOL_VISUAL.modo, pessoa: SOL_VISUAL.pessoa, projeto: SOL_VISUAL.projeto }));
  assert.equal(vis.modo, "estudio"); assert.equal(vis.pessoa.id, "renato.couto"); assert.equal(vis.projeto, "TST");
  const f = await aba(p, "d6", "prototipo/index.html");
  const d6 = await f.evaluate(() => ({ eu: SolD6.T.eu, revs: Object.keys(SolD6.T.revs), txt: document.body.innerText, pessoas: [...document.querySelectorAll("select option")].map((o) => o.textContent) }));
  assert.equal(d6.eu, "renato.couto"); assert.deepEqual(d6.revs, ["REV-0001"]);
  assert.doesNotMatch(d6.txt, FICTICIOS); assert.doesNotMatch(d6.pessoas.join("|"), FICTICIOS);
  await p.evaluate((png) => D6NoEstudio.enviar({ tipo: "importar", dados: { imagem: "data:image/png;base64," + png, projeto: "TST", versao: 3, metodo: "print" } }), PNG);
  await p.waitForTimeout(1200);
  const imp = await f.evaluate(() => { const r = SolD6.r(); return { ativa: SolD6.T.ativa, part: JSON.stringify((r.exportar && r.exportar().participantes) || r.participantes || {}) }; });
  assert.notEqual(imp.ativa, "REV-0001", "a captura abriu uma revisão nova"); assert.equal(imp.part, JSON.stringify({ "renato.couto": "revisor" }));
  const k = await aba(p, "cap", "captura/index.html");
  const cap = await k.evaluate(() => ({ eu: SolCaptura.T.eu, txt: document.body.innerText }));
  assert.equal(cap.eu, "renato.couto"); assert.doesNotMatch(cap.txt, FICTICIOS);
  assert.deepEqual(erros, []); await c.close();
});

test("I-04 modo demonstração e D6 isolado continuam como o D6 entregou (exemplos só fora do login)", async () => {
  const { p, c } = await abrir();
  const f = await aba(p, "d6", "prototipo/index.html");
  assert.ok(await f.evaluate(() => Object.keys(SolD6.T.revs).length > 1), "demonstração mantém as revisões de exemplo do D6");
  const s = await c.newPage(); await s.goto(base + "/aprovacao-visual/prototipo/index.html"); await s.waitForFunction(() => window.SolD6);
  assert.ok(await s.evaluate(() => !document.documentElement.classList.contains("modo-estudio")));
  await c.close();
});

test("I-05 arrastar (caneta e dedo), maximizar e ocultar não recarregam a marcação nem a captura", async () => {
  const { p, c, erros } = await abrir({ largura: 1280, altura: 800, toque: true, login: true });
  const f = await aba(p, "d6", "prototipo/index.html"); await f.evaluate(() => { window.__marca = 42; });
  const k = await aba(p, "cap", "captura/index.html"); await k.evaluate(() => { window.__marca = 43; });
  const nos = await p.evaluate(() => [...document.querySelectorAll("iframe")].map((x) => (x.__id = Math.random())));
  const caneta = async (sel, dx, tipo) => {
    const b = await p.locator(sel).boundingBox();
    await p.evaluate(({ sel, x, y, dx, tipo }) => {
      const d = document.querySelector(sel), ev = (t, cx) => new PointerEvent(t, { bubbles: true, pointerId: 7, pointerType: tipo, button: 0, buttons: 1, clientX: cx, clientY: y, pressure: 0.5 });
      d.dispatchEvent(ev("pointerdown", x)); for (let i = 1; i <= 5; i++) d.dispatchEvent(ev("pointermove", x + (dx * i) / 5)); d.dispatchEvent(ev("pointerup", x + dx));
    }, { sel, x: b.x + b.width / 2, y: b.y + 200, dx, tipo });
    await p.waitForTimeout(100);
  };
  const antes = await p.evaluate(() => Math.round(document.getElementById("devp").getBoundingClientRect().width));
  await caneta('[data-div="dev"]', -120, "pen"); await caneta('[data-div="lado"]', 60, "touch");
  const depois = await p.evaluate(() => Math.round(document.getElementById("devp").getBoundingClientRect().width));
  assert.ok(depois > antes + 40, `caneta moveu a divisória da prévia (${antes} → ${depois})`);
  await p.evaluate(() => { EstudioPaineis.maximizar("dev"); }); await p.waitForTimeout(150);
  await p.evaluate(() => { EstudioPaineis.maximizar(null); EstudioPaineis.ocultar("conv"); }); await p.waitForTimeout(150);
  await p.evaluate(() => { EstudioPaineis.reabrir("conv"); EstudioPaineis.ocultar("lado"); EstudioPaineis.reabrir("lado"); }); await p.waitForTimeout(150);
  assert.equal(await f.evaluate(() => window.__marca), 42, "marcação não recarregou");
  assert.equal(await k.evaluate(() => window.__marca), 43, "captura não recarregou");
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll("iframe")].map((x) => x.__id)), nos, "mesmos nós");
  assert.deepEqual(erros, []); await c.close();
});

test("I-06 Compartilhar do Android: o service worker recebe o print e a captura abre com ele depois do login", async () => {
  const c = await contexto({ login: true }); const p = await c.newPage(), erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(base + "/index.html");
  await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {});
  await p.evaluate(() => navigator.serviceWorker.ready); if (!(await p.evaluate(() => !!navigator.serviceWorker.controller))) { await p.reload(); await p.waitForFunction(() => !!navigator.serviceWorker.controller); }
  // o que o Android faz: POST multipart para ./compartilhar (share_target do manifest)
  const res = await p.evaluate(async (png) => {
    const bin = Uint8Array.from(atob(png), (ch) => ch.charCodeAt(0)), fd = new FormData();
    fd.append("prints", new File([bin], "print.png", { type: "image/png" })); fd.append("texto", "tela do pedido");
    const r = await fetch("compartilhar", { method: "POST", body: fd, redirect: "manual" });
    const ch = await caches.open("sol-compartilhado-v1"), ks = await ch.keys();
    return { tipo: r.type, chaves: ks.map((k) => new URL(k.url).pathname) };
  }, PNG);
  assert.equal(res.tipo, "opaqueredirect", "o SW respondeu com redirecionamento");
  assert.equal(res.chaves.length, 1); assert.match(res.chaves[0], /^\/aprovacao-visual\/captura\/compartilhado\/[a-z0-9]+$/i);
  const id = res.chaves[0].split("/").pop();
  // o redirecionamento leva ao Estúdio com ?compartilhado=<id>
  await p.goto(base + "/index.html?compartilhado=" + id + "&texto=tela%20do%20pedido");
  assert.doesNotMatch(await p.evaluate(() => location.search), /compartilhado/, "o parâmetro sai do endereço");
  await p.waitForFunction(() => CapturaNoEstudio.quadro && /compartilhado=/.test(CapturaNoEstudio.quadro.src), null, { timeout: 15000 });
  await p.waitForTimeout(1500);
  const k = quadro(p, "captura/index.html");
  const cap = await k.evaluate(() => ({ met: SolCaptura.T.captura && SolCaptura.T.captura.metodo, txtArea: document.getElementById("txt").value, txt: document.body.innerText }));
  assert.equal(cap.met, "compartilhado", "o print chegou à captura: " + cap.txt.slice(0, 200));
  assert.match(cap.txtArea, /tela do pedido/, "o texto compartilhado acompanha o print");
  assert.deepEqual(erros, []); await c.close();
});

test("I-07 login, senha e conta preservados: a tela de entrada aparece sem sessão e nada do D6 abre antes", async () => {
  const c = await contexto(); const p = await c.newPage(), erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(base + "/index.html?compartilhado=abc123");
  await p.waitForSelector("#login", { state: "visible" });
  const r = await p.evaluate(() => ({ senha: !!document.querySelector('#login input[type="password"]'), cap: !!(window.CapturaNoEstudio && CapturaNoEstudio.quadro), pend: EstudioCompartilhar.pendente(), modo: SOL_VISUAL.modo }));
  assert.ok(r.senha); assert.equal(r.cap, false, "captura não abre antes do login"); assert.equal(r.pend, null, "SOL v14 D-2: sem ninguém conectado o print é descartado na hora");
  assert.equal(r.modo, "fora"); assert.deepEqual(erros, []); await c.close();
});

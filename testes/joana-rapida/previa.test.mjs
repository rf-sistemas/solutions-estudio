// D7 · prévia da Joana rápida (simulação marcada): o código do ramo mostra a resposta progressiva e mede o tempo real na tela.
// Uso: node testes/joana-rapida/gerar-previa.mjs /tmp/prev-jr && PREVIA=/tmp/prev-jr node --test testes/joana-rapida/previa.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http"; import { readFile } from "node:fs/promises"; import { join, extname } from "node:path";
const PREVIA = process.env.PREVIA; if (!PREVIA) throw new Error("defina PREVIA=<saída de gerar-previa.mjs>");
const { chromium } = await import((process.env.PLAYWRIGHT || "/opt/node-tools/node_modules/playwright") + "/index.mjs");
const T = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };
let srv, nav, url;
before(async () => {
  srv = http.createServer(async (q, r) => { const c0 = decodeURIComponent(q.url.split("?")[0]), c = c0 === "/" ? "/index.html" : c0;
    try { const b = await readFile(join(PREVIA, c)); r.writeHead(200, { "content-type": T[extname(c)] || "application/octet-stream" }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0, "127.0.0.1");
  await new Promise((ok) => srv.on("listening", ok)); url = `http://127.0.0.1:${srv.address().port}/`;
  nav = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
});
after(async () => { await nav?.close(); srv?.close(); });
async function pagina(cen, antes) {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true }); const p = await ctx.newPage(), erros = [];
  p.on("pageerror", (e) => erros.push(String(e))); await p.route(/cdn\.jsdelivr|supabase\.co|googleapis|gstatic/, (r) => r.abort());
  await p.goto(url + "?historico=0"); await p.waitForFunction(() => window.D7Previa && D7Previa.pronto, null, { timeout: 15000 });
  await p.evaluate((c) => D7Previa.cenario(c), cen); if (antes) await p.evaluate(antes);
  await p.fill("#txt", "Pergunta simples para a Joana."); await p.tap("#btEnv");
  return { p, ctx, erros, estado: () => p.evaluate(() => ([...document.querySelectorAll(".ec-cartao .ec-rot")].pop() || {}).dataset?.estado || null) };
}
test("P-01 etiqueta de SIMULAÇÃO sempre visível; com login a marca da prévia não vale (só em modo demonstração)", async () => {
  const { p, ctx } = await pagina("rapida");
  assert.match(await p.textContent("#d7Etiqueta"), /SIMULAÇÃO.*nada é enviado/);
  const src = await (await fetch(url + "paineis/estudio-joana-rapida.js")).text();
  assert.match(src, /demo === true && window\.SOL_PREVIA_JOANA_RAPIDA === true/);
  await ctx.close();
});
test("P-02 cenário ≈0,9 s: analisando → trechos → concluída; a medição mede até a resposta INTEIRA visível e vem pelo Realtime", async () => {
  const { p, ctx, erros, estado } = await pagina("rapida");
  const vistos = new Set();
  for (let i = 0; i < 60 && (await estado()) !== "concluida"; i++) { vistos.add(await estado()); await p.waitForTimeout(50); }
  await p.waitForSelector(".ejr-medida", { state: "attached", timeout: 5000 });
  const m = (await p.evaluate(() => EstudioJoanaRapida.medidas())).pop();
  assert.ok(vistos.has("escrevendo"), "não mostrou a resposta em andamento: " + [...vistos]);
  assert.equal(m.via, "realtime");
  assert.ok(m.primeiro_trecho_ms > 300 && m.primeiro_trecho_ms < m.resposta_visivel_ms, JSON.stringify(m));
  assert.ok(m.resposta_visivel_ms >= 850, "mediu antes de a resposta definitiva existir: " + m.resposta_visivel_ms);
  const b = await p.evaluate(() => { const x = [...document.querySelectorAll(".ec-bolha")].pop(); return { esc: x.classList.contains("ec-escrevendo"), t: x.querySelector(".corpo").textContent, alvo: x.querySelector(".corpo").dataset.alvo }; });
  assert.equal(b.esc, false); assert.equal(b.t, b.alvo);
  assert.deepEqual(erros, []); await ctx.close();
});
test("P-03 Joana integral desligada (nenhuma linha): o cartão fica em 'Mensagem enviada'; nenhuma bolha, nenhuma medida", async () => {
  const { p, ctx, erros, estado } = await pagina("desligada");
  await p.waitForTimeout(2500);
  assert.equal(await estado(), "enviada"); assert.equal(await p.locator(".ec-bolha").count(), 0);
  assert.deepEqual(await p.evaluate(() => EstudioJoanaRapida.medidas()), []);
  assert.deepEqual(erros, []); await ctx.close();
});
test("P-04 erro gravado pela função vira 'Falha' com o texto do erro; nenhuma medida de resposta", async () => {
  const { p, ctx, erros } = await pagina("erro");
  await p.waitForSelector('.ec-rot[data-estado="falha"]', { state: "attached", timeout: 5000 });
  assert.match(await p.textContent(".ec-cartao .ec-falha"), /limite diário atingido/);
  assert.deepEqual(await p.evaluate(() => EstudioJoanaRapida.medidas()), []);
  assert.deepEqual(erros, []); await ctx.close();
});
test("P-05 sem a marca da prévia o modo demonstração NÃO assina o Realtime (nenhum canal aberto); a resposta chega pela leitura rápida da rota", async () => {
  const { p, ctx, erros } = await pagina("semrt", () => { window.SOL_PREVIA_JOANA_RAPIDA = false; });
  await p.waitForTimeout(1000);
  // 1.1.0: o protocolo fica "aguardando" (tenta de novo se o login/canal ainda carregam), mas nenhum canal do Realtime é aberto
  assert.ok((await p.evaluate(() => EstudioJoanaRapida.canais())).every((c) => c.estado === "aguardando"));
  await p.waitForSelector(".ejr-medida", { state: "attached", timeout: 20000 });
  const m = (await p.evaluate(() => EstudioJoanaRapida.medidas())).pop();
  assert.equal(m.via, "leitura da rota"); assert.equal(m.primeiro_trecho_ms, null); assert.ok(m.resposta_visivel_ms >= 8000 && m.resposta_visivel_ms < 11000, JSON.stringify(m));
  assert.deepEqual(erros, []); await ctx.close();
});

// ajuste visual (Joana/Renato, 21/12 20:59Z)
test("V-01 registro automático oculto (continua no fio); cabeçalho sem protocolo (guardado na bolha); Joana em azul-claro; Renato em azul-escuro; medição guardada (desde 22:08Z oculta na conversa, ver conversa-limpa.test)", async () => {
  const { p, ctx, erros } = await pagina("rapida");
  await p.waitForSelector(".ejr-medida", { state: "attached", timeout: 8000 });
  const r = await p.evaluate(() => {
    const reg = [...document.querySelectorAll("#fio .m")].find((m) => /Registrado para a Joana com o protocolo DEM-/.test(m.textContent));
    const j = [...document.querySelectorAll("#fio .m.joana")].pop(), c = [...document.querySelectorAll("#fio .m.c")].pop();
    return { regExiste: !!reg, regVisivel: !!reg && reg.getBoundingClientRect().height > 0, q: j.querySelector(".q").innerText.trim(), prot: j.dataset.protocolo, id: j.dataset.joanaId,
      fundoJoana: getComputedStyle(j).backgroundColor, fundoRenato: getComputedStyle(c).backgroundColor, medida: !!j.querySelector(".ejr-medida"),
      cartao: (document.querySelector(".ec-cartao .ec-rot") || {}).dataset?.estado };
  });
  assert.equal(r.regExiste, true); assert.equal(r.regVisivel, false);
  assert.ok(/^Joana · Coordenação/.test(r.q) && !/DEM-/.test(r.q), r.q);
  assert.match(r.prot, /^DEM-/); assert.match(r.id, /^DEM-\d{8}-[0-9A-Z]{8}#\d+$/);
  assert.equal(r.fundoJoana, "rgb(234, 243, 255)");
  const [R, G, B] = r.fundoRenato.match(/\d+/g).map(Number); assert.ok(R < 60 && G < 80 && B > 70 && B > R, "Renato deixou de ser azul-escuro: " + r.fundoRenato);
  assert.equal(r.medida, true); assert.equal(r.cartao, "concluida");
  assert.deepEqual(erros, []); await ctx.close();
});

// PR 19 · identificação dos autores (pacote autores.patch da Joana, 21/12 21:40Z)
test("V-02 nome de quem está logado no lugar de PEDIDO (demo = Renato); símbolo do Solutions ao lado do nome do Renato e da Joana; sem a mensagem fictícia do SOLUTIONS", async () => {
  const { p, ctx, erros } = await pagina("rapida");
  await p.waitForSelector(".ejr-medida", { state: "attached", timeout: 8000 });
  const r = await p.evaluate(() => ({
    clientes: [...document.querySelectorAll("#fio .m.c .q")].map((q) => q.innerText.trim()),
    marcas: [...document.querySelectorAll("#fio .m.c .q .marca-autor, #fio .m.joana .q .marca-autor")].map((i) => { const b = i.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height), i.complete && i.naturalWidth > 0]; }),
    joanaComMarca: !!document.querySelector("#fio .m.joana .q .marca-autor"),
    ficticia: document.getElementById("fio").textContent.includes("Entendido. O cadastro do profissional"),
    solutionsVisiveis: [...document.querySelectorAll("#fio .m.s:not(.joana)")].filter((m) => !m.hidden && m.getBoundingClientRect().height > 0).length,
    protCartao: (() => { const c = document.querySelector(".ec-cartao[data-protocolo]"); return c && c.dataset.protocolo; })(),
    medida: !!document.querySelector(".ejr-medida") }));
  assert.ok(r.clientes.length >= 2 && r.clientes.every((x) => x === "Renato"), JSON.stringify(r.clientes));
  assert.ok(r.joanaComMarca); assert.ok(r.marcas.length >= 3 && r.marcas.every(([w, h, ok]) => w === 20 && h === 22 && ok), JSON.stringify(r.marcas));
  assert.equal(r.ficticia, false); assert.equal(r.solutionsVisiveis, 0, "sobrou mensagem do SOLUTIONS visível (o registro técnico fica oculto)");
  assert.match(r.protCartao, /^DEM-/); assert.equal(r.medida, true);
  assert.deepEqual(erros, []); await ctx.close();
});

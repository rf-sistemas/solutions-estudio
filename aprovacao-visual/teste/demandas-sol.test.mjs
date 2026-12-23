// D6 · Demanda nº 20, etapa 8 — "Demandas visuais" DENTRO do Estúdio (SOL v14 + integracao/sol-v14-demandas.patch).
// Roda na cópia da SOL com o patch (o ensaio copia este arquivo para lá). Navegador real (Chromium/Playwright), servidor em 127.0.0.1;
// o Supabase é SIMULADO por interceptação, como nos testes do D7; a conexão das demandas é a SIMULADA (C-2, D4, IA, Joana, Maestro).
// Nada sai da máquina, nada é gravado em banco. Uso (na raiz da cópia): node --test --test-concurrency=1 aprovacao-visual/teste/demandas-sol.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { createHash } from "node:crypto";

const RAIZ = new URL("../../", import.meta.url).pathname;
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync) || "playwright";
const { chromium } = await import(PW);
const CHROME = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".png": "image/png", ".css": "text/css", ".webmanifest": "application/manifest+json", ".json": "application/json", ".webm": "audio/webm" };
const PESSOAS_FICTICIAS = /Ana Lima|Bruno|Carla|Clínica Horizonte|Sistema Exemplo/;
const WEBM = readFileSync(new URL("amostras/chrome-mediarecorder.webm", import.meta.url));
const AUDIO = { dados: "data:audio/webm;base64," + WEBM.toString("base64"), hash: "sha256:" + createHash("sha256").update(WEBM).digest("hex"), duracao: 2 };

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

async function abrir({ largura = 1400, altura = 800, toque = false, email = "comercial@rflogistica.com.br" } = {}) {
  const c = await nav.newContext({ viewport: { width: largura, height: altura }, hasTouch: toque });
  await c.route((u) => !u.href.startsWith(base), (r) => {
    const u = r.request().url();
    if (!/supabase\.co/.test(u)) return r.abort();
    if (u.includes("/rest/v1/projetos")) return r.fulfill({ json: [{ id: "tst", sigla: "TS", nome: "Projeto de teste", codigo: "TST", versao: 3, cor: "#2f6bff", repo: "x/y", arquivo: "index.html", site: base + "/paineis/LEIA-ME.md", ordem: 1 }] });
    if (u.includes("/functions/v1/estudio-motor")) return r.fulfill({ json: { pedido: null, mensagens: [], versoes: [] } });
    if (u.includes("/rest/v1/")) return r.fulfill({ json: [] });
    return r.fulfill({ json: {} });
  });
  await c.addInitScript((em) => { if (window.top === window) sessionStorage.setItem("sol_sessao", JSON.stringify({ access_token: "teste", user: { email: em, user_metadata: {} } })); }, email);
  const p = await c.newPage(), erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  p.on("console", (m) => m.type() === "error" && !/net::ERR_FAILED|ERR_BLOCKED/.test(m.text()) && erros.push(m.text()));
  await p.goto(base + "/index.html");
  await p.waitForFunction(() => window.EstudioPaineis && window.SOL_VISUAL && window.D6NoEstudio && window.DemandasNoEstudio);
  await p.waitForSelector("#devp", { state: "attached" });
  await p.evaluate(() => { if (document.body.classList.contains("semdev")) EstudioPaineis.reabrir("dev"); });
  await p.waitForSelector('#abas [data-a="d6"]'); await p.waitForTimeout(200);
  return { p, c, erros };
}
// tela real (400×300) pela ponte da captura, 3 marcações e um áudio na conversa da marcação
async function telaMarcada(p) {
  await p.click('#abas [data-a="d6"]');
  await p.waitForFunction(() => { const f = D6NoEstudio.quadro; return f && f.contentWindow && f.contentWindow.SolD6 && f.contentWindow.SolD6.pronto; }, null, { timeout: 15000 });
  const f = p.frames().find((x) => x.url().includes("prototipo/index.html"));
  const png = await f.evaluate(() => { const c = document.createElement("canvas"); c.width = 400; c.height = 300; const g = c.getContext("2d");
    g.fillStyle = "#f4f6fb"; g.fillRect(0, 0, 400, 300); g.fillStyle = "#0a2a6b"; g.fillRect(0, 0, 400, 40); g.fillStyle = "#1e8e3e"; g.fillRect(40, 200, 140, 36);
    g.fillStyle = "#e9ecf3"; g.fillRect(230, 90, 140, 60); return c.toDataURL("image/png"); });
  await p.evaluate((img) => D6NoEstudio.enviar({ tipo: "importar", dados: { imagem: img, projeto: "TST", versao: 3, metodo: "print" } }), png);
  await f.waitForFunction(() => SolD6.T.ativa && /^CAP-/.test(SolD6.T.ativa) && SolD6.r().estado.versoes.length > 0, null, { timeout: 8000 });
  const r = await f.evaluate((a) => { const T = SolD6.T, r = SolD6.r(), vid = r.estado.proposta;
    r.marcar(T.eu, vid, { tipo: "retangulo", cor: "#e53935", espessura: 4, pontos: [[40, 200], [180, 236]] });
    r.marcar(T.eu, vid, { tipo: "retangulo", cor: "#2f6bff", espessura: 4, pontos: [[230, 90], [370, 150]] });
    r.marcar(T.eu, vid, { tipo: "circulo", cor: "#fb8c00", espessura: 4, pontos: [[20, 8], [140, 32]] });
    r.enviarMensagem(T.eu, { texto: "Áudio sobre a tela", audio: a });
    return { rev: T.ativa, vid, versoes: r.estado.versoes.length }; }, AUDIO);
  return { f, ...r };
}
async function demandas(p) {
  await p.click('#abas [data-a="dem"]');
  await p.waitForFunction(() => { const q = DemandasNoEstudio.quadro; return q && q.contentWindow && q.contentWindow.SolDemandas && q.contentWindow.SolDemandas.pronto; }, null, { timeout: 15000 });
  return p.frames().find((x) => x.url().includes("demandas/index.html"));
}

// a demanda só nasce com a leitura das marcações registrada (SOL20-BOTAO-01): lê na própria tela e responde às dúvidas, se houver
const lerMarcas = async (p) => { if (await p.locator("#btLerAqui").count()) { await p.click("#btLerAqui"); await p.waitForTimeout(150); } while (await p.locator("#duvOps [data-op]").count()) { await p.click('#duvOps [data-op="0"]'); await p.waitForTimeout(150); } };
test("S01 a ponte abre “Demandas visuais” com a pessoa logada (revisor por data-revisores), as telas marcadas da aba do D6 e a conexão simulada", async () => {
  const { p, c, erros } = await abrir();
  const { rev } = await telaMarcada(p);
  assert.equal(await p.evaluate(() => document.querySelector('#abas [data-a="dem"]').textContent), "Demandas visuais");
  const q = await demandas(p);
  const d = await q.evaluate(() => { const T = SolDemandas; return { eu: T.eu, papel: T.fluxo.estado.participantes[T.eu], rev: T.rev.estado.id, obs: T.rev.estado.marcacoes[T.versao.id].length,
    cx: T.cx.tipo, selo: document.getElementById("selo").textContent, txt: document.body.innerText, tudo: !document.getElementById("btTudo").hidden, p07: document.getElementById("btP07").hidden }; });
  assert.equal(d.eu, "renato.couto"); assert.equal(d.papel, "revisor"); assert.equal(d.rev, rev); assert.equal(d.obs, 3);
  assert.equal(d.cx, "simulada"); assert.match(d.selo, /Conexão simulada/); assert.equal(d.tudo, true); assert.equal(d.p07, true);
  assert.doesNotMatch(d.txt, PESSOAS_FICTICIAS);
  assert.equal(await p.evaluate(() => document.body.classList.contains("dem-aberto")), true);
  assert.deepEqual(erros, []); await c.close();
});

test("S02 fluxo completo em DUAS rodadas dentro do Estúdio: áudio da conversa, transcrição com consentimento, C-2, Maestro, entrega volta à MESMA revisão do D6, antes×depois, correção, rodada 2 e aceite", async () => {
  const { p, c, erros } = await abrir();
  const { f, rev } = await telaMarcada(p);
  const q = await demandas(p);
  await q.evaluate(() => SolDemandas.tudo());
  const r = await q.evaluate(async () => { const T = SolDemandas, d = T.fluxo.demandas()[0];
    return { estado: d.estado, rodada: d.encaminhamento.rodada, audio: !!d.orientacao.audio, tr: !!d.transcricao, cmp: d.comparacao.por_observacao.map((x) => x.mudou),
      corr: T.fluxo.estado.registro.filter((e) => e.tipo === "pediu_correcao").length, prot: d.protocolo, recibo: (await T.C2.conferirRecibo(d.aprovacao.recibo, T.cx.c2.chavePublica)).ok,
      cadeia: T.fluxo.conferirCadeia().ok, pub: d.aprovacao.publicacao_autorizada }; });
  assert.equal(r.estado, "em_comparacao"); assert.equal(r.rodada, 2); assert.equal(r.corr, 1);
  assert.equal(r.audio, true, "o áudio da conversa da marcação não virou orientação"); assert.equal(r.tr, true);
  assert.deepEqual(r.cmp, [true, true, false], "rodada 2: nº 1 e 2 corrigidas, nº 3 mantida");
  assert.match(r.prot, /^DEM-\d{8}-[A-Z0-9]{8}$/); assert.equal(r.recibo, true); assert.equal(r.cadeia, true); assert.equal(r.pub, false);
  // a correção voltou à marcação original: a mesma revisão do D6 tem a tela original + as 2 entregas, e a proposta é a última
  await f.waitForFunction((id) => SolD6.T.revs[id].estado.versoes.length === 3, rev, { timeout: 8000 });
  const m = await f.evaluate((id) => { const s = SolD6.T.revs[id].estado; return { rot: s.versoes.map((v) => v.rotulo), prop: s.proposta === s.versoes[2].id, ok: SolD6.T.revs[id].conferirCadeia().ok }; }, rev);
  if (process.env.IMAGENS) { await q.press("body", "Escape"); await p.waitForTimeout(400); await p.screenshot({ path: process.env.IMAGENS + "/e8-sol-02-marcacao-com-entregas.png" }); await p.keyboard.press("Alt+J"); await p.waitForTimeout(400); }
  assert.match(m.rot[1], /^Entrega DEM-/); assert.match(m.rot[2], /^Entrega DEM-/); assert.equal(m.prop, true); assert.equal(m.ok, true);
  if (process.env.IMAGENS) { await q.evaluate(() => { SolDemandas.vista = "lado"; }); await q.click('#vista [data-v="lado"]'); await p.waitForTimeout(300); await p.screenshot({ path: process.env.IMAGENS + "/e8-sol-01-rodada2.png" }); }
  // aceitar pelo botão
  await q.click("#btAceitar"); await q.waitForTimeout(300);
  assert.equal(await q.evaluate(() => SolDemandas.fluxo.demandas()[0].estado), "aceita");
  assert.equal(await q.evaluate(() => SolDemandas.c2.total), 3, "C-2: aprovação + pedido de correção + aceite");
  assert.deepEqual(erros, []); await c.close();
});

test("S03 quem não está em data-revisores cria e orienta, mas não aprova (sem botão, 403 no núcleo e no servidor de aprovações)", async () => {
  const { p, c, erros } = await abrir({ email: "dev.teste@exemplo.com" });
  await telaMarcada(p);
  const q = await demandas(p);
  await q.click("#btNova"); await lerMarcas(q); await q.click("#btCriar"); await q.fill("#orTxt", "Ajustar as regiões marcadas ao padrão."); await q.click("#btJoana"); await q.waitForTimeout(400);
  const r = await q.evaluate(async () => { const T = SolDemandas, d = T.fluxo.demandas()[0], h = T.fluxo.hashConteudo(d.id);
    let nucleo; try { T.fluxo.aprovar(T.eu, d.id, { hash_conteudo: h }); nucleo = "aprovou"; } catch (e) { nucleo = e.codigo; }
    const srv = await T.cx.c2.registrar({ idem: T.C2.idemDe(T.eu, "aprovacao", d.id, h), tipo: "aprovacao", projeto: "TST", revisao: d.revisao, demanda: d.id, hash_conteudo: h, versao: { marcada: d.hash_versao } });
    return { eu: T.eu, estado: d.estado, botao: !!document.getElementById("btAprovar"), nucleo, srv: srv.status }; });
  assert.notEqual(r.eu, "renato.couto"); assert.equal(r.estado, "organizada"); assert.equal(r.botao, false); assert.equal(r.nucleo, 403); assert.equal(r.srv, 403);
  assert.deepEqual(erros, []); await c.close();
});

test("S04 entradas: Alt+J abre e fecha, Esc fecha (também com o foco dentro), reabrir mantém as demandas; “Marcar alterações” volta à aba do D6", async () => {
  const { p, c, erros } = await abrir();
  await telaMarcada(p);
  await p.keyboard.press("Alt+J");
  await p.waitForFunction(() => { const q = DemandasNoEstudio.quadro; return DemandasNoEstudio.aberto && q.contentWindow.SolDemandas && q.contentWindow.SolDemandas.pronto; }, null, { timeout: 15000 });
  const q = p.frames().find((x) => x.url().includes("demandas/index.html"));
  await q.click("#btNova"); await lerMarcas(q); await q.click("#btCriar");
  await q.press("body", "Escape"); await p.waitForTimeout(200);
  assert.equal(await p.evaluate(() => DemandasNoEstudio.aberto), false, "Esc dentro não fechou");
  await p.keyboard.press("Alt+J"); await p.waitForTimeout(400);
  assert.equal(await p.evaluate(() => DemandasNoEstudio.aberto), true);
  assert.equal(await q.evaluate(() => SolDemandas.fluxo.demandas().length), 1, "reabrir perdeu a demanda");
  await q.click("#btMarcar"); await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => DemandasNoEstudio.aberto), false);
  assert.equal(await p.evaluate(() => document.body.classList.contains("d6-ativo")), true, "não voltou à marcação");
  assert.deepEqual(erros, []); await c.close();
});

test("S05 Galaxy Tab (1280×800 e em pé 800×1280, toque) e Dell 2 em 1 (1366×768): barra sem corte, painel sem rolagem lateral, alvos ≥ 40 px", async () => {
  for (const [w, h] of [[1280, 800], [800, 1280], [1366, 768]]) {
    const { p, c, erros } = await abrir({ largura: w, altura: h, toque: true });
    await telaMarcada(p); const q = await demandas(p);
    await q.evaluate(() => SolDemandas.tudo());
    const r = await q.evaluate(() => { const top = document.querySelector(".top"), ped = document.getElementById("ped");
      const bts = [...document.querySelectorAll("#ped button, .top button, #lista button")].filter((b) => b.getClientRects().length);
      return { topo: top.scrollWidth - top.clientWidth, lado: ped.scrollWidth - ped.clientWidth, pequenos: bts.filter((b) => b.getBoundingClientRect().height < 40).map((b) => b.innerText) }; });
    assert.ok(r.topo <= 1 && r.lado <= 1, `${w}×${h}: ${JSON.stringify(r)}`); assert.deepEqual(r.pequenos, [], `${w}×${h}`);
    assert.deepEqual(erros, []); await c.close();
  }
});

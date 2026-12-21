// D6 · Demanda nº 20 · ressalvas da etapa 7 (D5 43d4556 / 3619f49): P-04 (prévia sem revalidação do hash após falha de rede)
// e R-01 (reversão para a v14: imagens grandes e sobras locais). Chromium local; Supabase, estudio-painel e Motor SIMULADOS
// (respondidos aqui e contados). Nada sai da máquina; o Motor real nunca é chamado ("aprovar" do Motor = publicar, só contado).
// Harness adaptado das sondas do D5 (solutions-tests, validacao/d5-etapa7-v14-c37355b/etapa7-d5.test.mjs).
// Uso: RAIZ=<SOL v15 + patch> V14R=<v14 revertida COM a compatibilidade> V14=<96ee6e3 pura> node --test --test-concurrency=1 ressalvas-e7.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname, resolve } from "node:path";

const RAIZ_C = resolve(process.env.RAIZ || ".") + "/";
const RAIZ_V14R = process.env.V14R ? resolve(process.env.V14R) + "/" : null;
const RAIZ_V14 = process.env.V14 ? resolve(process.env.V14) + "/" : null;
let RAIZ = RAIZ_C;
let PREVIA = "<!doctype html><html><head><title>prévia</title></head><body><h1>Prévia</h1></body></html>", PREVIA_FALHA = false, PREVIA_ATRASO = 0, PREVIA_LENTA = 0;
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const { chromium } = await import(PW);
const CHROME = process.env.CHROME || "/usr/bin/google-chrome";
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".png": "image/png", ".css": "text/css", ".webmanifest": "application/manifest+json" };
const PROJ = [{ id: "aaa", sigla: "AA", nome: "Projeto A (teste)", codigo: "AAA", versao: 3, cor: "#2f6bff", ordem: 1, ativo: true, site: "" },
  { id: "bbb", sigla: "BB", nome: "Projeto B (teste)", codigo: "BBB", versao: 7, cor: "#e5484d", ordem: 2, ativo: true, site: "" }];
const usu = (n) => ({ access_token: "tok-" + n, user: { email: `usuario.${n}@teste.invalid`, user_metadata: { usuario: "usuario." + n, nome: "Usuário " + n.toUpperCase() } } });

let srv, base, nav;
before(async () => {
  srv = createServer((q, r) => {
    if (q.url.startsWith("/__previa")) {   // conteúdo e falha decididos NA HORA do pedido; a resposta pode atrasar (corrida)
      const corpo = PREVIA, falha = PREVIA_FALHA, atraso = PREVIA_ATRASO || PREVIA_LENTA; PREVIA_ATRASO = 0;   // ATRASO: só o próximo pedido; LENTA: todos
      return setTimeout(() => { if (falha === "rede") return q.socket.destroy(); if (falha) { r.writeHead(503, { "Content-Type": "text/html" }); return r.end("<h1>503</h1>"); }
        r.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); r.end(corpo); }, atraso);
    }
    const f = join(RAIZ, decodeURIComponent(new URL(q.url, "http://x").pathname));
    if (!f.startsWith(RAIZ) || !existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "Content-Type": T[extname(f)] || "application/octet-stream", "Cache-Control": "no-store" }); r.end(readFileSync(f));
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); base = `http://127.0.0.1:${srv.address().port}`;
  nav = await chromium.launch({ executablePath: CHROME });
});
after(async () => { await nav?.close(); srv?.close(); });

async function contexto(quem = "a") {
  const c = await nav.newContext({ viewport: { width: 1440, height: 900 } });
  c.reg = { motor: [], rede: [], dialogos: [] }; c.pedido = null;
  await c.route((u) => !u.href.startsWith(base), (r) => {
    const q = r.request(), u = q.url();
    if (!/supabase\.co/.test(u)) { c.reg.rede.push(u); return r.abort(); }
    if (u.includes("/functions/v1/estudio-motor")) { const b = JSON.parse(q.postData() || "{}"); c.reg.motor.push(b);
      if (b.acao === "aprovar") { c.pedido = c.pedido && { ...c.pedido, etapa: 5 }; return r.fulfill({ json: { pedido: c.pedido, mensagens: ["publicado (SIMULADO)"], versoes: [] } }); }
      return r.fulfill({ json: { pedido: c.pedido, mensagens: [], versoes: [] } }); }
    if (u.includes("/rest/v1/projetos")) return r.fulfill({ json: PROJ });
    if (u.includes("/rest/v1/")) return r.fulfill({ json: [] });
    return r.fulfill({ json: {} });
  });
  if (quem) await c.addInitScript((s) => { if (window.top === window && !localStorage.getItem("d5_sem_auto") && !sessionStorage.getItem("sol_sessao")) sessionStorage.setItem("sol_sessao", JSON.stringify(s)); }, usu(quem));
  return c;
}
async function pagina(c) {
  const p = await c.newPage(); p.erros = []; p.on("pageerror", (e) => p.erros.push(e.message)); p.on("dialog", (d) => { c.reg.dialogos.push(d.message()); d.accept(); });
  p.avisos = []; p.on("console", (m) => { if (/reversão v14/.test(m.text())) p.avisos.push(m.text()); });
  await p.goto(base + "/index.html"); await p.waitForSelector("#devp", { state: "attached", timeout: 15000 }); await p.waitForTimeout(900);
  return p;
}
async function trocarRaiz(p, raiz) { RAIZ = raiz; await p.reload(); await p.waitForSelector("#devp", { state: "attached" }); await p.waitForTimeout(1200); }
async function abaD6(p) {
  await p.evaluate(() => { if (document.body.classList.contains("semdev")) EstudioPaineis.reabrir("dev"); });
  await p.evaluate(() => document.querySelector('#abas [data-a="d6"]').click());
  await p.waitForFunction(() => [...document.querySelectorAll("iframe")].some((f) => f.src.includes("prototipo/index.html") && f.contentDocument && f.contentDocument.readyState === "complete"));
  await p.waitForTimeout(700); return p.frames().find((f) => f.url().includes("prototipo/index.html"));
}
async function sairEEntrar(p, quem) {
  await p.evaluate(() => localStorage.setItem("d5_sem_auto", "1"));
  const recarga = p.waitForEvent("load", { timeout: 15000 }).catch(() => null);
  await p.evaluate(() => { sair(); sair(); });
  await recarga; await p.waitForSelector("#login", { state: "visible", timeout: 15000 }); await p.waitForTimeout(800);
  if (quem) { await p.evaluate((s) => { sessao = s; sessionStorage.setItem("sol_sessao", JSON.stringify(s)); document.getElementById("login").style.display = "none"; return iniciar(); }, usu(quem)); await p.waitForTimeout(1500); }
}
const pedidoP = (versao = 4) => ({ id: 41, titulo: "Trocar o botão Salvar (teste)", etapa: 4, status: "previa", versao, previa_url: base + "/__previa" });
const publicacoes = (c) => c.reg.motor.filter((m) => m.acao === "aprovar").length;
const estadoPrevia = (p) => p.evaluate(() => ({ estado: (document.getElementById("apEstado") || {}).innerText || "", bloqueado: (document.getElementById("btAp") || {}).dataset?.bloqueado,
  aviso: (document.getElementById("aviso") || {}).innerText || "", area: (document.getElementById("pvArea") || {}).innerText || "", sha: E.previaSha || null }));
async function abrirPrevia(p, espera = 900) {
  await p.evaluate(() => { if (document.body.classList.contains("semdev")) EstudioPaineis.reabrir("dev"); });
  await p.evaluate(() => abrirProjeto()); await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('#abas [data-a="previa"]').click());
  await p.waitForSelector("#btAp", { state: "attached" }); await p.waitForTimeout(espera);
  return estadoPrevia(p);
}
const redesenhar = (p) => p.evaluate(() => document.querySelector('#abas [data-a="previa"]').click());
const clicar = async (p, id) => { await p.evaluate((id) => document.getElementById(id).click(), id); await p.waitForTimeout(700); return estadoPrevia(p); };
const html = (t) => `<!doctype html><html><head></head><body><h1>${t}</h1></body></html>`;

// ---------- P-04 ----------
for (const [nome, falha] of [["queda de rede", "rede"], ["servidor 503", true]]) {
  test(`P-04 ${nome} ao recarregar a prévia depois de aprovar: o SHA-256 antigo não vale e Publicar NÃO chama o Motor`, async () => {
    PREVIA = html("Prévia — vista e aprovada"); PREVIA_FALHA = false;
    const c = await contexto(); c.pedido = pedidoP(4); const p = await pagina(c);
    const e0 = await abrirPrevia(p); const e1 = await clicar(p, "btAprovar");
    PREVIA = html("Prévia — NUNCA vista"); PREVIA_FALHA = falha;
    const e2 = await abrirPrevia(p); const e3 = await clicar(p, "btAp");
    const r = { e0: e0.sha && "sha", aprovada: e1.bloqueado, depois: { bloqueado: e2.bloqueado, sha: e2.sha, area: e2.area.slice(0, 40), estado: e2.estado.slice(0, 80) }, aviso: e3.aviso.slice(0, 90), publicou: publicacoes(c), erros: p.erros };
    console.log("P-04", nome, JSON.stringify(r)); await c.close(); PREVIA_FALHA = false;
    assert.equal(e1.bloqueado, "0", "aprovada antes da falha");
    assert.equal(e2.sha, null, "sem prévia conferida, sem SHA-256"); assert.equal(e2.bloqueado, "1");
    assert.match(e2.area, /Não consegui abrir a prévia/); assert.doesNotMatch(e2.area, /503/, "a página de erro não vira prévia");
    assert.match(e2.estado, /não foi conferida de novo/); assert.match(e3.aviso, /Publicar só depois de aprovar/);
    assert.equal(r.publicou, 0, "Publicar não chama o Motor"); assert.deepEqual(p.erros, []);
  });
}
test("P-04 sem regressão: recarga normal com o MESMO conteúdo mantém a aprovação; Publicar chama o Motor 1 vez", async () => {
  PREVIA = html("Prévia — igual"); PREVIA_FALHA = false;
  const c = await contexto(); c.pedido = pedidoP(4); const p = await pagina(c);
  await abrirPrevia(p); await clicar(p, "btAprovar"); const e2 = await abrirPrevia(p); await clicar(p, "btAp");
  console.log("P-04 igual", JSON.stringify({ bloqueado: e2.bloqueado, publicou: publicacoes(c), dialogos: c.reg.dialogos.length })); await c.close();
  assert.equal(e2.bloqueado, "0"); assert.equal(publicacoes(c), 1);
});
test("P-04 corrida: resposta ANTIGA (aprovada) chegando depois da nova (diferente) não revalida a aprovação", async () => {
  PREVIA = html("Prévia A — aprovada"); PREVIA_FALHA = false;
  const c = await contexto(); c.pedido = pedidoP(4); const p = await pagina(c);
  await abrirPrevia(p); await clicar(p, "btAprovar");
  PREVIA_ATRASO = 2000; await redesenhar(p); await p.waitForTimeout(300);   // 1º pedido: devolve A, devagar
  PREVIA = html("Prévia B — nova"); await redesenhar(p); await p.waitForTimeout(800);   // 2º pedido: devolve B, rápido
  const meio = await estadoPrevia(p); await p.waitForTimeout(2200);   // agora chega a resposta antiga (A)
  const fim = await estadoPrevia(p); await clicar(p, "btAp");
  const r = { meio: meio.bloqueado, fim: fim.bloqueado, area: fim.area.slice(0, 30), publicou: publicacoes(c) };
  console.log("P-04 corrida", JSON.stringify(r)); await c.close();
  assert.equal(meio.bloqueado, "1"); assert.equal(fim.bloqueado, "1", "a resposta antiga não volta a liberar Publicar"); assert.equal(r.publicou, 0);
});
test("P-04 Aprovar enquanto a prévia carrega continua recusado (sem SHA-256 não aprova)", async () => {
  PREVIA = html("Prévia lenta"); PREVIA_FALHA = false;
  const c = await contexto(); c.pedido = pedidoP(4); const p = await pagina(c);
  PREVIA_LENTA = 3000; const e = await abrirPrevia(p, 300); const e1 = await clicar(p, "btAprovar"); PREVIA_LENTA = 0;
  console.log("P-04 carregando", JSON.stringify({ sha: e.sha, aviso: e1.aviso.slice(0, 60) })); await p.waitForTimeout(3500); await c.close();
  assert.equal(e.sha, null); assert.match(e1.aviso, /ainda está carregando/); assert.equal(publicacoes(c), 0);
});

// ---------- R-01 ----------
const ruidoPng = (p) => p.evaluate(() => { const c = document.createElement("canvas"); c.width = 220; c.height = 220; const g = c.getContext("2d"), d = g.createImageData(220, 220);
  let s = 7; for (let i = 0; i < d.data.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d.data[i] = i % 4 === 3 ? 255 : s & 255; } g.putImageData(d, 0, 0); return c.toDataURL("image/png"); });
function wav(segundos) {   // WAV PCM 8 kHz mono 16 bits, inteiro (como nas sondas do D5): 4 s ≈ 64 KB → vai para o IndexedDB na v15
  const n = 8000 * segundos, b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVE", 8); b.write("fmt ", 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(8000 * Math.sin(2 * Math.PI * 440 * i / 8000)), 44 + i * 2);
  return `data:audio/wav;base64,${b.toString("base64")}`;
}
const AUDIO = wav(4);
const idb = (alvo) => alvo.evaluate(() => new Promise(async (ok) => { const ex = indexedDB.databases ? (await indexedDB.databases()).some((d) => d.name === "sol-d6-armazem") : null;
  if (ex === false) return ok({ existe: false, registros: [] });
  const r = indexedDB.open("sol-d6-armazem"); r.onerror = () => ok({ erro: true }); r.onupgradeneeded = () => {};
  r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains("blobs")) { d.close(); return ok({ existe: true, registros: [] }); }
    const q = d.transaction("blobs").objectStore("blobs").getAll(); q.onsuccess = () => { d.close(); ok({ existe: true, registros: q.result.map((x) => ({ dono: x.dono, tam: x.dados.length })) }); }; }; }));
async function dadosEtapa7(p) {   // na v15 corrigida: tela grande (vai para o IndexedDB), marcação com áudio e aprovação da prévia
  PREVIA = html("Prévia — reversão"); PREVIA_FALHA = false;
  await abrirPrevia(p); await clicar(p, "btAprovar");
  const f = await abaD6(p); const img = await ruidoPng(p);
  await f.waitForFunction(() => window.SolD6 && SolD6.pronto, null, { timeout: 10000 });
  await p.evaluate((img) => D6NoEstudio.quadro.contentWindow.postMessage({ destino: "sol-d6", tipo: "importar", dados: { imagem: img, projeto: "AAA", versao: "3" } }, location.origin), img);
  await f.waitForFunction(() => !!SolD6.visores()[0]?.vid, null, { timeout: 8000 }); await p.waitForTimeout(400);
  const ok = await f.evaluate(async (audio) => { const T = SolD6.T, r = SolD6.r(), vid = SolD6.visores()[0].vid;
    const m = r.marcar(T.eu, vid, { tipo: "retangulo", cor: "#e53935", espessura: 4, pontos: [[10, 10], [60, 40]] });
    r.anotarMarcacao(T.eu, vid, m.id, { texto: "marcação de A antes da reversão", audio: { dados: audio, hash: await IntegridadeAnexosD6.hashD6(audio), duracao: 2 } });
    await SolD6.depois(); if (SolD6.armazem) await SolD6.armazem.esperar(); return "ok"; }, AUDIO);
  return { img, ok, idb: (await idb(p)).registros.length };
}
// o que está de fato no localStorage, lido pela janela do Estúdio (no quadro, o getItem passa pela compatibilidade)
const cru = (p) => p.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("sol-d6-estudio-v1:")), t = localStorage.getItem(k) || ""; return { cru: t.length, refs: (t.match(/"idb:/g) || []).length }; });
const naV14 = (f) => f.evaluate(() => { const r = SolD6.r(), vid = SolD6.visores()[0] && SolD6.visores()[0].vid, v = vid && r.versao(vid);
  const anot = JSON.stringify(r.estado).match(/"dados":"(data:audio|idb:)/); const k = Object.keys(localStorage).find((x) => x.startsWith("sol-d6-estudio-v1:"));
  return { revs: Object.keys(SolD6.T.revs).length, imagem: v ? (String(v.imagem).startsWith("idb:") ? "idb:" : String(v.imagem).slice(0, 15)) : null, ajustado: !!(SolD6.visores()[0] && SolD6.visores()[0].ajustado),
    audio: anot ? anot[1] : null, guardado: k ? (localStorage.getItem.call(localStorage, k) || "").length : 0 }; });

test("R-01 v15 corrigida → v14 revertida COM a compatibilidade: imagem grande e áudio voltam; o localStorage continua leve; sem erro", { skip: !RAIZ_V14R && "defina V14R" }, async () => {
  const c = await contexto(); c.pedido = pedidoP(4); const p = await pagina(c);
  try {
    const antes = await dadosEtapa7(p);
    await trocarRaiz(p, RAIZ_V14R);
    const rel = await p.evaluate(() => window.SolReversaoV14 && SolReversaoV14.pronto);
    const f = await abaD6(p); await f.waitForFunction(() => window.SolD6 && SolD6.pronto, null, { timeout: 10000 }); await p.waitForTimeout(900);
    const v14 = await naV14(f);
    // a v14 guarda de novo (mesmo caminho do salvar dela): o que veio do banco volta a ser "idb:<id>"
    await f.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("sol-d6-estudio-v1:")); localStorage.setItem(k, localStorage.getItem(k)); });
    const regravado = await cru(p);
    const r = { antes: { ok: antes.ok, idb: antes.idb }, rel, v14, regravado, aprov: await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("sol_aprovacao_v1:"))), erros: p.erros, avisos: p.avisos };
    console.log("R-01 compat", JSON.stringify(r));
    assert.equal(antes.ok, "ok"); assert.ok(antes.idb >= 2, "a v15 guardou imagem e áudio no IndexedDB");
    assert.equal(v14.imagem, "data:image/png;"); assert.ok(v14.ajustado, "a imagem carregou no visor"); assert.equal(v14.audio, "data:audio");
    assert.ok(regravado.refs >= 2 && regravado.cru < 20000, "o localStorage fica com as referências, não com os conteúdos");
    assert.deepEqual(r.aprov, [], "aprovações da etapa 7 saem na v14"); assert.deepEqual(p.erros, []);
  } finally { RAIZ = RAIZ_C; await c.close(); }
});
test("R-01 Sair na v14 revertida: A sai, B entra — nada de A fica no IndexedDB nem em sol_aprovacao_v1", { skip: !RAIZ_V14R && "defina V14R" }, async () => {
  const c = await contexto(); c.pedido = pedidoP(4); const p = await pagina(c);
  try {
    await dadosEtapa7(p); await trocarRaiz(p, RAIZ_V14R);
    await sairEEntrar(p, "b"); await p.evaluate(() => window.SolReversaoV14 && SolReversaoV14.pronto);
    const sobra = { idb: await idb(p), ls: await p.evaluate(() => Object.keys(localStorage).filter((k) => /usuario\.a/.test(k) || k.startsWith("sol_aprovacao_v1:"))) };
    console.log("R-01 sair", JSON.stringify(sobra));
    assert.deepEqual(sobra.idb.registros, []); assert.equal(sobra.idb.existe, false, "o banco sai inteiro"); assert.deepEqual(sobra.ls.filter((k) => !k.startsWith("sol-d6-estudio-atalhos-v1:")), []);
    assert.deepEqual(p.erros, []);
  } finally { RAIZ = RAIZ_C; await c.close(); }
});
test("R-01 quadro aberto ANTES da recuperação terminar: a v14 não regrava o estado e o quadro recarrega uma vez, já com a imagem", { skip: !RAIZ_V14R && "defina V14R" }, async () => {
  const c = await contexto(); c.pedido = pedidoP(4); const p = await pagina(c);
  try {
    await dadosEtapa7(p); await trocarRaiz(p, RAIZ_V14R);
    await p.evaluate(() => { const t = SolReversaoV14, guarda = new Map(t.textos); t.textos.clear(); t.pronto = new Promise((ok) => setTimeout(() => { guarda.forEach((v, k) => t.textos.set(k, v)); ok(t.relatorio); }, 2500)); });
    const crua = await p.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("sol-d6-estudio-v1:")); return localStorage.getItem(k); });
    let f = await abaD6(p);
    await f.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("sol-d6-estudio-v1:")); localStorage.setItem(k, "{}"); });
    const durante = (await cru(p)).cru;
    await p.waitForTimeout(3500); f = p.frames().find((x) => x.url().includes("prototipo/index.html"));
    await f.waitForFunction(() => window.SolD6 && SolD6.pronto, null, { timeout: 10000 }); await p.waitForTimeout(900);
    const v14 = await naV14(f), recarregou = await p.evaluate(() => SolReversaoV14.recarregou);
    console.log("R-01 corrida", JSON.stringify({ durante, crua: crua.length, recarregou, v14 }));
    assert.equal(durante, crua.length, "durante a espera, nada sobrescreve o estado guardado"); assert.equal(recarregou, true);
    assert.equal(v14.imagem, "data:image/png;"); assert.deepEqual(p.erros, []);
  } finally { RAIZ = RAIZ_C; await c.close(); }
});
test("R-01 volta para a v15 corrigida depois da v14 revertida: a marcação abre com a imagem e o áudio (nada perdido)", { skip: !RAIZ_V14R && "defina V14R" }, async () => {
  const c = await contexto(); c.pedido = pedidoP(4); const p = await pagina(c);
  try {
    await dadosEtapa7(p); await trocarRaiz(p, RAIZ_V14R);
    let f = await abaD6(p); await f.waitForFunction(() => window.SolD6 && SolD6.pronto, null, { timeout: 10000 }); await p.waitForTimeout(600);
    await f.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("sol-d6-estudio-v1:")); localStorage.setItem(k, localStorage.getItem(k)); });
    await trocarRaiz(p, RAIZ_C);
    f = await abaD6(p); await f.waitForFunction(() => window.SolD6 && SolD6.pronto, null, { timeout: 10000 }); await p.waitForTimeout(900);
    const v15 = await naV14(f), aviso = await f.evaluate(() => (document.getElementById("aviso") || {}).innerText || "");
    console.log("R-01 volta", JSON.stringify({ v15, aviso: aviso.slice(0, 80) }));
    assert.equal(v15.imagem, "data:image/png;"); assert.equal(v15.audio, "data:audio"); assert.doesNotMatch(aviso, /não foram encontrados/); assert.deepEqual(p.erros, []);
  } finally { RAIZ = RAIZ_C; await c.close(); }
});
test("R-01 contraprova: v14 PURA (sem a compatibilidade) mostra o defeito do D5 — imagem como \"idb:\" e sobras depois do Sair", { skip: !RAIZ_V14 && "defina V14" }, async () => {
  const c = await contexto(); c.pedido = pedidoP(4); const p = await pagina(c);
  try {
    await dadosEtapa7(p); await trocarRaiz(p, RAIZ_V14);
    const f = await abaD6(p); await f.waitForFunction(() => window.SolD6 && SolD6.pronto, null, { timeout: 10000 }); await p.waitForTimeout(900);
    const v14 = await naV14(f); await sairEEntrar(p, "b");
    const sobra = { idb: (await idb(p)).registros.length, ls: await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("sol_aprovacao_v1:"))) };
    console.log("R-01 contraprova", JSON.stringify({ v14, sobra }));
    assert.equal(v14.imagem, "idb:"); assert.equal(v14.ajustado, false); assert.ok(sobra.idb > 0); assert.equal(sobra.ls.length, 1);
  } finally { RAIZ = RAIZ_C; await c.close(); }
});

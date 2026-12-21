// Joana ao vivo × componente do D5 (EstudioConversa 1.0.0, solutions-tests 3b51c02, lido por git show — sem copiar nem alterar) no Chrome.
// Servidor local finge a rota do D4 (recusa cursor não inteiro com 422, como a rota real — A-10) e o Realtime (Phoenix 1.0.0).
// Mede do envio até a resposta definitiva NA TELA. Uso: node --test v11/testes/tela.test.mjs
import test from "node:test"; import assert from "node:assert/strict";
import http from "node:http"; import { execFileSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws"; import puppeteer from "puppeteer-core";
const V11 = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const D5 = process.env.D5_REPO || "/home/claude/solutions-tests", C5 = "3b51c02", P5 = "usabilidade/d5-conversa-joana/componente/";
const d5js = execFileSync("git", ["-C", D5, "show", `${C5}:${P5}estudio-conversa.js`]).toString();
const d5css = execFileSync("git", ["-C", D5, "show", `${C5}:${P5}estudio-conversa.css`]).toString();
const aoVivo = fs.readFileSync(path.join(V11, "tela/joana-ao-vivo.js"), "utf8");
const PROT = "DEM-20261221-TSTAAAAA";

let eventos = [], violacoes = [], wsLigado = true, joins = [];
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  const env = (code, body, tipo = "application/json") => { res.writeHead(code, { "content-type": tipo }); res.end(typeof body === "string" ? body : JSON.stringify(body)); };
  if (u.pathname === "/") return env(200, PAGINA(u.searchParams.get("projeto") || "teste", u.searchParams.get("aovivo") !== "0"), "text/html");
  if (u.pathname === "/d5.js") return env(200, d5js, "text/javascript");
  if (u.pathname === "/d5.css") return env(200, d5css, "text/css");
  if (u.pathname === "/aovivo.js") return env(200, aoVivo, "text/javascript");
  const m = u.pathname.match(/^\/functions\/v1\/estudio-joana\/estudio\/v1\/pedidos(?:\/(.+))?$/);
  if (m) {
    if (!m[1]) return env(200, { pedidos: [] });
    const d = u.searchParams.get("desde");
    if (d !== null && d !== "" && !/^[0-9]{1,15}$/.test(d)) { violacoes.push(d); return env(422, { erro: "desde deve ser um número inteiro" }); }
    return env(200, { protocolo: m[1], eventos: eventos.filter((e) => e.seq > Number(d || 0)) });
  }
  env(404, {});
});
const wss = new WebSocketServer({ noServer: true });
srv.on("upgrade", (req, sock, head) => {
  if (!wsLigado || !req.url.startsWith("/realtime/v1/websocket")) return sock.destroy();
  wss.handleUpgrade(req, sock, head, (ws) => {
    ws.topicos = new Map();
    ws.on("message", (b) => { const m = JSON.parse(b); joins.push(m);
      if (m.event === "phx_join") { const f = m.payload.config.postgres_changes[0].filter; ws.topicos.set(f.replace("protocolo=eq.", ""), m.topic);
        ws.send(JSON.stringify({ topic: m.topic, event: "phx_reply", ref: m.ref, payload: { status: "ok", response: { postgres_changes: [{ id: 1, event: "*", schema: "joana_memoria", table: "rascunhos", filter: f }] } } })); }
      else if (m.event === "heartbeat") ws.send(JSON.stringify({ topic: "phoenix", event: "phx_reply", ref: m.ref, payload: { status: "ok", response: {} } })); });
  });
});
const rascunho = (rec) => { for (const ws of wss.clients) { const t = ws.topicos.get(rec.protocolo); if (t) ws.send(JSON.stringify({ topic: t, event: "postgres_changes", ref: null,
  payload: { ids: [1], data: { schema: "joana_memoria", table: "rascunhos", type: "UPDATE", commit_timestamp: new Date().toISOString(), record: rec } } })); } };
await new Promise((r) => srv.listen(0, r)); const BASE = `http://127.0.0.1:${srv.address().port}`;

const PAGINA = (proj, comAoVivo) => `<!doctype html><meta charset=utf-8><link rel=stylesheet href=/d5.css>
<div id=msgs><div id=fio></div></div>
<script>
  const CONFIG = { url: "${BASE}", anon: "anon-teste" }; const FUNC = CONFIG.url + "/functions/v1";
  const sessao = { access_token: "tok-teste", user: { id: "u" } }; const E = { projeto: { id: "${proj}" }, vista: "conversa" }; const demo = false;
  function joanaAqui() { return true; }
  function bolha(tipo, texto, o = {}) { const d = document.createElement("div"); d.className = "m " + (o.cls || tipo); const c = document.createElement("div"); c.className = "corpo"; c.textContent = texto; d.appendChild(c); document.getElementById("fio").appendChild(d); return d; }
</script><script src=/d5.js></script><script src=/aovivo.js></script>
<script>
  EstudioConversa.iniciar(${comAoVivo ? "{ fontes: JoanaAoVivo.fontes() }" : ""});
  window.medir = () => new Promise((ok) => {
    const t0 = performance.now(); let trecho = null;
    bolha("sistema", "Registrado para a Joana com o protocolo ${PROT}");
    const ver = setInterval(() => {
      const b = document.querySelector(".ec-bolha .corpo"), c = document.querySelector('.ec-cartao[data-protocolo="${PROT}"] .ec-rot');
      if (b && b.textContent && trecho === null && c && c.dataset.estado === "escrevendo") trecho = performance.now() - t0;
      if (c && c.dataset.estado === "concluida" && b && b.textContent === document.querySelector(".ec-bolha .corpo").dataset.alvo && b.textContent.endsWith("pronto.")) {
        clearInterval(ver); ok({ trecho, final: performance.now() - t0, bolhas: document.querySelectorAll("#fio .ec-bolha").length, texto: b.textContent });
      }
    }, 10);
  });
</script>`;

// a "Joana integral" simulada: rascunhos crescendo e, no fim, a resposta definitiva na cadeia (antes do rascunho final, como no núcleo)
async function joana({ semRascunho = false, passo = 250 } = {}) {
  const m = { tipo: "mensagem_solicitante", autor: "solicitante", seq: 41, em: new Date().toISOString(), texto: "oi" };
  eventos = [m];
  const passos = ["Oi, Renato.", "Oi, Renato. Recebi sua mensagem", "Oi, Renato. Recebi sua mensagem e está tudo pronto."];
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  return { m, rodar: async () => {
    await espera(500);
    if (!semRascunho) for (const t of passos) { rascunho({ protocolo: PROT, seq_origem: 41, texto: t, final: false, erro: null }); await espera(passo); }
    eventos.push({ tipo: "resposta_joana", autor: "joana", seq: 47, em: new Date().toISOString(), texto: passos.at(-1), dados: {} });
    const fim = Date.now();
    if (!semRascunho) rascunho({ protocolo: PROT, seq_origem: 41, texto: passos.at(-1), final: true, erro: null });
    return fim;
  } };
}
const nav = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--headless=new"] });
const abrir = async (qs = "") => { const p = await nav.newPage(); await p.goto(BASE + "/" + qs); return p; };
const resultados = {};

test("TL-1 com Realtime: texto parcial aparece e a definitiva chega LOGO depois de gravada (sem esperar a leitura de 3 s); cursor sempre inteiro; uma bolha", async () => {
  violacoes = []; joins = [];
  const pag = await abrir(); const j = await joana();
  const [r, fim] = await Promise.all([pag.evaluate(() => window.medir()), (async () => { await new Promise((x) => setTimeout(x, 100)); return j.rodar(); })()]);
  resultados.com_realtime = r;
  assert.ok(r.trecho !== null && r.trecho < r.final, "texto parcial não apareceu antes da definitiva");
  assert.equal(r.bolhas, 1); assert.deepEqual(violacoes, []);
  assert.ok(joins.some((m) => m.event === "phx_join" && m.payload.access_token === "tok-teste" && m.payload.config.postgres_changes[0].filter === "protocolo=eq." + PROT));
  assert.ok(r.final < 2600, `definitiva na tela em ${Math.round(r.final)} ms`);   // 100 + 500 + 3×250 + entrega imediata (+ efeito de digitação do D5)
  await pag.close();
});
test("TL-2 sem Realtime (WebSocket bloqueado): nada quebra; a definitiva chega pela leitura de 3 s do D5", async () => {
  wsLigado = false; violacoes = [];
  const pag = await abrir(); const j = await joana({ semRascunho: true });
  const [r] = await Promise.all([pag.evaluate(() => window.medir()), (async () => { await new Promise((x) => setTimeout(x, 100)); return j.rodar(); })()]);
  resultados.sem_realtime = r;
  assert.equal(r.trecho, null); assert.equal(r.bolhas, 1); assert.deepEqual(violacoes, []);
  assert.ok(r.final < 4800, `definitiva em ${Math.round(r.final)} ms`);   // resposta em 0,6 s + até 3 s da leitura + digitação
  wsLigado = true; await pag.close();
});
test("TL-3 fora do TST: o adaptador não abre Realtime e o componente segue igual ao padrão do D5", async () => {
  joins = [];
  const pag = await abrir("?projeto=mr"); const j = await joana({ semRascunho: true });
  const [r] = await Promise.all([pag.evaluate(() => window.medir()), (async () => { await new Promise((x) => setTimeout(x, 100)); return j.rodar(); })()]);
  assert.equal(joins.length, 0); assert.equal(r.bolhas, 1); assert.equal(r.trecho, null);
  await pag.close();
});
test("TL-4 referência: o componente do D5 SEM o adaptador (como está hoje)", async () => {
  const pag = await abrir("?aovivo=0"); const j = await joana();
  const [r] = await Promise.all([pag.evaluate(() => window.medir()), (async () => { await new Promise((x) => setTimeout(x, 100)); return j.rodar(); })()]);
  resultados.d5_sem_adaptador = r; assert.equal(r.trecho, null);
  console.log("# TELA " + JSON.stringify(Object.fromEntries(Object.entries(resultados).map(([k, v]) => [k, { parcial_ms: v.trecho && Math.round(v.trecho), definitiva_ms: Math.round(v.final) }]))));
  await pag.close();
});
test("TL-5 resposta longa (trechos por mais de 4 s): as leituras de 3 s do D5 acontecem COM o trecho na tela e o cursor continua inteiro", async () => {
  violacoes = [];
  const pag = await abrir(); const j = await joana({ passo: 1600 });
  const [r] = await Promise.all([pag.evaluate(() => window.medir()), (async () => { await new Promise((x) => setTimeout(x, 100)); return j.rodar(); })()]);
  assert.deepEqual(violacoes, []); assert.equal(r.bolhas, 1); assert.ok(r.trecho !== null);
  await pag.close();
});
test.after(async () => { await nav.close(); srv.close(); for (const c of wss.clients) c.terminate(); });

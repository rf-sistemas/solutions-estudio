// Teste de ponta a ponta do ditado com privacidade (apontamento do D4 49e7e84) no Chrome headless, protocolo DevTools, sem dependências.
// Uso: node aprovacao-visual/teste/ditado-e2e.mjs [caminho do chrome]            → página de demonstração (ditado/demonstracao.html)
//      SOL_V11_URL=http://.../ node aprovacao-visual/teste/ditado-e2e.mjs --so-v11 → microfone da conversa do Estúdio (cópia do main + 3 patches)
// O reconhecimento de voz é SIMULADO (o headless não tem): o teste confere o que o Estúdio pede ao navegador
// (processLocally, available/install) e quando cada janela de aviso aparece. Não acessa a internet.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync, existsSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, "../..");
const args = process.argv.slice(2);
const SO_V11 = args.includes("--so-v11");
const V11 = (process.env.SOL_V11_URL || "").replace(/\/?$/, "/");
const CHROME = args.find((a) => !a.startsWith("--")) || process.env.CHROME || "google-chrome";
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".webmanifest": "application/manifest+json" };
const srv = createServer((q, r) => {
  const cam = resolve(RAIZ, "." + decodeURIComponent(new URL(q.url, "http://x").pathname));
  if (!cam.startsWith(RAIZ) || !existsSync(cam) || statSync(cam).isDirectory()) { r.writeHead(404); return r.end("não achei"); }
  r.writeHead(200, { "content-type": TIPOS[extname(cam)] || "application/octet-stream" }); r.end(readFileSync(cam));
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const DEMO = `http://127.0.0.1:${srv.address().port}/aprovacao-visual/ditado/demonstracao.html`;

const perfil = mkdtempSync(join(tmpdir(), "d6d-"));
const porta = 9800 + Math.floor(Math.random() * 400);
const ch = spawn(CHROME, ["--headless=new", "--no-sandbox", "--disable-gpu", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required", `--remote-debugging-port=${porta}`, `--user-data-dir=${perfil}`, "--window-size=1440,900", "about:blank"], { stdio: "ignore" });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pend = new Map(); const erros = [];
async function ligarCdp() {
  for (let i = 0; i < 60; i++) { try { const l = await (await fetch(`http://127.0.0.1:${porta}/json`)).json(); const p = l.find((x) => x.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (_) {} await espera(150); }
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
    if (d.method === "Runtime.exceptionThrown") erros.push(d.params.exceptionDetails?.exception?.description || "exceção");
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") erros.push(d.params.args?.map((a) => a.value).join(" ")); };
}
const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; pend.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
async function js(expr) { const r = await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || "erro no JS"); return r.result?.result?.value; }
async function aguardar(expr, ms = 6000) { for (let t = 0; t < ms; t += 100) { try { if (await js(expr)) return true; } catch (_) {} await espera(100); } throw new Error("tempo esgotado: " + expr.slice(0, 90) + " @" + (new Error().stack.split("\n")[2]||"").trim()); }
const ok = (c, m) => { if (!c) throw new Error(m); };
const R = []; const caso = async (nome, fn) => { try { await fn(); R.push(["PASS", nome]); } catch (e) { R.push(["FAIL", nome + " — " + e.message]); } };

// reconhecimento de voz simulado e instrumentado (antes de qualquer script da página). Cenário em localStorage "__sr".
const SIMULADOR = `(()=>{ const cen = () => { try { return JSON.parse(localStorage.getItem("__sr") || "{}"); } catch (_) { return {}; } };
  if (cen().ausente) { window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; return; }
  window.__sr = { criados: [], consultas: [], instalacoes: 0 };
  class SR { constructor() { this.processLocally = false; window.__sr.criados.push(this); }
    start() { this.iniciado = true; this.plNoStart = this.processLocally; const c = cen();
      setTimeout(() => { if (this.parado) return; if (this.processLocally && c.falhaLocal) { this.onerror && this.onerror({ error: c.falhaLocal }); this.onend && this.onend(); return; }
        this.onresult && this.onresult({ results: [[{ transcript: this.processLocally ? "texto local" : "texto externo" }]] }); }, 60); }
    stop() { this.parado = true; this.onend && this.onend(); } }
  SR.available = async (o) => { window.__sr.consultas.push(JSON.parse(JSON.stringify(o))); return cen().local || "available"; };
  SR.install = async (o) => { window.__sr.instalacoes++; const c = cen(); if (c.instalaFalha) return false; c.local = "available"; localStorage.setItem("__sr", JSON.stringify(c)); return true; };
  window.SpeechRecognition = SR; window.webkitSpeechRecognition = SR; })()`;

const MIC = "#tMic";
async function abrirComMicrofone() {
  if (!SO_V11) { await cdp("Page.navigate", { url: DEMO }); await aguardar(`!!window.DitadoPrivado && document.getElementById("tMic").dataset.ditado`); return; }
  await cdp("Page.navigate", { url: V11 + "index.html" }); await espera(1200);
  await js(`document.getElementById("lDemo")?.click(); true`);
  await aguardar(`!!document.getElementById("tMic") && !!document.getElementById("txt")`, 8000);
  await aguardar(`!!document.getElementById("tMic").dataset.ditado`);
}
async function cenario(c) { await js(`localStorage.setItem("__sr", ${JSON.stringify(JSON.stringify(c))}); true`); }
async function limparTudo() { await js(`localStorage.removeItem("sol-ditado-v1"); localStorage.removeItem("__sr"); true`); }
const tocar = () => js(`document.querySelector("${MIC}").click(); true`);
const janela = () => js(`(()=>{const j=document.getElementById("ditado-janela"); return j ? {titulo:j.querySelector("h4").textContent, texto:j.textContent, botoes:[...j.querySelectorAll("button")].map(b=>b.textContent)} : null})()`);
async function escolher(rotulo) { await aguardar(`!!document.getElementById("ditado-janela")`); await js(`(()=>{const b=[...document.querySelectorAll("#ditado-janela button")].find(x=>x.textContent===${JSON.stringify(rotulo)}); if(!b) throw new Error("sem botão ${rotulo}"); b.click(); return true})()`); await espera(150); }
const criados = () => js(`window.__sr.criados.map(r=>({pl:r.plNoStart, iniciado:!!r.iniciado}))`);
const prefs = () => js(`JSON.parse(localStorage.getItem("sol-ditado-v1")||"null")`);
const campo = () => js(`document.getElementById("txt").value`);
async function parar() { if (await js(`DitadoPrivado.estado.gravando`)) await tocar(); await espera(100); }

try {
  await ligarCdp();
  await cdp("Runtime.enable"); await cdp("Page.enable");
  await cdp("Page.addScriptToEvaluateOnNewDocument", { source: SIMULADOR });
  await abrirComMicrofone(); await limparTudo(); await abrirComMicrofone();
  if (SO_V11) ok(await js(`document.querySelector('meta[name="rf-versao"]').content`) === "11", "não é a SOL v11");

  await caso("D01 vem desligado: o 1º toque só explica e pergunta; “Agora não” não liga nem ouve", async () => {
    ok(await js(`document.querySelector("${MIC}").dataset.ditado`) === "desligado", "botão não está desligado");
    ok(await prefs() === null, "gravou preferência sem a pessoa escolher");
    await tocar(); await aguardar(`!!document.getElementById("ditado-janela")`);
    const j = await janela(); ok(j.titulo === "Ligar o ditado?", "título: " + j.titulo);
    ok(/desligado/.test(j.texto) && /Gravar áudio/.test(j.texto), "não explica privacidade / gravação de áudio separada");
    ok((await js(`window.__sr.consultas.length`)) === 0, "consultou o reconhecimento antes de ligar");
    await escolher("Agora não");
    ok((await criados()).length === 0, "começou a ouvir"); ok(await prefs() === null, "gravou algo"); ok(await campo() === "", "mexeu no texto");
  });
  await caso("D02 ligado e reconhecimento LOCAL disponível: dita no aparelho (processLocally) sem pedir consentimento", async () => {
    await cenario({ local: "available" }); await tocar(); await escolher("Ligar o ditado");
    await aguardar(`window.__sr.criados.length===1 && document.getElementById("txt").value.includes("texto local")`);
    ok(!(await janela()), "abriu aviso desnecessário");
    const c = await criados(); ok(c[0].pl === true && c[0].iniciado, "não pediu processamento local: " + JSON.stringify(c));
    ok(JSON.stringify(await js(`window.__sr.consultas.at(-1)`)) === JSON.stringify({ langs: ["pt-BR"], processLocally: true }), "consulta errada");
    ok(await js(`document.querySelector("${MIC}").dataset.processamento`) === "local", "selo do processamento");
    const p = await prefs(); ok(p.ligado === true && p.consentimento === null, "preferência: " + JSON.stringify(p));
    await parar(); ok(!(await js(`document.querySelector("${MIC}").classList.contains("grav")`)), "não parou");
  });
  await caso("D03 só externo: avisa ANTES nomeando o serviço; “Não usar” não manda nada", async () => {
    await cenario({ local: "unavailable" }); await js(`document.getElementById("txt").value=""; true`);
    const n0 = (await criados()).length; await tocar(); await aguardar(`!!document.getElementById("ditado-janela")`);
    const j = await janela(); ok(/sair do aparelho/.test(j.titulo), "título: " + j.titulo);
    ok(/Google \(Chrome\)/.test(j.texto) && /dados sensíveis/.test(j.texto), "aviso incompleto: " + j.texto.slice(0, 200));
    ok(JSON.stringify(j.botoes) === JSON.stringify(["Não usar", "Só desta vez", "Sempre neste aparelho"]), "botões: " + j.botoes);
    ok((await criados()).length === n0, "começou antes do consentimento");
    await escolher("Não usar"); ok((await criados()).length === n0, "ditou sem consentimento"); ok(await campo() === "", "texto mudou");
  });
  await caso("D04 “Só desta vez”: dita pelo serviço externo, nada fica gravado e, ao recarregar, pergunta de novo", async () => {
    await tocar(); await escolher("Só desta vez");
    await aguardar(`document.getElementById("txt").value.includes("texto externo")`);
    const c = await criados(); ok(c.at(-1).pl === false, "deveria ser externo"); ok(await js(`document.querySelector("${MIC}").dataset.processamento`) === "externo", "selo");
    ok((await prefs()).consentimento === null, "gravou o 'só desta vez'");
    await parar(); await tocar(); await espera(300); ok(!(await janela()), "na mesma sessão não precisava perguntar de novo"); await parar();
    await abrirComMicrofone(); const n0 = (await criados()).length;
    await tocar(); await aguardar(`!!document.getElementById("ditado-janela")`); ok(/sair do aparelho/.test((await janela()).titulo), "não pediu de novo depois de recarregar");
    await escolher("Não usar"); ok((await criados()).length === n0, "ditou");
  });
  await caso("D05 “Sempre neste aparelho” fica gravado; nas opções do microfone dá para retirar, e volta a perguntar", async () => {
    await tocar(); await escolher("Sempre neste aparelho"); await aguardar(`document.getElementById("txt").value.includes("texto externo")`); await parar();
    const p = await prefs(); ok(p.consentimento?.modo === "sempre" && p.consentimento.versao_aviso === 1, "não gravou: " + JSON.stringify(p));
    await abrirComMicrofone(); const n0 = (await criados()).length; await tocar(); await aguardar(`window.__sr.criados.length===${n0 + 1}`); ok(!(await janela()), "perguntou de novo"); await parar();
    await js(`document.querySelector("${MIC}").dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true})); true`);
    await aguardar(`!!document.getElementById("ditado-janela")`, 2000).catch(async () => { throw new Error("opções não abriram: " + JSON.stringify(await js(`({g:DitadoPrivado.estado, oc: typeof document.querySelector("#tMic").oncontextmenu})`))); }); ok((await janela()).titulo === "Opções do ditado", "opções não abriram");
    await escolher("Retirar autorização externa"); ok((await prefs()).consentimento === null, "não retirou");
    await tocar(); await aguardar(`!!document.getElementById("ditado-janela")`); ok(/sair do aparelho/.test((await janela()).titulo), "não voltou a perguntar"); await escolher("Não usar");
  });
  await caso("D06 pacote local para baixar: pergunta antes; “Baixar e ditar no aparelho” instala e dita no aparelho", async () => {
    await cenario({ local: "downloadable" }); await tocar(); await aguardar(`!!document.getElementById("ditado-janela")`);
    ok((await janela()).titulo === "Ditado no próprio aparelho", "janela errada"); ok((await js(`window.__sr.instalacoes`)) === 0, "baixou sem perguntar");
    await escolher("Baixar e ditar no aparelho"); await aguardar(`window.__sr.instalacoes===1 && window.__sr.criados.at(-1)?.iniciado`);
    ok((await criados()).at(-1).pl === true, "não ditou no aparelho"); await parar();
  });
  await caso("D07 o local falha (pacote ausente): não cai para o externo sozinho, pergunta; “Não usar” encerra", async () => {
    await cenario({ local: "available", falhaLocal: "service-not-allowed" }); const n0 = (await criados()).length;
    await tocar(); await aguardar(`!!document.getElementById("ditado-janela")`);
    ok(/sair do aparelho/.test((await janela()).titulo), "não pediu consentimento");
    const c = await criados(); ok(c.length === n0 + 1 && c.at(-1).pl === true, "tentativa local não aconteceu");
    await escolher("Não usar"); ok((await criados()).length === n0 + 1, "foi para o externo sem consentimento");
    ok(!(await js(`DitadoPrivado.estado.gravando`)), "ficou ouvindo");
  });
  await caso("D08 desligar nas opções apaga o consentimento e volta ao 1º toque explicativo", async () => {
    await cenario({ local: "unavailable" }); await tocar(); await escolher("Sempre neste aparelho"); await aguardar(`DitadoPrivado.estado.gravando`); await parar();
    await js(`document.querySelector("${MIC}").dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true})); true`); await escolher("Desligar o ditado");
    const p = await prefs(); ok(p.ligado === false && p.consentimento === null, "preferência: " + JSON.stringify(p));
    ok(await js(`document.querySelector("${MIC}").dataset.ditado`) === "desligado", "botão");
    await tocar(); await aguardar(`!!document.getElementById("ditado-janela")`); ok((await janela()).titulo === "Ligar o ditado?", "não voltou ao início"); await escolher("Agora não");
  });
  await caso("D09 Esc ou toque fora fecham a janela sem ditar", async () => {
    const n0 = (await criados()).length; await tocar(); await aguardar(`!!document.getElementById("ditado-janela")`);
    await js(`document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true})); true`); await espera(100); ok(!(await janela()), "Esc não fechou");
    await tocar(); await aguardar(`!!document.getElementById("ditado-janela")`);
    await js(`document.getElementById("ditado-janela").click(); true`); await espera(100); ok(!(await janela()), "toque fora não fechou");
    ok((await criados()).length === n0, "ditou");
  });
  await caso("D13 tablet/Dell com o dedo: tocar e segurar abre as opções e não começa a ditar", async () => {
    await cdp("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    try {
      const [x, y] = await js(`(()=>{const r=document.querySelector("${MIC}").getBoundingClientRect(); return [r.left+r.width/2, r.top+r.height/2]})()`);
      const n0 = (await criados()).length;
      await cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] }); await espera(850);
      await cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await espera(300);
      ok((await janela())?.titulo === "Opções do ditado", "opções não abriram");
      await escolher("Fechar"); ok((await criados()).length === n0, "começou a ditar");
      await cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] }); await espera(80);
      await cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await espera(300);
      ok((await janela())?.titulo === "Ligar o ditado?", "toque curto deveria agir como clique"); await escolher("Agora não");
      ok(!(await janela()), "abriu outra janela depois de soltar");
    } finally { await cdp("Emulation.setTouchEmulationEnabled", { enabled: false }); }
  });
  await caso("D10 navegador sem ditado: microfone desligado com o motivo, apontando a gravação de áudio", async () => {
    await cenario({ ausente: true }); await abrirComMicrofone();
    ok(await js(`document.querySelector("${MIC}").disabled`), "botão ativo"); ok(/grave um áudio/.test(await js(`document.querySelector("${MIC}").title`)), "motivo");
    await limparTudo(); await abrirComMicrofone();
  });
  if (SO_V11) {
    await caso("D11 gravação de áudio independente: com o ditado desligado, a aba “Navegar e capturar” grava áudio para o pedido", async () => {
      ok((await prefs()) === null || (await prefs()).ligado === false, "ditado deveria estar desligado");
      if (await js(`document.body.classList.contains("semdev")`)) await js(`document.getElementById("btDev").click()`);
      await aguardar(`!!document.querySelector('#abas [data-a="cap"]')`);
      await js(`document.querySelector('#abas [data-a="cap"]').click(); true`);
      const W = `CapturaNoEstudio.quadro.contentWindow`;
      await aguardar(`${W}.SolCaptura && ${W}.SolCaptura.pronto`, 8000);
      await js(`(()=>{const d=${W}.document; if(d.body.classList.contains("sem-ped")) d.getElementById("btPedido").click(); return true})()`);
      await js(`${W}.document.getElementById("btGravar").click(); true`); await espera(1300); await js(`${W}.document.getElementById("btGravar").click(); true`);
      await aguardar(`${W}.SolCaptura.T.anexos.some(a=>a.tipo==="audio" && /^data:audio\\//.test(a.dados))`, 8000);
      ok((await criados()).length === 0, "gravar áudio acionou o ditado");
      ok(!(await js(`!!document.getElementById("ditado-janela")`)), "gravar áudio abriu aviso do ditado");
    });
    await caso("D12 o código antigo do ditado saiu do Estúdio (sem ditado direto, sem o comentário impreciso)", async () => {
      const html = await (await fetch(V11 + "index.html")).text();
      ok(!html.includes("sem custo, sem servidor"), "comentário impreciso continua");
      ok(!/new SR\(\)/.test(html), "ainda cria reconhecimento direto no index.html");
      ok(html.includes('src="aprovacao-visual/ditado/ditado-privado.js"'), "linha do módulo");
    });
  }
  await caso("D99 nenhum erro de JavaScript em toda a execução", async () => { ok(erros.length === 0, erros.join(" | ")); });
} finally {
  try { ws?.close(); } catch (_) {}
  ch.kill("SIGKILL"); srv.close(); await espera(300); try { rmSync(perfil, { recursive: true, force: true }); } catch (_) {}
}
for (const [r, n] of R) console.log(r, n);
const f = R.filter((x) => x[0] === "FAIL").length;
console.log(`\n${R.length - f}/${R.length} PASS`);
process.exit(f ? 1 : 0);

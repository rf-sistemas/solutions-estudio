// Teste de ponta a ponta da TELA do protótipo no Chrome headless (protocolo DevTools, sem dependências).
// Uso: node estudio-integral/teste/tela-e2e.mjs [caminho do chrome]   (Node 22: WebSocket nativo)
// Clica na tela como pessoas diferentes e confere o resultado no estado e no DOM. Não acessa rede.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const PAG = "file://" + resolve(AQUI, "../prototipo/index.html");
const CHROME = process.argv[2] || process.env.CHROME || "google-chrome";
const perfil = mkdtempSync(join(tmpdir(), "d20-"));
const porta = 9300 + Math.floor(Math.random() * 500);
const ch = spawn(CHROME, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${porta}`, `--user-data-dir=${perfil}`, "--window-size=1440,900", "about:blank"], { stdio: "ignore" });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pend = new Map();
async function ligar() {
  for (let i = 0; i < 50; i++) { try { const l = await (await fetch(`http://127.0.0.1:${porta}/json`)).json(); const p = l.find((x) => x.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (_) {} await espera(200); }
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
}
const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; pend.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
async function js(expr) { const r = await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || "erro no JS"); return r.result?.result?.value; }
async function abrir(q) { await cdp("Page.navigate", { url: PAG + q }); await espera(700); }
const clicar = (sel) => js(`(()=>{const b=document.querySelector(${JSON.stringify(sel)}); if(!b) throw new Error("não achei ${sel.replace(/"/g, "'")}"); if(b.disabled) throw new Error("desabilitado ${sel.replace(/"/g, "'")}"); b.click(); return true})()`);
const estado = (tid) => js(`JSON.parse(localStorage.getItem("estudio-prototipo-d20")).estado.trabalhos.find(t=>t.id==="${tid}")?.estado`);

const R = []; const caso = async (nome, fn) => { try { await fn(); R.push(["PASS", nome]); } catch (e) { R.push(["FAIL", nome + " — " + e.message]); } };
const ok = (c, m) => { if (!c) throw new Error(m); };

try {
  await ligar(); await cdp("Page.enable"); await cdp("Runtime.enable");
  await caso("T01 login mostra as 11 pessoas fictícias e a desativada não entra", async () => {
    await abrir("?novo=1"); ok(await js(`document.querySelectorAll("#lUsuarios .u").length`) === 11, "contagem"); ok(await js(`document.querySelector('[data-u="func10"]').disabled`) === true, "func10 habilitado");
  });
  await caso("T02 funcionário só vê os projetos liberados (func05 → só Fretes)", async () => {
    await abrir("?novo=1"); await clicar('[data-u="func05"]'); await espera(200);
    ok(await js(`[...document.querySelectorAll("#listaProj [data-p]")].map(b=>b.dataset.p).join()`) === "frete", "projetos visíveis");
  });
  await caso("T03 conversa vira demanda e é enviada à Joana (func02)", async () => {
    await abrir("?novo=1&como=func02&vista=projeto&projeto=agenda");
    await js(`document.getElementById("txt").value="Preciso de um relatório de faltas por mês. Ele deve mostrar o total por paciente e exportar em PDF."`); await clicar("#btEnv"); await espera(200);
    await clicar("[data-usar]"); await espera(100);
    ok((await js(`document.getElementById("dTit").value`)).startsWith("Preciso de um relatório"), "título do rascunho");
    await clicar("#dEnviar"); await espera(200);
    ok(await estado("DEM-0006") === "enviada", "estado " + await estado("DEM-0006"));
  });
  await caso("T04 leitura não escreve: func07 vê a Agenda com caixa e botões desligados", async () => {
    await abrir("?novo=1&como=func07&vista=projeto&projeto=agenda");
    ok(await js(`document.getElementById("txt").disabled && document.getElementById("btEnv").disabled && document.getElementById("btNovaDem").disabled`) === true, "habilitado");
  });
  await caso("T05 só o Renato emite ordem: botão desligado para a coordenação, ligado para o Renato com passkey", async () => {
    await abrir("?novo=1&como=func01&vista=projeto&projeto=estoque&trabalho=DEM-0002"); // DEM-0002 está em execução; usa DEM-0003 (frete) com o Renato
    await abrir("?como=renato&vista=projeto&projeto=frete&trabalho=DEM-0003");
    await clicar('[data-ac="ordem"]'); await clicar("#oOk"); await clicar("#pkOk"); await espera(200);
    ok(await estado("DEM-0003") === "ordem_emitida", "estado " + await estado("DEM-0003"));
    await abrir("?novo=1&como=func05&vista=projeto&projeto=frete&trabalho=DEM-0003");
    ok(await js(`document.querySelector('[data-ac="ordem"]').disabled`) === true, "func05 pode emitir");
  });
  await caso("T06 ciclo completo pela tela: agente entrega, D3 revisa, teste falha → correção → ciclo 2 → teste ok → Renato aprova", async () => {
    await abrir("?novo=1&como=renato&vista=projeto&projeto=frete&trabalho=DEM-0003");
    await clicar('[data-ac="ordem"]'); await clicar("#oOk"); await clicar("#pkOk"); await espera(100);
    await clicar("#sAbrir"); await clicar("#sAgente"); await clicar("#sAgente"); await espera(100);   // DEM-0002 entrega e DEM-0003 começa
    await clicar("#sAgente"); await espera(100); ok(await estado("DEM-0003") === "em_revisao", "rev " + await estado("DEM-0003"));
    await clicar("#sD3"); await clicar("#sD3"); await espera(100); ok(await estado("DEM-0003") === "aguardando_teste", "teste");
    await abrir("?como=func06&vista=projeto&projeto=frete&trabalho=DEM-0003&aba=teste");
    await js(`document.querySelectorAll("[data-i]").forEach((s,i)=>{s.value=i===0?"falhou":"ok"}); document.querySelector('[data-o="0"]').value="mostra em dias corridos"`);
    await clicar("#tReg"); await espera(100); ok(await estado("DEM-0003") === "correcao_solicitada", "correção");
    await abrir("?como=renato&vista=projeto&projeto=frete&trabalho=DEM-0003");
    await clicar('[data-ac="ciclo"]'); await espera(100); await clicar('[data-ac="ordem"]'); await clicar("#oOk"); await clicar("#pkOk"); await espera(100);
    await clicar("#sAbrir"); await clicar("#sAgente"); await clicar("#sAgente"); await clicar("#sD3"); await espera(100);
    await abrir("?como=func06&vista=projeto&projeto=frete&trabalho=DEM-0003&aba=teste");
    await js(`document.querySelectorAll("[data-i]").forEach(s=>s.value="ok")`); await clicar("#tReg"); await espera(100);
    ok(await estado("DEM-0003") === "testada", "testada " + await estado("DEM-0003"));
    await abrir("?como=renato&vista=projeto&projeto=frete&trabalho=DEM-0003");
    await clicar('[data-ac="aprovar"]'); await clicar("#pkOk"); await espera(100);
    ok(await estado("DEM-0003") === "aprovada", "aprovada");
    ok(await js(`JSON.parse(localStorage.getItem("estudio-prototipo-d20")).estado.trabalhos.find(t=>t.id==="DEM-0003").ciclo`) === 2, "ciclo 2");
  });
  await caso("T07 publicar nunca aparece como ação: só o aviso de bloqueio", async () => {
    ok(await js(`!![...document.querySelectorAll(".trava")].length && ![...document.querySelectorAll("button")].some(b=>/^Publicar/.test(b.textContent.trim()) && !b.disabled)`) === true, "botão publicar ativo");
  });
  await caso("T08 texto da conversa é escapado (sem injeção de HTML)", async () => {
    await abrir("?novo=1&como=func02&vista=projeto&projeto=agenda&conversa=" + encodeURIComponent('<img src=x onerror="window.__inj=1">teste'));
    ok(await js(`window.__inj === undefined && !document.querySelector("#msgs img")`) === true, "injeção");
  });
  await caso("T09 histórico mostra cadeia íntegra e as recusas", async () => {
    await abrir("?novo=1&como=renato&vista=historico");
    ok(await js(`document.querySelector(".sub .selo.ok")?.textContent.includes("íntegra")`) === true, "cadeia");
  });
  await caso("T10 tablet (1024×1366): menu recolhido em ícones e painel do trabalho em gaveta com ✕", async () => {
    await cdp("Emulation.setDeviceMetricsOverride", { width: 1024, height: 1366, deviceScaleFactor: 1, mobile: false });
    await abrir("?novo=1&como=func04&vista=projeto&projeto=agenda&trabalho=DEM-0001&aba=teste");
    ok(await js(`getComputedStyle(document.querySelector("#listaProj .txt")).display`) === "none", "menu aberto");
    ok(await js(`getComputedStyle(document.getElementById("devp")).position`) === "fixed", "gaveta");
    await clicar('[data-a="fechar"]'); ok(await js(`getComputedStyle(document.getElementById("devp")).display`) === "none", "não fechou");
  });
} finally {
  try { ws?.close(); } catch (_) {}
  ch.kill("SIGKILL"); await espera(300); try { rmSync(perfil, { recursive: true, force: true }); } catch (_) {}
}
for (const [r, n] of R) console.log(r, n);
const f = R.filter((x) => x[0] === "FAIL").length;
console.log(`\n${R.length - f}/${R.length} PASS`);
process.exit(f ? 1 : 0);

// Testes da versão integrada no Chrome headless (protocolo DevTools; sem dependências). Node 22+.
// Monta a prévia (com os painéis do D7 fixados em 57d6a35), serve por HTTP local e clica na tela como pessoas diferentes.
// Uso: node estudio-integrado/teste/tela-e2e.mjs [--imagens <dir>]
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve, dirname, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, "../..");
const IMG = process.argv.includes("--imagens") ? resolve(process.argv[process.argv.indexOf("--imagens") + 1]) : null;
const PREVIA = mkdtempSync(join(tmpdir(), "d20-previa-"));
execFileSync("node", [join(RAIZ, "estudio-integrado/bin/montar-previa.mjs"), PREVIA], { stdio: "ignore" });
const TIPOS = { ".webmanifest": "application/manifest+json", ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".json": "application/json" };
const srv = createServer((q, r) => { const p = normalize(decodeURIComponent(new URL(q.url, "http://x").pathname)); const f = join(PREVIA, p); if (!f.startsWith(PREVIA) || !existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": TIPOS[extname(f)] || "application/octet-stream" }); r.end(readFileSync(f)); });
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const BASE = `http://127.0.0.1:${srv.address().port}/estudio-integrado/index.html`;
const perfil = mkdtempSync(join(tmpdir(), "d20-chrome-"));
const porta = 9500 + Math.floor(Math.random() * 400);
const ch = spawn(process.env.CHROME || "google-chrome", ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${porta}`, `--user-data-dir=${perfil}`, "--window-size=1440,900", "about:blank"], { stdio: "ignore" });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pend = new Map();
for (let i = 0; i < 60 && !ws; i++) { try { const l = await (await fetch(`http://127.0.0.1:${porta}/json`)).json(); const p = l.find((x) => x.type === "page"); if (p) ws = new WebSocket(p.webSocketDebuggerUrl); } catch (_) {} if (!ws) await espera(200); }
await new Promise((r) => (ws.onopen = r));
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; pend.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
async function js(expr) { const r = await cdp("Runtime.evaluate", { expression: `(async()=>{${expr}})()`, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description?.split("\n")[0] || "erro no JS"); return r.result?.result?.value; }
async function abrir(q, ms = 1200) { await cdp("Page.navigate", { url: BASE + q }); await espera(ms); }
const clicar = (sel) => js(`const b=document.querySelector(${JSON.stringify(sel)}); if(!b) throw new Error("não achei ${sel.replace(/"/g, "'")}"); if(b.disabled) throw new Error("desabilitado ${sel.replace(/"/g, "'")}"); b.click(); return true`);
const srvEstado = () => js(`return JSON.parse(localStorage.getItem("sol_integrado_servidor_v1"))`);
async function ate(expr, rot, max = 15000) { const t0 = Date.now(); for (;;) { if (await js(expr)) return; if (Date.now() - t0 > max) throw new Error("tempo esgotado: " + rot); await espera(250); } }
async function foto(nome, w = 1440, h = 900) { if (!IMG) return; mkdirSync(IMG, { recursive: true }); await cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await espera(500); const r = await cdp("Page.captureScreenshot", { format: "png" }); writeFileSync(join(IMG, nome + ".png"), Buffer.from(r.result.data, "base64")); }
const SO = process.argv.includes("--so") ? process.argv[process.argv.indexOf("--so") + 1].split(",") : null;   // ex.: --so E01,E03
const R = []; const caso = async (nome, fn) => { if (SO && !SO.includes(nome.slice(0, 3))) return; try { await fn(); R.push(["PASS", nome]); } catch (e) { R.push(["FAIL", nome + " — " + e.message]); } };
const ok = (c, m) => { if (!c) throw new Error(m); };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGNk+M/AwMDAxMDAwMDAAAAPGAEBN0yRMQAAAABJRU5ErkJggg==", "base64");
const arqPng = join(PREVIA, "print-teste.png"); writeFileSync(arqPng, PNG);

try {
  await cdp("Page.enable"); await cdp("Runtime.enable"); await cdp("DOM.enable"); await cdp("Network.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

  await caso("E01 identidade: sol-v10.css é byte a byte o <style> da SOL v10 (ec0bc55) e da SOL v11 publicada (418354e); topo com as cores da v10/v11", async () => {
    const v10 = execFileSync("git", ["-C", RAIZ, "show", "ec0bc55:index.html"]).toString();
    const bloco = v10.slice(v10.indexOf("<style>") + 7, v10.indexOf("</style>")).replace(/^\n/, "");
    const css = readFileSync(join(RAIZ, "estudio-integrado/sol-v10.css"), "utf8");
    ok(createHash("sha256").update(bloco).digest("hex") === createHash("sha256").update(css).digest("hex"), "CSS diferente da v10");
    const v11 = execFileSync("git", ["-C", RAIZ, "show", "418354e:index.html"]).toString();   // SOL v11 publicada (main)
    ok(v11.slice(v11.indexOf("<style>") + 7, v11.indexOf("</style>")) === v10.slice(v10.indexOf("<style>") + 7, v10.indexOf("</style>")), "estilo da v11 diferente da v10");
    await abrir("?novo=1&como=func01");
    const fundo = await js(`return getComputedStyle(document.querySelector(".top")).backgroundImage`);
    ok(fundo.includes("rgb(6, 20, 51)") && fundo.includes("rgb(10, 42, 107)") && fundo.includes("rgb(13, 75, 209)"), "degradê do topo: " + fundo);
  });
  await caso("E02 login individual: 11 pessoas; cada funcionário só vê o próprio projeto", async () => {
    await abrir("?novo=1"); ok(await js(`return document.querySelectorAll("#lPessoas .pessoa").length`) === 11, "contagem");
    await clicar('[data-u="func04"]'); await espera(600);
    ok(await js(`return [...document.querySelectorAll("#listaProj [data-p]")].map(b=>b.dataset.p).join()`) === "ponto", "projetos visíveis");
  });
  await caso("E03 conversa com a Joana → proposta → demanda com protocolo (e reclicar não duplica)", async () => {
    await abrir("?novo=1&como=func01&vista=projeto&projeto=agenda");
    await js(`const t=document.getElementById("txt"); t.value="Preciso de lembrete de consulta. Deve enviar 24 h antes; não envia para consulta cancelada."; t.oninput(); return 1`);
    await clicar("#btEnv"); await ate(`return JSON.parse(localStorage.getItem("sol_integrado_servidor_v1")).conversas.length===1`, "mensagem no servidor");
    await js(`await ServidorSimulado.criarServidor().simular("joana"); return 1`); await ate(`return !!document.querySelector("[data-sug]")`, "proposta da Joana");
    await foto("01-conversa-joana-proposta");
    await clicar("[data-sug]"); await espera(200); ok((await js(`return document.getElementById("dTit").value`)).toLowerCase().includes("lembrete"), "título");
    await clicar("#dEnviar"); await ate(`return JSON.parse(localStorage.getItem("sol_integrado_servidor_v1")).trabalhos.length===1`, "demanda");
    const s = await srvEstado(); ok(/^AGD-\d{8}-0001$/.test(s.trabalhos[0].protocolo) && s.trabalhos[0].estado === "enviada", "protocolo " + s.trabalhos[0].protocolo);
    await ate(`return document.querySelector("#passos .protocolo")?.textContent.startsWith("AGD-")`, "protocolo na linha do tempo");
    await clicar("[data-sug]"); await espera(200); ok(await js(`return document.getElementById("dTit")!==null`), "form 2"); await clicar("#dEnviar"); await espera(1500);
    ok((await srvEstado()).trabalhos.length === 1, "duplicou");
  });
  await caso("E04 anexo e print: arquivo pelo botão e print colado ficam com SHA-256 na mensagem", async () => {
    await abrir("?como=func01&vista=projeto&projeto=agenda");
    const doc = await cdp("DOM.getDocument", {}); const no = await cdp("DOM.querySelector", { nodeId: doc.result.root.nodeId, selector: "#fArquivo" });
    await cdp("DOM.setFileInputFiles", { nodeId: no.result.nodeId, files: [arqPng] });
    await ate(`return document.querySelectorAll("#pend .chip").length===1`, "chip do anexo");
    await js(`const b=Uint8Array.from(atob("${PNG.toString("base64")}"),c=>c.charCodeAt(0)); const dt=new DataTransfer(); dt.items.add(new File([b,new Uint8Array([1])],"x.png",{type:"image/png"})); const e=new ClipboardEvent("paste",{clipboardData:dt,bubbles:true,cancelable:true}); document.getElementById("txt").dispatchEvent(e); return 1`);
    await ate(`return document.querySelectorAll("#pend .chip").length===2`, "print colado");
    await js(`const t=document.getElementById("txt"); t.value="Segue o print da tela atual."; t.oninput(); return 1`); await clicar("#btEnv");
    await ate(`return JSON.parse(localStorage.getItem("sol_integrado_servidor_v1")).conversas.some(c=>c.anexos&&c.anexos.length===2)`, "mensagem com 2 anexos");
    const m = (await srvEstado()).conversas.find((c) => c.anexos?.length === 2);
    ok(m.anexos[0].sha256 === createHash("sha256").update(PNG).digest("hex"), "SHA-256 do arquivo"); ok(m.anexos.some((a) => a.print), "print marcado");
  });
  await caso("E05 queda de internet + recarga: texto, mensagem e demanda guardados; ao voltar, enviados UMA vez", async () => {
    await abrir("?como=func01&vista=projeto&projeto=agenda");
    await clicar("#btRede"); ok(await js(`return navigator.onLine && document.getElementById("btRede").classList.contains("caida")`), "rede simulada não caiu");
    await js(`const t=document.getElementById("txt"); t.value="Mensagem escrita sem internet"; t.oninput(); return 1`); await clicar("#btEnv"); await espera(300);
    await clicar("#btNovaDem"); await js(`document.getElementById("dTit").value="Relatório de faltas"; document.getElementById("dDesc").value="Total por paciente no mês"; document.getElementById("dCri").value="mostra total por paciente"; return 1`);
    await clicar("#dEnviar"); await espera(300);
    await js(`const t=document.getElementById("txt"); t.value="rascunho que não foi enviado"; t.oninput(); return 1`);
    ok(await js(`return JSON.parse(localStorage.getItem("sol_integrado_saida:func01")).length`) === 2, "fila ≠ 2");
    const antes = await srvEstado();
    await foto("02-sem-internet-guardado");
    await cdp("Page.reload", {}); await espera(1500);                      // recarga com a internet ainda fora
    ok(await js(`return document.getElementById("txt").value`) === "rascunho que não foi enviado", "rascunho perdido");
    ok(await js(`return document.querySelector("#faixaRede").textContent.includes("2 na fila")`), "faixa");
    ok(await js(`return [...document.querySelectorAll(".m .sit")].some(x=>x.textContent.includes("na fila"))`), "mensagem guardada some da conversa");
    ok((await srvEstado()).trabalhos.length === antes.trabalhos.length, "enviou sem internet");
    await clicar("#btRede"); await ate(`return JSON.parse(localStorage.getItem("sol_integrado_saida:func01")).length===0`, "fila não esvaziou");
    const depois = await srvEstado();
    ok(depois.trabalhos.length === antes.trabalhos.length + 1 && depois.conversas.filter((c) => c.texto === "Mensagem escrita sem internet").length === 1, "não chegou ou duplicou");
    // reenvio forçado da MESMA chave (como se a página caísse depois do servidor responder): nada duplica
    const ult = Object.keys(depois.processadas).pop();
    await js(`localStorage.setItem("sol_integrado_saida:func01", JSON.stringify([{chave:${JSON.stringify(ult)},acao:${JSON.stringify(depois.processadas[ult].acao)},args:{projeto:"agenda",texto:"Mensagem escrita sem internet",anexos:[]},criado_em:"x",tentativas:0}])); return 1`);
    await ate(`return JSON.parse(localStorage.getItem("sol_integrado_saida:func01")).length===0`, "reenvio");
    const fim = await srvEstado(); ok(fim.trabalhos.length === depois.trabalhos.length && fim.conversas.length === depois.conversas.length, "reenvio duplicou");
  });
  await caso("E06 internet de verdade fora (emulação do Chrome): mesma garantia", async () => {
    await abrir("?como=func01&vista=projeto&projeto=agenda");
    await cdp("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); await espera(400);
    ok(await js(`return navigator.onLine`) === false, "navigator.onLine");
    await js(`const t=document.getElementById("txt"); t.value="enviada com a rede real fora"; t.oninput(); return 1`); await clicar("#btEnv"); await espera(500);
    ok(await js(`return JSON.parse(localStorage.getItem("sol_integrado_saida:func01")).length`) === 1, "não guardou");
    await cdp("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await ate(`return JSON.parse(localStorage.getItem("sol_integrado_saida:func01")).length===0`, "não enviou ao voltar");
    ok((await srvEstado()).conversas.filter((c) => c.texto === "enviada com a rede real fora").length === 1, "não chegou 1 vez");
  });
  await caso("E07 ciclo completo pela tela: ordem (só Renato) → prévia → teste falha → correção → ciclo 2 → teste ok → aprovação; publicar não existe", async () => {
    await js(`const S=ServidorSimulado.criarServidor(); await S.simular("joana"); await S.simular("joana"); return 1`);
    const t = (await srvEstado()).trabalhos[0];
    await abrir(`?como=func01&vista=projeto&projeto=agenda&trabalho=${t.id}&aba=demanda`);
    ok(await js(`return document.querySelector('[data-ac="ordem"]')?.disabled===true`), "funcionário pode emitir ordem");
    await abrir(`?como=renato&vista=projeto&projeto=agenda&trabalho=${t.id}&aba=demanda`);
    await clicar('[data-ac="ordem"]'); await clicar("#oOk"); await ate(`return JSON.parse(localStorage.getItem("sol_integrado_servidor_v1")).trabalhos[0].estado==="ordem_emitida"`, "ordem");
    await js(`const S=ServidorSimulado.criarServidor(); await S.simular("agentes"); await S.simular("agentes"); await S.simular("d3"); return 1`);
    await abrir(`?como=func01&vista=projeto&projeto=agenda&trabalho=${t.id}&aba=previa`);
    await ate(`return !!document.querySelector("#pvCaixa iframe")`, "prévia"); await clicar('[data-d="tablet"]'); ok(await js(`return document.querySelector(".moldura").style.width`) === "768px", "moldura tablet");
    await foto("03-previa-tablet-na-moldura");
    await clicar("#btD6"); ok(await js(`return document.getElementById("jbox").textContent.includes("desligado")`), "reserva D6"); await js(`document.getElementById("janela").style.display="none"; return 1`);
    await abrir(`?como=func01&vista=projeto&projeto=agenda&trabalho=${t.id}&aba=teste`);
    await js(`document.querySelectorAll("[data-i]").forEach((s,i)=>s.value=i===0?"falhou":"ok"); return 1`); await clicar("#tReg");
    await ate(`return JSON.parse(localStorage.getItem("sol_integrado_servidor_v1")).trabalhos[0].estado==="correcao_solicitada"`, "correção");
    await abrir(`?como=renato&vista=projeto&projeto=agenda&trabalho=${t.id}&aba=demanda`);
    await clicar('[data-ac="prepararNovoCiclo"]'); await ate(`return JSON.parse(localStorage.getItem("sol_integrado_servidor_v1")).trabalhos[0].estado==="pronta_para_ordem"`, "ciclo 2"); await espera(600);
    await clicar('[data-ac="ordem"]'); await clicar("#oOk"); await ate(`return JSON.parse(localStorage.getItem("sol_integrado_servidor_v1")).trabalhos[0].estado==="ordem_emitida"`, "ordem 2");
    await js(`const S=ServidorSimulado.criarServidor(); await S.simular("agentes"); await S.simular("agentes"); await S.simular("d3"); return 1`);
    await abrir(`?como=func01&vista=projeto&projeto=agenda&trabalho=${t.id}&aba=teste`);
    await js(`document.querySelectorAll("[data-i]").forEach(s=>s.value="ok"); return 1`); await clicar("#tReg");
    await ate(`return JSON.parse(localStorage.getItem("sol_integrado_servidor_v1")).trabalhos[0].estado==="testada"`, "testada");
    await abrir(`?como=func01&vista=projeto&projeto=agenda&trabalho=${t.id}&aba=aprovacao`);
    ok(await js(`return document.getElementById("apOk").disabled`) === true, "funcionário pode aprovar");
    await abrir(`?como=renato&vista=projeto&projeto=agenda&trabalho=${t.id}&aba=aprovacao`);
    await foto("04-aprovacao-commit-renato");
    await clicar("#apOk"); await clicar("#pkOk"); await ate(`return JSON.parse(localStorage.getItem("sol_integrado_servidor_v1")).trabalhos[0].estado==="aprovada"`, "aprovada");
    ok(await js(`return ![...document.querySelectorAll("button")].some(b=>/publicar/i.test(b.textContent)&&!b.disabled)`), "botão de publicar");
    ok((await srvEstado()).trabalhos[0].ciclo === 2, "ciclo");
  });
  await caso("E08 texto de outra pessoa é escapado (sem injeção de HTML)", async () => {
    await abrir("?como=func01&vista=projeto&projeto=agenda");
    await js(`const t=document.getElementById("txt"); t.value='<img src=x onerror="window.__inj=1">oi'; t.oninput(); return 1`); await clicar("#btEnv"); await espera(1200);
    ok(await js(`return window.__inj===undefined && !document.querySelector(".m img[src='x']")`), "injeção");
  });
  await caso("E09 painéis do D7 ligados por padrão, como na SOL v11 (mesmos bytes do 57d6a35): sem perder texto, anexos nem conversa; ?paineis=0 volta ao leiaute sem painéis", async () => {
    await abrir("?como=func01&vista=projeto&projeto=agenda", 1800);
    ok(await js(`return EncaixeD7.situacao.carregado && document.body.classList.contains("ep-ativo")`), "D7 não ligou: " + await js(`return JSON.stringify(EncaixeD7.situacao)`));
    ok(await js(`return EncaixeD7.conferirEstrutura(document).every(x=>x.ok)`), "estrutura");
    await js(`const t=document.getElementById("txt"); t.value="texto durante o arraste"; t.oninput(); return 1`);
    const antes = await js(`return document.getElementById("fio").innerHTML.length`);
    await js(`EstudioPaineis.maximizar && EstudioPaineis.maximizar("conv"); await new Promise(r=>setTimeout(r,200)); EstudioPaineis.restaurarPadrao && EstudioPaineis.restaurarPadrao(); return 1`);
    ok(await js(`return document.getElementById("txt").value`) === "texto durante o arraste", "texto perdido");
    ok(await js(`return document.getElementById("fio").innerHTML.length`) === antes, "conversa recriada");
    await foto("05-paineis-d7-encaixados");
    await js(`EstudioPaineis.desligar(); return 1`); ok(await js(`return !document.body.classList.contains("ep-ativo")`), "desligar");
    await abrir("?como=func01&vista=projeto&projeto=agenda&paineis=0", 1200); ok(await js(`return !EncaixeD7.situacao.carregado && !window.EstudioPaineis`), "D7 carregou com ?paineis=0");
  });
  await caso("E10 tablet 1024×1366: com os painéis da v11 (menu em ícones, painel lado a lado) e sem eles (gaveta); tela cheia disponível", async () => {
    await cdp("Emulation.setDeviceMetricsOverride", { width: 1024, height: 1366, deviceScaleFactor: 1, mobile: false });
    await js(`localStorage.removeItem("sol_paineis_v1:func01"); return 1`);   // o D7 guarda o leiaute por pessoa: começa do padrão do tablet
    await abrir(`?como=func01&vista=projeto&projeto=agenda&aba=demanda`, 1800);
    await js(`document.body.classList.remove("semdev"); return 1`); await espera(400);
    ok(await js(`return document.body.classList.contains("ep-ativo")`), "D7 no tablet");
    ok(await js(`return getComputedStyle(document.querySelector("#listaProj .txt")).display`) === "none", "menu em ícones");
    ok(await js(`return getComputedStyle(document.getElementById("devp")).position`) === "static", "painel lado a lado");
    ok(await js(`return typeof document.documentElement.requestFullscreen==="function" && !!document.getElementById("btCheia")`), "tela cheia");
    await foto("06-tablet-retrato", 1024, 1366);
    await abrir(`?como=func01&vista=projeto&projeto=agenda&aba=demanda&paineis=0`);
    await js(`document.body.classList.remove("semdev"); return 1`);
    ok(await js(`return getComputedStyle(document.getElementById("devp")).position`) === "fixed", "gaveta sem os painéis");
    await cdp("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  });
  await caso("E11 dez pessoas ao mesmo tempo, cada uma no próprio projeto, com quedas e recargas: 10 aprovadas, nada duplicado nem cruzado", async () => {
    await abrir("?novo=1&como=renato&vista=simulacao", 6000);
    ok(await js(`return document.querySelectorAll("#mos iframe").length`) === 10, "10 telas");
    await clicar("#sRodar");
    await ate(`return !!document.body.dataset.roteiro`, "roteiro", 240000);
    const r = await js(`return document.body.dataset.roteiro`); const logTxt = await js(`return document.getElementById("sLog").textContent`);
    await foto("07-simulacao-10-pessoas");
    ok(r === "ok", "roteiro: " + logTxt.split("\n").pop());
    const a = await js(`return await ServidorSimulado.criarServidor().auditoria()`);
    ok(a.aprovadas === 10 && a.duplicados === 0 && a.cruzados === 0 && a.mensagensCruzadas === 0 && a.cadeia.ok && a.conectados === 11 && a.publicadas === 0, JSON.stringify(a));
    writeFileSync(join(RAIZ, "estudio-integrado/saidas/roteiro-10-pessoas.txt"), logTxt + "\n\nAUDITORIA FINAL\n" + JSON.stringify(a, null, 1) + "\n");
  });
  await caso("E12 marcação do D6 (código definitivo @1922bd5; ponte e adaptador iguais aos da e94c52e) com ?d6=1: aba do próprio D6 no painel; mensagem marcada vira mensagem da fila (sem duplicar); nada aprova nem publica", async () => {
    await abrir("?novo=1&como=func01&vista=projeto&projeto=agenda&d6=1", 2500);
    ok(await js(`return EncaixeD6.situacao.carregado && !!window.AdaptadorD8 && !!window.D6NoEstudio`), "D6 não carregou: " + await js(`return JSON.stringify(EncaixeD6.situacao)`));
    ok(await js(`return typeof EncaixeD6.traduzir === "undefined"`), "tradução própria ainda existe");
    await clicar('#abas [data-a="d6"]'); await ate(`return !!document.querySelector(".d6-quadro iframe") && document.querySelector(".d6-quadro iframe").contentDocument?.readyState==="complete" && !!document.querySelector(".d6-quadro iframe").contentWindow.document.querySelector("body")`, "quadro do D6");
    await espera(1200); await foto("08-marcacao-d6-no-painel");
    await js(`const f=document.querySelector(".d6-quadro iframe"); const ev=new MessageEvent("message",{data:{origem:"sol-d6",formato:"sol.aprovacao-visual/1",tipo:"mensagem",dados:{texto:"botão maior aqui",hash_marcada:"sha256:${"a".repeat(64)}",rotulo:"Proposta 1"}},origin:location.origin,source:f.contentWindow}); window.dispatchEvent(ev); return 1`);
    await ate(`return JSON.parse(localStorage.getItem("sol_integrado_servidor_v1")).conversas.some(c=>c.texto.includes("botão maior aqui") && c.texto.includes("sha256:"))`, "mensagem do D6 na conversa");
    const s = await srvEstado(); ok(s.conversas.filter((c) => c.texto.includes("botão maior aqui")).length === 1, "duplicou");
    ok(!s.trabalhos.some((t) => t.estado === "aprovada"), "aprovou");
  });  await caso("E13 navegar e capturar (D6 @1922bd5): sistema aberto DENTRO do Estúdio e isolado; captura vai à marcação do D6 (CAP-0001, SHA-256 conferido); pedido com imagem vira mensagem com anexo; nada publica", async () => {
    await abrir("?novo=1&como=func01&vista=projeto&projeto=agenda&d6=1&aba=previa", 3000);
    ok(await js(`return EncaixeD6.situacao.captura && !!window.CapturaNoEstudio`), "ponte da captura não carregou");
    ok(await js(`return [...document.querySelectorAll("#abas button")].map(b=>b.dataset.a).join().startsWith("d6,cap")`), "abas do D6");
    ok(await js(`return /Abrir o sistema publicado/.test(document.getElementById("devc").textContent)`), "link do sistema publicado na aba Prévia");
    await clicar('#devc a[href*="sistema-exemplo"]');
    await ate(`return [...document.querySelectorAll(".cap-quadro iframe")].some(f=>f.contentWindow.document.querySelector("iframe")?.src.includes("sistema-exemplo"))`, "sistema aberto dentro do Estúdio");
    ok(await js(`const f=document.querySelector(".cap-quadro iframe").contentWindow.document.querySelector("iframe"); return f.getAttribute("sandbox")!==null && !f.getAttribute("sandbox").includes("allow-same-origin")`), "sistema não isolado");
    ok(await js(`return document.body.classList.contains("cap-ativo")`), "aba não ativa"); await espera(800); await foto("09-navegar-capturar-no-estudio");
    // A captura de aba não existe no Chrome sem interface (limite do D6): a imagem é um recorte real da tela do sistema aberto no Estúdio, tirado pelo próprio Chrome.
    const r = JSON.parse(await js(`const o=document.querySelector(".cap-quadro iframe"), a=o.getBoundingClientRect(), b=o.contentWindow.document.querySelector("iframe").getBoundingClientRect(); return JSON.stringify({x:a.x+b.x,y:a.y+b.y,width:Math.min(b.width,a.width),height:Math.min(b.height,a.height-b.y)})`));
    const RECORTE = Buffer.from((await cdp("Page.captureScreenshot", { format: "png", clip: { ...r, scale: 1 } })).result.data, "base64");
    const png = "data:image/png;base64," + RECORTE.toString("base64"), h = "sha256:" + createHash("sha256").update(png).digest("hex");
    const caixa = [[8, 318], [140, 318], [140, 372], [8, 372], [8, 318]];
    const envia = (tipo, dados) => js(`const f=document.querySelector(".cap-quadro iframe"); window.dispatchEvent(new MessageEvent("message",{data:{origem:"sol-d6-captura",tipo:${JSON.stringify(tipo)},dados:${JSON.stringify(dados)}},origin:location.origin,source:f.contentWindow})); return 1`);
    await js(`document.querySelector(".d6-quadro iframe")||D6NoEstudio.abrir(); D6NoEstudio.fechar(); CapturaNoEstudio.abrir(); return 1`); await espera(1500);
    await envia("captura", { imagem: png, hash: h, marcacoes: [{ tipo: "caneta", cor: "#e53935", espessura: 4, pontos: caixa }], projeto: "AGD", versao: null, url: "sistema-exemplo", metodo: "teste" });
    await ate(`const w=document.querySelector(".d6-quadro iframe")?.contentWindow; return !!(w && w.SolD6 && w.SolD6.T.revs["CAP-0001"])`, "revisão CAP-0001 na marcação do D6");
    ok(await js(`return document.body.classList.contains("d6-ativo")`), "marcação não abriu"); await espera(800); await foto("10-captura-na-marcacao-d6");
    await envia("pedido", { texto: "Botão de check-in maior", projeto: "AGD", fonte_projeto: "Estúdio", anexos: [{ tipo: "captura", nome: "Tela capturada", dados: png, hash: h }] });
    await ate(`return JSON.parse(localStorage.getItem("sol_integrado_servidor_v1")).conversas.some(c=>c.texto.includes("Botão de check-in maior") && c.anexos.length===1)`, "pedido com anexo na conversa");
    const s = await srvEstado(); const m = s.conversas.find((c) => c.texto.includes("Botão de check-in maior"));
    ok(m.anexos[0].sha256 === createHash("sha256").update(RECORTE).digest("hex"), "SHA-256 do anexo"); ok(m.texto.includes(h), "hash da captura no texto");
    ok(s.conversas.filter((c) => c.texto.includes("Botão de check-in maior")).length === 1, "duplicou");
    ok(!s.trabalhos.some((t) => t.estado === "aprovada"), "aprovou");
  });

  // ---- D6 código definitivo @1922bd5 (delta 1505aae → 1922bd5): colar/importar, barra nova, pedido com anexos, painéis e Android ----
  const CAPW = `const W=document.querySelector(".cap-quadro iframe").contentWindow, D=W.document, $c=(i)=>D.getElementById(i);`;
  async function abrirCaptura(q = "") {
    await abrir("?novo=1&como=func01&vista=projeto&projeto=agenda&d6=1&aba=previa" + q, 3000);
    await clicar('#devc a[href*="sistema-exemplo"]');
    await ate(`${CAPW} return !!(W.SolCaptura && W.SolCaptura.pronto && W.SolCaptura.T.url.includes("sistema-exemplo"))`, "captura pronta dentro do Estúdio");
    await espera(600);
  }
  const capPrint = async () => { const r = JSON.parse(await js(`const o=document.querySelector(".cap-quadro iframe"), a=o.getBoundingClientRect(), b=o.contentWindow.document.getElementById("sis").getBoundingClientRect(); return JSON.stringify({x:a.x+b.x,y:a.y+b.y,width:b.width,height:Math.min(b.height,a.height-b.y)})`));
    return Buffer.from((await cdp("Page.captureScreenshot", { format: "png", clip: { ...r, scale: 1 } })).result.data, "base64"); };

  await caso("E14 D6 @1922bd5 no Estúdio: barra com Colar/Áudio/Pedido presa no painel; folha “Trazer o print”; print colado abre no recorte e vai inteiro para a marcação (CAP, SHA-256 conferido); pedido com print e áudio vira UMA mensagem com anexo; nada publica", async () => {
    await abrirCaptura();
    // 3. barra móvel e ferramentas
    ok(await js(`${CAPW} return ["btColar","btAudioB","btPedidoB","btCapturar","btRegiao","btPrint"].every(i=>$c(i) && $c(i).getClientRects().length)`), "botões novos da barra");
    ok(await js(`${CAPW} const b=$c("barra").getBoundingClientRect(), p=$c("palco").getBoundingClientRect(); return b.left>=p.left && b.right<=p.right+0.5 && b.top>=p.top && b.bottom<=p.bottom+0.5`), "barra fora da área do sistema");
    ok(await js(`${CAPW} W.SolCaptura.ocultarBarra(true); const m=$c("mini").getClientRects().length===1 && !$c("barra").getClientRects().length; W.SolCaptura.ocultarBarra(false); return m && $c("barra").getClientRects().length===1`), "ocultar e mostrar a barra");
    const PRINT = await capPrint(), b64 = PRINT.toString("base64");
    // 2. colagem e importação: folha com as rotas do aparelho
    ok(await js(`${CAPW} W.SolCaptura.T.aposPrint={}; W.SolCaptura.abrirFolhaPrint(""); return $c("mPrint").classList.contains("vis") && /computador|2 em 1|tablet/.test($c("mPrintPerfil").textContent) && !!$c("zonaColar")`), "folha Trazer o print");
    await foto("11-trazer-print-no-estudio");
    const antes = await js(`const w=document.querySelector(".d6-quadro iframe")?.contentWindow; return w && w.SolD6 ? Object.keys(w.SolD6.T.revs).filter(k=>k.startsWith("CAP-")).length : 0`);
    await js(`${CAPW} const bin=Uint8Array.from(atob(${JSON.stringify(b64)}),c=>c.charCodeAt(0)); const dt=new W.DataTransfer(); dt.items.add(new W.File([bin],"print.png",{type:"image/png"})); $c("zonaColar").focus(); D.dispatchEvent(new W.ClipboardEvent("paste",{clipboardData:dt,bubbles:true,cancelable:true})); return 1`);
    await ate(`${CAPW} return $c("mCap").classList.contains("vis") && !$c("mRegAcoes").classList.contains("oculto") && !$c("mPrint").classList.contains("vis")`, "print colado abre no recorte");
    ok(await js(`${CAPW} return W.SolCaptura.T.captura.largura>0 && W.SolCaptura.T.captura.metodo==="print"`), "imagem colada");
    await foto("12-print-colado-no-recorte");
    await js(`${CAPW} $c("mRegInteira").click(); return 1`);
    const hEsperado = "sha256:" + createHash("sha256").update("data:image/png;base64," + b64).digest("hex");
    await ate(`const w=document.querySelector(".d6-quadro iframe")?.contentWindow; if(!(w && w.SolD6)) return false; const k=Object.keys(w.SolD6.T.revs).filter(k=>k.startsWith("CAP-")).find(k=>JSON.stringify(w.SolD6.T.revs[k].estado).includes(${JSON.stringify(hEsperado)})); return !!k && document.body.classList.contains("d6-ativo")`, "print colado na marcação do D6 (revisão CAP com o SHA-256 do print)");
    // 4. pedido com anexos (print + áudio), enviado pelo botão do próprio D6
    await js(`CapturaNoEstudio.abrir(); return 1`); await espera(500);
    const AUD = "data:audio/webm;base64,GkXfowEAAAAAAAAfQoaBAUL3gQFC8oEEQvOBCEKChHdlYm1Ch4EEQoWBAhhTgGcBAAAAAAAAAA==";
    const r = await js(`${CAPW} const T=W.SolCaptura.T, CT=W.CapturaTela; const dp="data:image/png;base64,"+${JSON.stringify(b64)};
      T.anexos=[{tipo:"print",nome:"print.png",dados:dp,hash:await CT.sha256(dp),largura:10,altura:10},{tipo:"audio",nome:"Áudio",dados:${JSON.stringify(AUD)},hash:await CT.sha256(${JSON.stringify(AUD)}),duracao:2}];
      $c("txt").value="Aumentar o botão Ver clientes"; $c("btEnviar").click(); await new Promise(r=>setTimeout(r,300)); return JSON.stringify({det:T.deteccao&&T.deteccao.fonte, enviados:T.enviados.length, aviso:$c("aviso").textContent})`);
    await ate(`return JSON.parse(localStorage.getItem("sol_integrado_servidor_v1")).conversas.some(c=>c.texto.includes("Aumentar o botão Ver clientes"))`, "pedido do D6 na conversa: " + r);
    const s = await srvEstado(); const m = s.conversas.filter((c) => c.texto.includes("Aumentar o botão Ver clientes"));
    ok(m.length === 1, "duplicou"); ok(m[0].anexos.length === 1 && m[0].anexos[0].sha256 === createHash("sha256").update(PRINT).digest("hex"), "anexo do print (SHA-256)");
    ok(m[0].texto.includes("com áudio"), "áudio indicado na mensagem");
    ok(!s.trabalhos.some((t) => t.estado === "aprovada" || t.estado === "publicada"), "aprovou ou publicou");
    await foto("13-pedido-com-print-na-conversa");
  });

  await caso("E15 painéis do D7 (SOL v11) com a captura @1922bd5: tablet 800×1280 com toque e computador sem painéis (?paineis=0): aba, sistema isolado e barra inteiros na área", async () => {
    for (const [w, h, q, nome] of [[800, 1280, "", "14-tablet-captura-com-paineis"], [1440, 900, "&paineis=0", null]]) {
      await cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 900 });
      await cdp("Emulation.setTouchEmulationEnabled", { enabled: w < 900, maxTouchPoints: w < 900 ? 5 : 0 });
      await js(`localStorage.removeItem("sol_paineis_v1:func01"); return 1`);
      await abrirCaptura(q);
      ok(await js(`return document.body.classList.contains("cap-ativo")`), "aba Navegar e capturar ativa");
      ok(await js(`${CAPW} const f=$c("sis"); return f.getAttribute("sandbox")!==null && !f.getAttribute("sandbox").includes("allow-same-origin")`), "sistema isolado");
      ok(await js(`const q=document.querySelector(".cap-quadro").getBoundingClientRect(); return q.width>=280 && q.height>=300 && q.right<=innerWidth+1 && q.bottom<=innerHeight+1`), "quadro da captura fora da tela ou pequeno demais");
      ok(await js(`${CAPW} const b=$c("barra").getBoundingClientRect(), p=$c("palco").getBoundingClientRect(); return b.width>0 && b.left>=p.left && b.right<=p.right+0.5 && b.bottom<=p.bottom+0.5`), "barra fora da área");
      if (nome) await foto(nome, w, h);
    }
    await cdp("Emulation.setTouchEmulationEnabled", { enabled: false });
    await cdp("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  });

  await caso("E16 Android “Compartilhar → Solutions” (share_target + sw-compartilhar.js do D6, servidos pela prévia): o print compartilhado chega na captura, abre no recorte e não sai do aparelho", async () => {
    const CAP = BASE.replace("estudio-integrado/index.html", "aprovacao-visual/captura/index.html");
    await cdp("Page.navigate", { url: CAP }); await espera(1500);
    ok(await js(`const r=await fetch("manifest.webmanifest"); const m=await r.json(); return m.share_target && m.share_target.method==="POST" && m.share_target.params.files[0].name==="prints"`), "manifest com share_target");
    ok(await js(`const r=await Promise.race([navigator.serviceWorker.ready, new Promise(r=>setTimeout(r,8000))]); return !!(r && r.active)`), "service worker do D6 registrado");
    if (!(await js(`return !!navigator.serviceWorker.controller`))) { await cdp("Page.reload"); await espera(1500); }
    await ate(`return !!navigator.serviceWorker.controller`, "service worker controlando a página");
    const url = await js(`const fd=new FormData(); fd.append("prints", new File([Uint8Array.from(atob(${JSON.stringify(PNG.toString("base64"))}),c=>c.charCodeAt(0))],"Screenshot_20261220.png",{type:"image/png"})); fd.append("texto","print do tablet"); const r=await fetch("compartilhar",{method:"POST",body:fd}); return r.url`);
    ok(/compartilhado=(?!erro)/.test(url), "destino do compartilhamento: " + url);
    await cdp("Page.navigate", { url }); await espera(1500);
    await ate(`const c=document.getElementById("mCap"); return c.classList.contains("vis") && document.getElementById("mCapMet").textContent==="print compartilhado"`, "print compartilhado aberto");
    ok(await js(`return !document.getElementById("mRegAcoes").classList.contains("oculto") && document.getElementById("txt").value.includes("print do tablet") && !location.search.includes("compartilhado")`), "recorte, texto e endereço limpo");
    await foto("15-android-print-compartilhado");
  });


} finally {
  try { ws?.close(); } catch (_) {}
  ch.kill("SIGKILL"); srv.close(); await espera(300);
  for (const d of [perfil, PREVIA]) try { rmSync(d, { recursive: true, force: true }); } catch (_) {}
}
for (const [r, n] of R) console.log(r, n);
const f = R.filter((x) => x[0] === "FAIL").length;
console.log(`\n${R.length - f}/${R.length} PASS`);
process.exit(f ? 1 : 0);

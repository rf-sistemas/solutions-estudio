// D6 · Demanda nº 20, etapa 7 — PRÉVIA de produtividade na marcação, no Chrome de verdade (headless, protocolo DevTools, sem dependências).
// Uso: node aprovacao-visual/teste/produtividade-e2e.mjs [caminho do chrome] [--imagens]
// Mouse, caneta (pointerType "pen", com pressão e pairando) e toque (1, 2 e 3 dedos; contato largo = palma) reais do Chrome.
// Dados fictícios da marcação (dados-ficticios.js). Nada é enviado.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, "../..");
const args = process.argv.slice(2);
const IMAGENS = args.includes("--imagens");
const CHROME = args.find((a) => !a.startsWith("--")) || process.env.CHROME || "google-chrome";
const DIR_IMG = resolve(AQUI, "../imagens");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = createServer((q, r) => {
  const p = new URL(q.url, "http://x").pathname;
  if (p === "/__relatorio.html") { r.writeHead(200, { "content-type": TIPOS[".html"] }); return r.end(globalThis.__rel || "vazio"); }
  const cam = resolve(RAIZ, "." + decodeURIComponent(p));
  if (!cam.startsWith(RAIZ) || !existsSync(cam) || statSync(cam).isDirectory()) { r.writeHead(404); return r.end("não achei"); }
  r.writeHead(200, { "content-type": TIPOS[extname(cam)] || "application/octet-stream" }); r.end(readFileSync(cam));
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const BASE = `http://127.0.0.1:${srv.address().port}/aprovacao-visual/prototipo/index.html`;

const perfil = mkdtempSync(join(tmpdir(), "d6prod-"));
const porta = 9500 + Math.floor(Math.random() * 400);
const ch = spawn(CHROME, ["--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", `--remote-debugging-port=${porta}`, `--user-data-dir=${perfil}`, "--window-size=1440,900", "about:blank"], { stdio: "ignore" });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pend = new Map(); const erros = [];
for (let i = 0; i < 80; i++) { try { const l = await (await fetch(`http://127.0.0.1:${porta}/json`)).json(); const p = l.find((x) => x.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (_) {} await espera(150); }
await new Promise((r) => (ws.onopen = r));
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
  if (d.method === "Runtime.exceptionThrown") erros.push(d.params.exceptionDetails?.exception?.description || "exceção");
  if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") erros.push(d.params.args?.map((a) => a.value).join(" ")); };
const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; pend.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
await cdp("Runtime.enable"); await cdp("Page.enable");
async function js(expr) { const r = await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || "erro no JS"); return r.result?.result?.value; }
async function aguardar(expr, ms = 10000) { for (let t = 0; t < ms; t += 100) { try { if (await js(expr)) return true; } catch (_) {} await espera(100); } throw new Error("tempo esgotado: " + expr.slice(0, 100)); }
const ok = (c, m) => { if (!c) throw new Error(m); };
const R = []; const caso = async (nome, fn) => { try { await fn(); R.push(["PASS", nome]); } catch (e) { R.push(["FAIL", nome + " — " + e.message]); } };
async function foto(nome) { if (!IMAGENS) return; const r = await cdp("Page.captureScreenshot", { format: "png" }); mkdirSync(DIR_IMG, { recursive: true }); writeFileSync(join(DIR_IMG, nome), Buffer.from(r.result.data, "base64")); }
async function tela(w, h, mobile = false) { await cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile }); await cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile, maxTouchPoints: 10 }); await espera(300); }
async function abrir(extra = "") { await cdp("Page.navigate", { url: BASE + extra }); await aguardar("!!(window.SolD6 && SolD6.pronto && SolD6.visores().every(v=>v.ajustado))", 15000); await espera(300); }
const S = (expr) => js(`(()=>{const T=SolD6.T, r=SolD6.r(), s=r.estado, P=window.SolProdutividade; const v=SolD6.visores()[T.visorAtivo]||SolD6.visores()[0]; return ${expr}})()`);
const pt = (fx, fy) => S(`(()=>{const b=v.cv.getBoundingClientRect(); return [b.left+b.width*${fx}, b.top+b.height*${fy}]})()`);
async function mouse(type, [x, y], extra = {}) { await cdp("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" && extra.buttons === 0 ? "none" : "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, ...extra }); }
async function traco(a, b, extra = {}, passos = 8) { await mouse("mousePressed", a, extra); for (let k = 1; k <= passos; k++) await mouse("mouseMoved", [a[0] + (b[0] - a[0]) * k / passos, a[1] + (b[1] - a[1]) * k / passos], extra); await mouse("mouseReleased", b, extra); await espera(80); }
const caneta = (a, b) => traco(a, b, { pointerType: "pen", force: 0.5 });
async function toque(type, pontos, raio = 4) { await cdp("Input.dispatchTouchEvent", { type, touchPoints: pontos.map(([x, y], i) => ({ x, y, id: i + 1, radiusX: raio, radiusY: raio, force: 1 })) }); }
async function tecla(key) { const code = /^[a-z]$/.test(key) ? "Key" + key.toUpperCase() : key; for (const type of ["keyDown", "keyUp"]) await cdp("Input.dispatchKeyEvent", { type, key, code, text: type === "keyDown" && key.length === 1 ? key : undefined, windowsVirtualKeyCode: key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0 }); await espera(120); }
const nObs = () => S("P.obsAtivas().length");
const vista = () => S("({...v.vista})");

try {
  await tela(1440, 900);
  await caso("P00 sem ?produtividade=1 a marcação aprovada fica como era (sem painel, sem camada nova)", async () => {
    await abrir("?novo=1");
    ok(!(await js(`!!document.getElementById("cardObs") || !!window.SolProdutividade || !!document.getElementById("btLupa")`)), "a prévia ligou sozinha");
  });

  await caso("P01 numeração automática: cada marcação ganha um número na tela e na lista (6)", async () => {
    await abrir("?novo=1&produtividade=1"); await aguardar("!!(window.SolProdutividade && SolProdutividade.pronto)");
    await js(`SolD6.T.marcando || document.getElementById("btMarcar").click(); true`);
    const n0 = await nObs();
    await caneta(await pt(0.30, 0.30), await pt(0.42, 0.36));
    await js(`document.querySelector('[data-ferr="retangulo"]').click(); true`); await traco(await pt(0.55, 0.50), await pt(0.70, 0.62));
    await js(`document.querySelector('[data-ferr="seta"]').click(); true`); await traco(await pt(0.20, 0.70), await pt(0.35, 0.60));
    ok(await nObs() === n0 + 3, `esperava ${n0 + 3} observações, veio ${await nObs()}`);
    ok(await js(`[...document.querySelectorAll("#listaObs [data-n]")].map(li=>+li.dataset.n).join()`) === Array.from({ length: n0 + 3 }, (_, i) => i + 1).join(), "lista fora de ordem");
    // o número está desenhado na tela, ao lado da marcação (pixel com a cor da marcação no centro do selo)
    const px = await S(`(()=>{const o=P.obsAtivas().at(-2), z=v.vista.z, rr=11, x=Math.max(rr+2, v.vista.x+o.caixa.x0*z-4), y=Math.max(rr+2, v.vista.y+o.caixa.y0*z-4), d=v.dpr||1; const c=v.ctx.getImageData(Math.round((x-6)*d), Math.round(y*d),1,1).data; return [c[0],c[1],c[2], o.cor]})()`);
    const cor = px[3].match(/[0-9a-f]{2}/gi).map((h) => parseInt(h, 16));
    ok(Math.abs(px[0] - cor[0]) + Math.abs(px[1] - cor[1]) + Math.abs(px[2] - cor[2]) < 40, "selo numerado não aparece na tela: " + JSON.stringify(px));
    await foto("27-produtividade-observacoes.png");
  });

  await caso("P02 comentário e áudio presos a uma marcação (7): pela tela e pela API; ficam no histórico e voltam ao recarregar", async () => {
    const n = await nObs();
    await js(`document.querySelector('#listaObs [data-n="${n - 1}"] [data-anotar]').click(); true`);
    await aguardar(`!!document.getElementById("anTxt")`);
    await js(`document.getElementById("anTxt").value="Botão menor e alinhado à direita <b>teste</b>"; document.getElementById("anSalvar").click(); true`);
    await aguardar(`!document.getElementById("anTxt")`, 3000);
    const audio = "data:audio/webm;base64," + readFileSync(join(AQUI, "amostras/chrome-mediarecorder.webm")).toString("base64");   // áudio real (E7-3)
    ok(await js(`(async()=>SolProdutividade.anotar(${n}, { texto: "Trocar o ícone", audio: { dados: ${JSON.stringify(audio)}, hash: await IntegridadeAnexosD6.hashD6(${JSON.stringify(audio)}), duracao: 2.5 } }))()`), "anotação pela API recusada");
    const an = await S(`P.obsAtivas().map(o=>o.anotacoes.length)`);
    ok(an.at(-2) === 1 && an.at(-1) === 1, "anotações por marcação: " + an);
    ok(await S(`s.registro.filter(e=>e.tipo==="anotou_marcacao").length===2 && r.conferirCadeia().ok`), "não entrou no histórico íntegro");
    ok(await js(`document.querySelectorAll("#listaObs audio").length>=1 && document.querySelector('#listaObs [data-n="${n - 1}"]').textContent.includes("<b>teste</b>")`), "lista não mostra (ou não escapa) o comentário/áudio");
    await abrir("?produtividade=1"); await aguardar("!!(window.SolProdutividade && SolProdutividade.pronto)");
    ok(await S(`P.obsAtivas().filter(o=>o.anotacoes.length).length`) === 2, "anotações sumiram ao recarregar");
    ok(await S(`(()=>{try{r.anotarMarcacao("carla", v.vid, P.obsAtivas()[0].marcacao, {texto:"x"}); return false}catch(e){return e.codigo===403}})()`), "pessoa de leitura conseguiu anotar");
    ok(await S(`(()=>{try{r.anotarMarcacao(T.eu, v.vid, "F-9999", {texto:"x"}); return false}catch(e){return e.codigo===404}})()`), "anotou marcação inexistente");
  });

  await caso("P03 navegar entre observações numeradas (8): N, B, ◀ ▶; enquadra a marcação; dá a volta", async () => {
    await js(`document.activeElement && document.activeElement.blur(); true`);
    const n = await nObs();
    await tecla("n"); ok(await S("P.st.foco") === 1, "N não foi para a 1");
    const c = await S(`(()=>{const o=P.obsAtivas()[0], z=v.vista.z; return [v.vista.x+(o.caixa.x0+o.caixa.x1)/2*z - v.w/2, v.vista.y+(o.caixa.y0+o.caixa.y1)/2*z - v.h/2]})()`);
    ok(Math.abs(c[0]) < 2 && Math.abs(c[1]) < 2, "observação não ficou no centro: " + c);
    for (let i = 1; i < n; i++) await tecla("n");
    ok(await S("P.st.foco") === n, "não chegou na última");
    await tecla("n"); ok(await S("P.st.foco") === 1, "não deu a volta");
    await tecla("b"); ok(await S("P.st.foco") === n, "B não voltou para a última");
    await js(`document.getElementById("obsAnt").click(); true`); ok(await S("P.st.foco") === n - 1, "◀ não funcionou");
    ok(await js(`document.querySelector("#listaObs li.foco")?.dataset.n`) === String(n - 1), "lista não marca a observação em foco");
    ok((await js(`document.getElementById("obsPos").textContent`)).startsWith(`${n - 1} de ${n}`), "posição não aparece");
  });

  await caso("P04 numeração refeita ao desfazer/apagar, sem perder o comentário (preso ao id, não ao número)", async () => {
    const n = await nObs(), idAnot = await S(`P.obsAtivas().at(-2).marcacao`);
    await js(`document.getElementById("btDesf").click(); true`); await espera(150);
    ok(await nObs() === n - 1, "desfazer não tirou a última");
    ok(await S(`P.obsAtivas().find(o=>o.marcacao===${JSON.stringify(idAnot)}).anotacoes.length===1`), "comentário da penúltima sumiu");
    await js(`document.getElementById("btRef").click(); true`); await espera(150);
    ok(await nObs() === n && await S(`P.obsAtivas().at(-1).anotacoes.length===1`), "refazer não trouxe a marcação com o áudio");
    const primeiro = await S(`P.obsAtivas()[0].marcacao`);
    await S(`(SolD6.tic(), r.apagar(T.eu, v.vid, [${JSON.stringify(primeiro)}]), SolD6.depois(), true)`); await espera(150);
    ok(await S(`P.obsAtivas().find(o=>o.marcacao===${JSON.stringify(idAnot)}).n`) === n - 2, "a numeração não foi refeita");
  });

  await caso("P05 atalhos personalizáveis (3): troca, conflito e tecla reservada recusados, tecla antiga deixa de valer, guardado por pessoa", async () => {
    await js(`document.getElementById("btAtalhos").click(); true`); await aguardar(`!!document.getElementById("atSalvar")`);
    await foto("29-produtividade-atalhos.png");
    const por = (ac, v) => js(`(()=>{const i=document.querySelector('[data-ac="${ac}"]'); i.value="${v}"; i.dispatchEvent(new Event("input")); return document.getElementById("atSalvar").disabled})()`);
    ok(await por("caneta", "k") === false, "K livre foi recusada");
    ok(await por("seta", "k") === true && (await js(`document.getElementById("errosAt").textContent`)).includes("Caneta"), "conflito não apareceu");
    ok(await por("seta", "m") === true && (await js(`document.getElementById("errosAt").textContent`)).includes("já é usada"), "tecla reservada aceita");
    ok(await por("seta", "j") === false, "J recusada");
    await js(`document.getElementById("atSalvar").click(); true`); await espera(150);
    await tecla("r"); ok(await S("T.ferr") === "retangulo", "R (sem mudança) parou");
    await tecla("k"); ok(await S("T.ferr") === "caneta", "K não escolheu a caneta");
    await tecla("r"); await tecla("p"); ok(await S("T.ferr") === "retangulo", "P (antiga) ainda escolhe a caneta");
    await tecla("j"); ok(await S("T.ferr") === "seta", "J não escolheu a seta");
    ok(await js(`document.querySelector('[data-ferr="caneta"]').title.endsWith("(K)")`), "dica do botão não mudou");
    ok(await js(`JSON.parse(localStorage.getItem("sol-d6-atalhos-v1:"+SolD6.T.eu)).caneta==="k"`), "não ficou guardado por pessoa");
    await js(`document.getElementById("btAtalhos").click(); true`); await aguardar(`!!document.getElementById("atPadrao")`);
    await js(`document.getElementById("atPadrao").click(); document.getElementById("atSalvar").click(); true`); await espera(100);
    await tecla("p"); ok(await S("T.ferr") === "caneta", "voltar ao padrão não funcionou");
  });

  await caso("P06 lupa de precisão (5): L liga; acompanha a S Pen pairando; mostra a região ampliada; L desliga", async () => {
    await tecla("l"); ok(await S("P.st.lupa"), "L não ligou a lupa");
    // na borda da 1ª observação (o traço da marcação em cima da tela): a lupa tem de mostrar o traço e a tela por baixo
    const p = await S(`(()=>{const o=P.obsAtivas()[0], b=v.cv.getBoundingClientRect(), z=v.vista.z; return [b.left+v.vista.x+o.caixa.x0*z, b.top+v.vista.y+(o.caixa.y0+o.caixa.y1)/2*z]})()`);
    await mouse("mouseMoved", p, { pointerType: "pen", buttons: 0 }); await mouse("mouseMoved", [p[0] + 3, p[1] + 2], { pointerType: "pen", buttons: 0 }); await espera(120);
    const l = await js(`(()=>{const l=document.getElementById("lupaD6"), b=l.getBoundingClientRect(), g=l.getContext("2d").getImageData(0,0,l.width,l.height).data; let cores=new Set(); for(let i=0;i<g.length;i+=400) cores.add(g[i]+","+g[i+1]+","+g[i+2]); return {vis:getComputedStyle(l).display!=="none", x:b.left, y:b.top, w:b.width, cores:cores.size, origem:l.dataset.origem}})()`);
    ok(l.vis && l.w === 160, "lupa não apareceu");
    ok(l.x + l.w < p[0] + 3 && l.y + l.w < p[1] + 2, "a lupa cobre o ponto (deveria ficar acima e à esquerda)");
    ok(l.cores > 2, "lupa vazia: " + JSON.stringify(l) + " ponto " + p + " " + JSON.stringify(await S(`({b:v.cv.getBoundingClientRect(), w:v.cv.width, ponto:P.st.ponto, px:[...v.ctx.getImageData(${Math.round(p[0])}-v.cv.getBoundingClientRect().left, ${Math.round(p[1])}-v.cv.getBoundingClientRect().top,1,1).data]})`)));
    await foto("28-produtividade-lupa.png");
    await tecla("l"); ok(!(await S("P.st.lupa")) && await js(`getComputedStyle(document.getElementById("lupaD6")).display==="none"`), "L não desligou");
  });

  await tela(1280, 800, true);   // Galaxy Tab deitado, toque
  await abrir("?produtividade=1"); await aguardar("!!(window.SolProdutividade && SolProdutividade.pronto)");
  await js(`SolD6.T.marcando || document.getElementById("btMarcar").click(); true`);

  await caso("P07 desfazer com 2 dedos e refazer com 3 dedos (4); número de passos nos botões", async () => {
    await js(`SolD6.T.dedoDesenha=true; true`);
    const a = await pt(0.3, 0.4);
    await toque("touchStart", [a]); for (let k = 1; k <= 6; k++) await toque("touchMove", [[a[0] + k * 15, a[1] + k * 6]]); await toque("touchEnd", []); await espera(150);
    const n = await nObs(), d0 = await js(`+document.getElementById("btDesf").dataset.n`);
    ok(d0 >= 1, "contador do desfazer não aparece");
    const p1 = await pt(0.6, 0.5), p2 = await pt(0.66, 0.52);
    await toque("touchStart", [p1, p2]); await espera(60); await toque("touchEnd", []); await espera(200);
    ok(await nObs() === n - 1, "2 dedos não desfez");
    ok(await js(`+document.getElementById("btRef").dataset.n`) >= 1, "contador do refazer não aparece");
    const p3 = await pt(0.7, 0.55);
    await toque("touchStart", [p1, p2, p3]); await espera(60); await toque("touchEnd", []); await espera(200);
    ok(await nObs() === n, "3 dedos não refez");
    const z0 = (await vista()).z;
    await toque("touchStart", [p1, p2]); for (let k = 1; k <= 6; k++) await toque("touchMove", [[p1[0] - k * 12, p1[1]], [p2[0] + k * 12, p2[1]]]); await toque("touchEnd", []); await espera(200);
    ok((await vista()).z > z0 * 1.1 && await nObs() === n, "pinça (1) parou de ampliar ou virou desfazer");
  });

  await caso("P08 palma com S Pen (2): mão encostada durante e logo depois da caneta não move nem risca; contato largo é palma; a caneta ganha da palma que chegou antes", async () => {
    await caneta(await pt(0.2, 0.2), await pt(0.25, 0.25));   // a S Pen aparece: o dedo passa a mover
    const n0 = await nObs(), v0 = await vista();
    // (a) caneta encostada + palma arrastando ao mesmo tempo
    const a = await pt(0.4, 0.4), b = await pt(0.5, 0.45), mao = await pt(0.7, 0.8);
    await mouse("mousePressed", a, { pointerType: "pen", force: 0.5 });
    await toque("touchStart", [mao], 6); for (let k = 1; k <= 5; k++) { await mouse("mouseMoved", [a[0] + (b[0] - a[0]) * k / 5, a[1] + (b[1] - a[1]) * k / 5], { pointerType: "pen", force: 0.5 }); await toque("touchMove", [[mao[0] - k * 20, mao[1] - k * 10]], 6); }
    await mouse("mouseReleased", b, { pointerType: "pen" }); await toque("touchEnd", [], 6); await espera(150);
    let v1 = await vista(); ok(await nObs() === n0 + 1, "o traço da caneta não ficou"); ok(Math.abs(v1.x - v0.x) < 1 && Math.abs(v1.y - v0.y) < 1, "a palma moveu a tela durante a caneta");
    // (b) logo depois da caneta (< 600 ms), dedo arrastando não move
    await toque("touchStart", [mao]); for (let k = 1; k <= 5; k++) await toque("touchMove", [[mao[0] - k * 20, mao[1]]]); await toque("touchEnd", []); await espera(100);
    v1 = await vista(); ok(Math.abs(v1.x - v0.x) < 1, "toque logo depois da caneta moveu a tela");
    await espera(700);
    // (c) contato largo (lado da mão, 50 px) não move
    await toque("touchStart", [mao], 25); for (let k = 1; k <= 5; k++) await toque("touchMove", [[mao[0] - k * 20, mao[1]]], 25); await toque("touchEnd", [], 25); await espera(100);
    v1 = await vista(); ok(Math.abs(v1.x - v0.x) < 1, "contato largo moveu a tela");
    // (d) dedo normal, longe da caneta: move (como já era)
    await toque("touchStart", [mao]); for (let k = 1; k <= 5; k++) await toque("touchMove", [[mao[0] - k * 20, mao[1]]]); await toque("touchEnd", []); await espera(100);
    v1 = await vista(); ok(v1.x < v0.x - 50, "dedo não move mais a tela");
    await espera(700);
    // (e) a palma chega ANTES e começa a mover; a caneta encosta: a tela volta e a caneta desenha
    const v2 = await vista(), n2 = await nObs();
    await toque("touchStart", [mao], 6); for (let k = 1; k <= 3; k++) await toque("touchMove", [[mao[0] - k * 15, mao[1]]], 6);
    await caneta(await pt(0.3, 0.6), await pt(0.38, 0.66)); await toque("touchEnd", [], 6); await espera(150);
    const v3 = await vista(); ok(await nObs() === n2 + 1, "a caneta não desenhou com a palma já encostada");
    ok(Math.abs(v3.x - v2.x) < 1, "a tela ficou deslocada pela palma");
    ok(await S("P.st.palmas") >= 3, "palmas não contadas");
  });

  await caso("P09 relatório visual consolidado (9): todas as versões, observações numeradas com recorte, comentários, áudio, hashes e decisões", async () => {
    await tela(1440, 900);
    const html = await js(`SolProdutividade.relatorio({baixar:false})`);
    ok(html && html.startsWith("<!DOCTYPE html>"), "relatório não gerado");
    const nObsTot = await S(`s.versoes.reduce((t,x)=>t+r.observacoes(x.id).length,0)`);
    ok((html.match(/class="obs"/g) || []).length === nObsTot, "faltam observações no relatório");
    ok((html.match(/class="rec" src="data:image\/png/g) || []).length === nObsTot, "faltam recortes");
    ok((html.match(/class="tela" src="data:image\/png/g) || []).length === await S("s.versoes.length"), "faltam telas marcadas");
    ok(html.includes("<audio controls") && html.includes("Trocar o ícone") && html.includes("&lt;b&gt;teste&lt;/b&gt;") && !/<script/i.test(html), "comentários/áudio ou escape");
    ok(html.includes(await S("s.versoes[0].hash")) && html.includes("publicacao_autorizada: false"), "hash ou trava de publicação");
    globalThis.__rel = html;
    if (IMAGENS) { await cdp("Page.navigate", { url: BASE.replace(/aprovacao-visual.*$/, "__relatorio.html") }); await espera(900);
      await cdp("Runtime.evaluate", { expression: `(() => { const a = document.querySelector(".obs"); if (a) a.closest(".ver").scrollIntoView(); })()` }); await espera(300);
      await foto("30-produtividade-relatorio.png"); }
  });

  await caso("P10 tablet e notebook: painel de observações sem texto cortado (1280×800 e 1366×768) e alvos de toque ≥ 44 px", async () => {
    for (const [w, h, m] of [[1280, 800, true], [1366, 768, false]]) {
      await tela(w, h, m); await abrir("?produtividade=1"); await aguardar("!!(window.SolProdutividade && SolProdutividade.pronto)");
      const cortes = await js(`[...document.querySelectorAll("#cardObs *")].filter(el=>{const r=el.getBoundingClientRect(); return r.width && (r.right>innerWidth+1 || (getComputedStyle(el).overflowX!=="visible" && el.scrollWidth>el.clientWidth+1))}).length`);
      ok(cortes === 0, `${w}×${h}: ${cortes} elemento(s) cortado(s)`);
      if (m) { const alvos = await js(`[...document.querySelectorAll("#cardObs .obsnav .bt, #btLupa, #btAtalhos")].map(b=>Math.min(b.getBoundingClientRect().width,b.getBoundingClientRect().height))`); ok(alvos.every((a) => a >= 44), "alvos pequenos: " + alvos); }
    }
  });
  await caso("E99 nenhum erro de JavaScript em toda a execução", async () => { ok(!erros.length, erros.join(" | ")); });
} finally {
  ch.kill(); srv.close(); await new Promise((r) => { ch.once("exit", r); setTimeout(r, 3000); }); try { rmSync(perfil, { recursive: true, force: true }); } catch (_) {}
}
for (const [s, n] of R) console.log(`${s} ${n}`);
const pass = R.filter((x) => x[0] === "PASS").length;
console.log(`\n${pass}/${R.length} PASS`);
process.exit(pass === R.length ? 0 : 1);

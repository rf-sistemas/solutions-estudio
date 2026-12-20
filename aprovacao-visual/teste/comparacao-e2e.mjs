// Teste de ponta a ponta da etapa 5 (comparação visual de versões) no Chrome headless, protocolo DevTools, sem dependências.
// Uso: node aprovacao-visual/teste/comparacao-e2e.mjs [caminho do chrome] [--imagens]
// Serve a pasta do repositório por http local (127.0.0.1) só durante o teste. Não acessa a internet.
// Mouse, caneta (pointerType "pen") e toque reais do Chrome. Telas fictícias com gabarito conhecido (comparacao/telas-ficticias.js).
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";
import { deflateSync } from "node:zlib";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, "../..");
const args = process.argv.slice(2);
const IMAGENS = args.includes("--imagens");
const CHROME = args.find((a) => !a.startsWith("--")) || process.env.CHROME || "google-chrome";
const DIR_IMG = resolve(AQUI, "../imagens");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json" };
const srv = createServer((q, r) => {
  const cam = resolve(RAIZ, "." + decodeURIComponent(new URL(q.url, "http://x").pathname));
  if (!cam.startsWith(RAIZ) || !existsSync(cam) || statSync(cam).isDirectory()) { r.writeHead(404); return r.end("não achei"); }
  r.writeHead(200, { "content-type": TIPOS[extname(cam)] || "application/octet-stream" }); r.end(readFileSync(cam));
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const URL_CMP = `http://127.0.0.1:${srv.address().port}/aprovacao-visual/comparacao/index.html`;
const { GABARITO } = await import(resolve(RAIZ, "aprovacao-visual/comparacao/telas-ficticias.js")).then((m) => m.default || m);

const perfil = mkdtempSync(join(tmpdir(), "d6cmp-"));
const porta = 9800 + Math.floor(Math.random() * 400);
const ch = spawn(CHROME, ["--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", `--remote-debugging-port=${porta}`, `--user-data-dir=${perfil}`, "--window-size=1440,900", "about:blank"], { stdio: "ignore" });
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
async function aguardar(expr, ms = 8000) { for (let t = 0; t < ms; t += 100) { try { if (await js(expr)) return true; } catch (_) {} await espera(100); } throw new Error("tempo esgotado: " + expr.slice(0, 90)); }
const ok = (c, m) => { if (!c) throw new Error(m); };
const R = []; const caso = async (nome, fn) => { try { await fn(); R.push(["PASS", nome]); } catch (e) { R.push(["FAIL", nome + " — " + e.message]); } };
async function foto(nome) { if (!IMAGENS) return; const r = await cdp("Page.captureScreenshot", { format: "png" }); mkdirSync(DIR_IMG, { recursive: true }); writeFileSync(join(DIR_IMG, nome), Buffer.from(r.result.data, "base64")); }
async function tela(w, h, mobile = false) { await cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile }); await cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile, maxTouchPoints: 10 }); await espera(250); }
async function abrir() { await cdp("Page.navigate", { url: URL_CMP }); await espera(300); await aguardar("!!(window.SolComparacao && SolComparacao.pronto)", 15000); await espera(200); }
const S = (expr) => js(`(()=>{const T=SolComparacao; return ${expr}})()`);
// ponto da imagem → ponto da página
const pt = (x, y) => js(`(()=>{const T=SolComparacao, r=document.getElementById("palco").getBoundingClientRect(), p=T.paraTela(${x},${y}); return [r.left+p[0], r.top+p[1]]})()`);
const divisoria = () => js(`(()=>{const r=document.getElementById("palco").getBoundingClientRect(); return [r.left+SolComparacao.divTela(), r.top+r.height/2]})()`);
async function mouse(tipo, [x, y], extra = {}) { await cdp("Input.dispatchMouseEvent", { type: tipo, x, y, button: "left", buttons: tipo === "mouseReleased" ? 0 : 1, clickCount: 1, ...extra }); }
async function arrastar(a, b, extra = {}, passos = 10) { await mouse("mouseMoved", a, { ...extra, buttons: 0 }); await mouse("mousePressed", a, extra); for (let k = 1; k <= passos; k++) await mouse("mouseMoved", [a[0] + (b[0] - a[0]) * k / passos, a[1] + (b[1] - a[1]) * k / passos], extra); await mouse("mouseReleased", b, extra); await espera(120); }
async function toqueArrastar(a, b, passos = 10) { await cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: a[0], y: a[1], id: 1 }] }); for (let k = 1; k <= passos; k++) await cdp("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: a[0] + (b[0] - a[0]) * k / passos, y: a[1] + (b[1] - a[1]) * k / passos, id: 1 }] }); await cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await espera(150); }
const clicar = (sel) => js(`(()=>{const b=document.querySelector(${JSON.stringify(sel)}); if(!b) throw new Error("não achei ${sel.replace(/"/g, "'")}"); if(b.disabled) throw new Error("desabilitado ${sel.replace(/"/g, "'")}"); b.click(); return true})()`);
const alts = () => S(`T.cmp.rodada().alteracoes.map(a=>({id:a.id,tipo:a.tipo,caixa:a.caixa,antes:a.antes,depois:a.depois,d:a.deslocamento,estado:a.estado,herdada:a.herdada}))`);
const sobre = (c, [x, y, w, h]) => { const iw = Math.min(c.x + c.w, x + w) - Math.max(c.x, x), ih = Math.min(c.y + c.h, y + h) - Math.max(c.y, y); return iw > 0 && ih > 0 ? (iw * ih) / Math.min(c.w * c.h, w * h) : 0; };
// PNG fictício simples (para importar)
function png(W, H, pinta) {
  const linhas = []; for (let y = 0; y < H; y++) { const l = [0]; for (let x = 0; x < W; x++) l.push(...pinta(x, y)); linhas.push(Buffer.from(l)); }
  const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const v of b) x = t[(x ^ v) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const bloco = (tp, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(tp), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco("IHDR", ihdr), bloco("IDAT", deflateSync(Buffer.concat(linhas))), bloco("IEND", Buffer.alloc(0))]);
}
const PNG_A = join(perfil, "antes.png"), PNG_B = join(perfil, "depois.png");
writeFileSync(PNG_A, png(120, 80, (x, y) => (x >= 10 && x < 50 && y >= 10 && y < 30 ? [47, 107, 255] : [255, 255, 255])));
writeFileSync(PNG_B, png(120, 80, (x, y) => (x >= 10 && x < 50 && y >= 10 && y < 30 ? [17, 137, 75] : x >= 70 && x < 110 && y >= 50 && y < 70 ? [20, 20, 20] : [255, 255, 255])));
async function porArquivo(sel, arq) { const d = await cdp("DOM.getDocument", { depth: 1 }); const n = await cdp("DOM.querySelector", { nodeId: d.result.root.nodeId, selector: sel }); await cdp("DOM.setFileInputFiles", { nodeId: n.result.nodeId, files: [arq] }); }

try {
  await ligarCdp(); await cdp("Runtime.enable"); await cdp("Page.enable"); await cdp("DOM.enable");
  await abrir(); await js("localStorage.clear(); true"); await abrir();

  await caso("E01 detecta sozinho as 5 alterações do gabarito: removido, adicionado, alterado (×2) e deslocado (com dx/dy)", async () => {
    const a = await alts(), g = GABARITO["atual→proposta1"];
    ok(a.length === g.length, `esperava ${g.length}, veio ${a.length}: ` + JSON.stringify(a.map((x) => x.tipo)));
    for (const e of g) ok(a.some((x) => x.tipo === e.tipo && sobre(x.tipo === "deslocado" ? x.antes : x.caixa, e.perto) > 0.6), `não achei ${e.tipo} (${e.o_que})`);
    const d = a.find((x) => x.tipo === "deslocado"); ok(d.d.dx === 252 - 990 && d.d.dy === 560 - 170, "deslocamento: " + JSON.stringify(d.d));
    ok(sobre(d.depois, [252, 560, 258, 150]) > 0.9, "posição nova do cartão");
    ok((await js(`document.querySelectorAll(".alt").length`)) === 5, "painel não listou as 5");
    ok(await js(`[...document.querySelectorAll(".alt .mini img")].every(i=>i.src.startsWith("data:image/png"))`), "recortes antes/depois");
    await foto("22-comparacao-divisoria.png");
  });
  await caso("E02 divisória deslizante com o mouse e com as setas do teclado", async () => {
    const d0 = await S("T.divF"); ok(Math.abs(d0 - 0.5) < 1e-6, "começa no meio");
    const p = await divisoria(); await arrastar(p, [p[0] - 200, p[1]]);
    const d1 = await S("T.divF"); ok(d1 < 0.35 && d1 > 0.1, "não arrastou: " + d1);
    await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 }); await cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
    ok(Math.abs((await S("T.divF")) - (d1 + 0.02)) < 1e-6, "seta não moveu 2%");
    // os pixels mudam de lado: à esquerda da divisória, o banner da atual; à direita, a proposta
    await S("(T.divF=0.9, T.desenhar(), true)"); await espera(80);
    const cor = await js(`(async()=>{await new Promise(r=>requestAnimationFrame(r)); const T=SolComparacao, c=document.getElementById("cv"), g=c.getContext("2d"), p=T.paraTela(600,180), d=devicePixelRatio; return [...g.getImageData(Math.round(p[0]*d),Math.round(p[1]*d),1,1).data]})()`);
    ok(cor[0] > 240 && cor[1] > 230 && cor[2] < 210, "à esquerda deveria aparecer o banner amarelo da atual: " + cor);
    await S("(T.divF=0.1, T.desenhar(), true)"); await espera(80);
    const cor2 = await js(`(async()=>{await new Promise(r=>requestAnimationFrame(r)); const T=SolComparacao, c=document.getElementById("cv"), g=c.getContext("2d"), p=T.paraTela(600,180), d=devicePixelRatio; return [...g.getImageData(Math.round(p[0]*d),Math.round(p[1]*d),1,1).data]})()`);
    ok(!(cor2[0] > 240 && cor2[1] > 230 && cor2[2] < 210), "à direita (proposta) o banner não existe: " + cor2);
    await S("T.divF=0.5, true");
  });
  await caso("E03 divisória com a caneta (S Pen) e com o dedo", async () => {
    let p = await divisoria(); await arrastar(p, [p[0] + 150, p[1]], { pointerType: "pen", force: 0.5 });
    ok((await S("T.divF")) > 0.6, "caneta não arrastou: " + await S("T.divF"));
    await tela(1440, 900, true); const dPen = await S("T.divF"); p = await divisoria();
    await toqueArrastar([p[0] + 10, p[1] + 40], [p[0] - 250, p[1] + 40]); // logo depois da caneta: é a palma apoiada, não mexe
    ok(Math.abs((await S("T.divF")) - dPen) < 1e-9, "a palma mexeu na divisória: " + dPen + " → " + await S("T.divF"));
    await espera(2100); p = await divisoria(); // passado o tempo da palma (2 s), o dedo volta a valer
    await toqueArrastar([p[0] + 10, p[1] + 40], [p[0] - 250, p[1] + 40]); // dedo perto (não exatamente em cima)
    ok((await S("T.divF")) < 0.45, "dedo não arrastou: " + await S("T.divF"));
    await tela(1440, 900, false); await S("T.divF=0.5, true");
  });
  await caso("E04 decidir por alteração: aprovar, pedir ajuste (com o quê) e leitura não decide", async () => {
    const a = await alts(), novo = a.find((x) => x.tipo === "adicionado").id, conf = a.find((x) => x.tipo === "alterado" && x.caixa.y > 600).id;
    await clicar(`[data-ajustar="${novo}"]`); await aguardar(`!!document.getElementById("notaAjuste")`);
    await clicar(`[data-confirmar="${novo}"]`); await espera(150);
    ok((await alts()).find((x) => x.id === novo).estado === "pendente", "aceitou ajuste sem dizer o quê");
    ok(await js(`document.getElementById("aviso").className==="erro"`), "não avisou o erro");
    await js(`document.getElementById("notaAjuste").value="botão em contorno, cor da marca"; true`); await clicar(`[data-confirmar="${novo}"]`); await espera(150);
    await clicar(`[data-ajustar="${conf}"]`); await js(`document.getElementById("notaAjuste").value="manter o azul da marca"; true`); await clicar(`[data-confirmar="${conf}"]`); await espera(150);
    for (const x of a.filter((x) => x.id !== novo && x.id !== conf)) await clicar(`[data-aprovar="${x.id}"]`);
    const b = await alts(); ok(b.filter((x) => x.estado === "aprovada").length === 3 && b.filter((x) => x.estado === "ajuste").length === 2, JSON.stringify(b.map((x) => x.estado)));
    ok(/3 aprovada\(s\) · 2 ajuste\(s\) · 0 pendente/.test(await js(`document.getElementById("resumo").textContent`)), "resumo");
    await js(`(()=>{const s=document.getElementById("selPessoa"); s.value="carla"; s.dispatchEvent(new Event("change")); return true})()`);
    ok(await js(`[...document.querySelectorAll("[data-aprovar],[data-ajustar]")].every(b=>b.disabled)`), "leitura com botão de decidir ativo");
    await js(`(()=>{const s=document.getElementById("selPessoa"); s.value="ana"; s.dispatchEvent(new Event("change")); return true})()`);
    await foto("23-comparacao-decisoes.png");
  });
  await caso("E05 tocar numa alteração na tela seleciona e mostra no painel", async () => {
    const a = (await alts()).find((x) => x.tipo === "removido");
    await js(`SolComparacao.escolherModo("diferencas"); true`); await espera(200);
    const p = await pt(a.caixa.x + a.caixa.w / 2, a.caixa.y + a.caixa.h / 2); await mouse("mouseMoved", p, { buttons: 0 }); await mouse("mousePressed", p); await mouse("mouseReleased", p); await espera(200);
    ok((await S("T.sel")) === a.id, "não selecionou: " + await S("T.sel")); ok(await js(`document.querySelector('.alt.sel')?.dataset.alt`) === a.id, "card não destacado");
  });
  await caso("E06 comentário preso à região, desenhado com a S Pen; a palma apoiada não risca", async () => {
    await clicar('[data-ferr="comentar"]'); await S("T.z=0.5, T.ox=20, T.oy=20, true");
    const novo = (await alts()).find((x) => x.tipo === "adicionado");
    const a = await pt(novo.caixa.x - 10, novo.caixa.y - 10), b = await pt(novo.caixa.x + novo.caixa.w + 10, novo.caixa.y + novo.caixa.h + 10);
    await arrastar(a, b, { pointerType: "pen", force: 0.6 }); await aguardar(`document.getElementById("janComentario").classList.contains("vis")`);
    await js(`document.getElementById("jcTexto").value="No tablet este botão fica longe do polegar."; true`); await clicar("#jcSalvar"); await espera(150);
    const cms = await S("T.cmp.estado.comentarios"); ok(cms.length === 1 && cms[0].alteracao === novo.id && cms[0].rodada === 1, "comentário: " + JSON.stringify(cms));
    // palma logo depois da caneta: nada acontece
    await clicar('[data-ferr="comentar"]'); await tela(1440, 900, true);
    const c = await pt(100, 600), d = await pt(300, 700); await toqueArrastar(c, d);
    ok(!(await js(`document.getElementById("janComentario").classList.contains("vis")`)), "a palma abriu um comentário");
    await tela(1440, 900, false); await clicar('[data-ferr="mover"]');
    await clicar('[data-aba="comentarios"]'); ok((await js(`document.querySelectorAll(".cm").length`)) === 1, "aba comentários"); await clicar('[data-aba="alteracoes"]');
  });
  await caso("E07 apontar à mão uma alteração que não foi detectada e decidir nela", async () => {
    await clicar('[data-ferr="apontar"]'); await S("T.z=0.5, T.ox=20, T.oy=20, true");
    await arrastar(await pt(40, 330), await pt(200, 400)); await aguardar(`document.getElementById("janComentario").classList.contains("vis")`);
    await js(`document.getElementById("jcTexto").value="menu lateral: fonte mais clara"; true`); await clicar("#jcSalvar"); await espera(150);
    ok((await alts()).some((x) => x.id === "M1" && x.tipo === "apontada"), "não apontou"); await clicar('[data-aprovar="M1"]'); await espera(100);
    ok((await alts()).find((x) => x.id === "M1").estado === "aprovada", "não aprovou M1");
  });
  await caso("E08 histórico: a Proposta 2 vira rodada 2; ajustes conferidos e aprovações que não mudaram continuam", async () => {
    await clicar('[data-aba="historico"]'); await clicar("#btProxima"); await aguardar(`SolComparacao.cmp.rodada().n===2`);
    const r = await S(`T.cmp.rodada()`), por = (t) => r.alteracoes.filter((a) => a.tipo === t);
    ok(r.proposta.rotulo === "Proposta 2", "rodada 2 com a proposta errada");
    ok(r.correcoes.length === 2, "correções: " + JSON.stringify(r.correcoes));
    ok(r.correcoes.some((c) => c.situacao === "desfeita" && c.pedido === "manter o azul da marca"), "o Confirmar voltou ao azul = desfeita");
    ok(r.correcoes.some((c) => c.situacao === "corrigida_conferir" && /contorno/.test(c.pedido)), "o botão novo mudou = corrigida, conferir");
    ok(por("adicionado")[0].estado === "pendente", "o botão novo mudou: volta a pendente");
    for (const t of ["removido", "deslocado"]) ok(por(t)[0]?.estado === "aprovada" && por(t)[0].herdada?.rodada === 1, t + " deveria herdar a aprovação");
    ok(!r.alteracoes.some((a) => a.tipo === "alterado" && a.caixa.y > 600), "o Confirmar voltou a ser igual à atual");
    ok(await js(`document.querySelectorAll(".rod").length`) === 2 && await js(`document.querySelectorAll(".situ").length`) === 2, "histórico visual");
    ok(await js(`[...document.querySelectorAll(".cor img")].every(i=>i.src.startsWith("data:image/png"))`), "miniaturas das correções");
    ok(await js(`document.getElementById("selRodada").options.length`) === 2, "seletor de rodadas");
    // rodada 1 continua consultável, sem botões de decisão
    await js(`(()=>{const s=document.getElementById("selRodada"); s.value="1"; s.dispatchEvent(new Event("change")); return true})()`); await espera(200); await clicar('[data-aba="alteracoes"]');
    ok((await js(`document.querySelectorAll("[data-aprovar]").length`)) === 0 && /substituída/.test(await js(`document.getElementById("conteudo").textContent`)), "rodada antiga não deveria decidir");
    await js(`(()=>{const s=document.getElementById("selRodada"); s.value="2"; s.dispatchEvent(new Event("change")); return true})()`); await espera(200);
    await clicar('[data-aba="historico"]'); await foto("24-comparacao-historico.png"); await clicar('[data-aba="alteracoes"]');
  });
  await caso("E09 relatório antes e depois: gerado na tela, com recortes, decisões, comentários e histórico; nunca publica", async () => {
    const novo = (await alts()).find((x) => x.tipo === "adicionado"); await clicar(`[data-aprovar="${novo.id}"]`);
    await clicar("#btRelatorio"); await aguardar(`document.getElementById("janRelatorio").classList.contains("vis")`);
    await aguardar(`document.getElementById("relQuadro").contentDocument?.querySelectorAll("section").length>3`);
    const D = `document.getElementById("relQuadro").contentDocument`;
    const n = await S(`T.cmp.rodada().alteracoes.length`);
    ok((await js(`${D}.querySelectorAll("figure img").length`)) === 2 + 2 * n, "imagens: tela inteira + antes/depois de cada alteração");
    ok(/não autoriza publicação/.test(await js(`${D}.body.textContent`)), "aviso de publicação");
    ok(/Histórico das correções/.test(await js(`${D}.body.textContent`)) && /Voltou a ficar igual à atual/.test(await js(`${D}.body.textContent`)), "histórico no relatório");
    ok(/registro/i.test(await js(`${D}.body.textContent`)) && /íntegro/.test(await js(`${D}.body.textContent`)), "integridade do registro");
    ok((await S(`T.ultimoRelatorio.rel.publicacao_autorizada`)) === false, "publicação");
    await foto("25-comparacao-relatorio.png"); await clicar("#jrFechar");
  });
  await caso("E10 guarda no aparelho: recarregar mantém rodadas e decisões; histórico adulterado é recusado sem apagar", async () => {
    const antes = await S(`JSON.stringify(T.cmp.resumo())`); await abrir();
    ok((await S(`JSON.stringify(T.cmp.resumo())`)) === antes, "não restaurou"); ok((await S("T.cmp.estado.rodadas.length")) === 2, "rodadas");
    await js(`(()=>{const k="sol-comparacao-v1:CMP-0001", o=JSON.parse(localStorage.getItem(k)); o.registro.find(e=>e.tipo==="decidiu").dados.decisao="xx"; localStorage.setItem(k, JSON.stringify(o)); return true})()`);
    await abrir(); ok(/recusado/.test(await js(`document.getElementById("aviso").textContent`)), "não avisou");
    ok((await S("T.cmp.estado.rodadas.length")) === 1, "deveria começar de novo"); ok(await js(`!!localStorage.getItem("sol-comparacao-v1:CMP-0001:recusado")`), "guardou o recusado");
  });
  await caso("E11 importar duas imagens (prints) e comparar", async () => {
    await clicar("#btImportar"); await aguardar(`document.getElementById("janImportar").classList.contains("vis")`);
    await js(`SolComparacao.__alvo=1; true`);
    await js(`document.getElementById("slotAntes").focus(); true`); await porArquivo("#arqImp", PNG_A); await aguardar(`!!document.querySelector("#slotAntes img")`);
    await js(`document.getElementById("slotDepois").focus(); true`); await porArquivo("#arqImp", PNG_B); await aguardar(`!!document.querySelector("#slotDepois img")`);
    await clicar("#jiComparar"); await aguardar(`SolComparacao.caso.titulo==="Prints importados" && !!SolComparacao.cmp.rodada()`);
    const a = await alts(); ok(a.map((x) => x.tipo).sort().join() === "adicionado,alterado", JSON.stringify(a));
  });
  await caso("E12 modos Diferenças e Lado a lado; Galaxy Tab (1280×800, toque) e tela estreita sem cortar a barra", async () => {
    await js(`SolComparacao.escolherModo("lado"); true`); await espera(150); await js(`SolComparacao.escolherModo("diferencas"); true`); await espera(150);
    await tela(1280, 800, true); await abrir();
    ok(await js(`document.documentElement.scrollWidth <= innerWidth + 1`), "rolagem lateral no tablet");
    ok(await js(`getComputedStyle(document.querySelector('[data-aprovar]')).minHeight === "46px"`), "alvos grandes no toque");
    await foto("26-comparacao-tablet.png");
    await tela(800, 1000, true); await abrir();
    ok(await js(`document.documentElement.scrollWidth <= innerWidth + 1`), "rolagem lateral na tela estreita");
    ok(await js(`(()=>{const p=document.querySelector(".ped").getBoundingClientRect(); return p.top > innerHeight*0.4 && p.width >= innerWidth-2})()`), "painel deveria virar gaveta embaixo");
    await tela(1440, 900, false);
  });
  await caso("E99 nenhum erro de JavaScript em toda a execução", async () => { ok(erros.length === 0, erros.join(" | ")); });
} finally {
  try { ws?.close(); } catch (_) {}
  ch.kill("SIGKILL"); srv.close(); await espera(300); try { rmSync(perfil, { recursive: true, force: true }); } catch (_) {}
}
for (const [r, n] of R) console.log(r, n);
const f = R.filter((x) => x[0] === "FAIL").length;
console.log(`\n${R.length - f}/${R.length} PASS`);
process.exit(f ? 1 : 0);

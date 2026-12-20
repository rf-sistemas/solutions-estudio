// Teste de ponta a ponta da TELA do protótipo no Chrome headless (protocolo DevTools, sem dependências).
// Uso: node aprovacao-visual/teste/tela-e2e.mjs [caminho do chrome] [--imagens]
//   --imagens grava as prévias em aprovacao-visual/imagens/ (computador, tablet Samsung e painel D7).
// Usa mouse, caneta (pointerType "pen" com pressão) e toque (1 e 2 dedos) reais do Chrome. Não acessa rede.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";

const AQUI = dirname(fileURLToPath(import.meta.url));
const PAG = "file://" + resolve(AQUI, "../prototipo/index.html");
const DEMO = "file://" + resolve(AQUI, "../prototipo/painel-d7-simulado.html");
const INTEGRADA = "file://" + resolve(AQUI, "../previa-integrada/index.html");
const args = process.argv.slice(2);
const IMAGENS = args.includes("--imagens");
const SO_V11 = args.includes("--so-v11");          // usado por integracao/ensaiar-sol-v11.sh (cópia do main + patch, servida por http)
const V11 = (process.env.SOL_V11_URL || "").replace(/\/?$/, "/");
const V11_OUTRA = (process.env.SOL_V11_OUTRA || "").replace(/\/?$/, "/");
const CHROME = args.find((a) => !a.startsWith("--")) || process.env.CHROME || "google-chrome";
const DIR_IMG = resolve(AQUI, "../imagens");
const perfil = mkdtempSync(join(tmpdir(), "d6-"));
const porta = 9300 + Math.floor(Math.random() * 500);
const ch = spawn(CHROME, ["--headless=new", "--no-sandbox", "--disable-gpu", "--allow-file-access-from-files", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required", `--remote-debugging-port=${porta}`, `--user-data-dir=${perfil}`, "--window-size=1440,900", "about:blank"], { stdio: "ignore" });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pend = new Map(); const erros = [];
async function ligar() {
  for (let i = 0; i < 60; i++) { try { const l = await (await fetch(`http://127.0.0.1:${porta}/json`)).json(); const p = l.find((x) => x.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (_) {} await espera(200); }
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
    if (d.method === "Runtime.exceptionThrown") erros.push(d.params.exceptionDetails?.exception?.description || "exceção");
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") erros.push(d.params.args?.map((a) => a.value).join(" ")); };
}
const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; pend.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
async function js(expr) { const r = await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || "erro no JS"); return r.result?.result?.value; }
async function abrir(url) { await cdp("Page.navigate", { url }); for (let i = 0; i < 60; i++) { await espera(100); try { if (await js("!!window.D6 || !!(window.SolD6 && window.SolD6.pronto && SolD6.visores().every((v) => v.ajustado))")) break; } catch (_) {} } await espera(350); }
const clicar = (sel) => js(`(()=>{const b=document.querySelector(${JSON.stringify(sel)}); if(!b) throw new Error("não achei ${sel.replace(/"/g, "'")}"); if(b.disabled) throw new Error("desabilitado ${sel.replace(/"/g, "'")}"); b.click(); return true})()`);
const S = (expr) => js(`(()=>{const T=SolD6.T, r=SolD6.r(), s=r.estado; return ${expr}})()`);
// ponto na tela de um visor, em fração da área (0..1)
const pt = (i, fx, fy) => js(`(()=>{const b=SolD6.visores()[${i}].cv.getBoundingClientRect(); return [b.left+b.width*${fx}, b.top+b.height*${fy}]})()`);
async function mouse(tipo, [x, y], extra = {}) { await cdp("Input.dispatchMouseEvent", { type: tipo, x, y, button: "left", buttons: tipo === "mouseReleased" ? 0 : 1, clickCount: 1, ...extra }); }
async function traco(a, b, extra = {}, passos = 8) {
  await mouse("mousePressed", a, extra);
  for (let k = 1; k <= passos; k++) await mouse("mouseMoved", [a[0] + (b[0] - a[0]) * k / passos, a[1] + (b[1] - a[1]) * k / passos], extra);
  await mouse("mouseReleased", b, extra); await espera(60);
}
async function toque(tipo, pontos) { await cdp("Input.dispatchTouchEvent", { type: tipo, touchPoints: pontos.map(([x, y], i) => ({ x, y, id: i + 1, radiusX: 4, radiusY: 4, force: 1 })) }); }
async function foto(nome) { if (!IMAGENS) return; const r = await cdp("Page.captureScreenshot", { format: "png" }); mkdirSync(DIR_IMG, { recursive: true }); writeFileSync(join(DIR_IMG, nome), Buffer.from(r.result.data, "base64")); }
async function tela(w, h, mobile = false, dpr = 1) { await cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile }); await cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile, maxTouchPoints: 10 }); }

// PNG 40×30 gerado aqui (um "print" fictício para importar)
function pngFicticio() {
  const W = 40, H = 30, linhas = [];
  for (let y = 0; y < H; y++) { const l = [0]; for (let x = 0; x < W; x++) l.push(x < 20 ? 47 : 230, y < 15 ? 107 : 120, 255); linhas.push(Buffer.from(l)); }
  const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const v of b) x = t[(x ^ v) & 0xff] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const bloco = (tp, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(tp), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco("IHDR", ihdr), bloco("IDAT", deflateSync(Buffer.concat(linhas))), bloco("IEND", Buffer.alloc(0))]);
}

const R = []; const caso = async (nome, fn) => { try { await fn(); R.push(["PASS", nome]); } catch (e) { R.push(["FAIL", nome + " — " + e.message]); } };
const ok = (c, m) => { if (!c) throw new Error(m); };
const NM = (vid) => `r.marcas(${JSON.stringify(vid)}).length`;
const ligarMarcacao = () => js(`SolD6.T.marcando || document.getElementById("btMarcar").click(); SolD6.T.marcando`);
// textos cortados: elemento visível com texto cujo conteúdo não cabe (corte por overflow) ou que sai da tela
const CORTADOS = `(()=>{const out=[];const W=innerWidth;
  const fora=(el)=>{for(let p=el;p&&p!==document.body;p=p.parentElement){const r=p.getBoundingClientRect(); if(r.right<=0||r.left>=W) return true; const cs=getComputedStyle(p); if(cs.display==="none"||cs.visibility==="hidden") return true;} return false;};
  for(const el of document.querySelectorAll("body *")){ if(["SCRIPT","STYLE","OPTION","CANVAS","SVG","PATH","TEXTAREA","INPUT","SELECT","AUDIO","IMG"].includes(el.tagName.toUpperCase())) continue;
    const temTexto=[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()); if(!temTexto) continue;
    const r=el.getBoundingClientRect(); if(!r.width||!r.height||fora(el)) continue;
    const cs=getComputedStyle(el); const corta=(cs.overflowX!=="visible"||cs.textOverflow==="ellipsis");
    if((corta&&el.scrollWidth>el.clientWidth+1)||r.right>W+1) out.push((el.id||el.className||el.tagName)+": "+el.textContent.trim().slice(0,30)); }
  return out;})()`;

try {
  await ligar(); await cdp("Page.enable"); await cdp("Runtime.enable"); await cdp("DOM.enable");
  await tela(1440, 900);
  if (SO_V11) {
    const doQuadro = (expr) => js(`(()=>{const w=D6NoEstudio.quadro.contentWindow; return w.eval(${JSON.stringify(expr)})})()`);
    await caso("T28 SOL v11 integrada (http): aba “Marcar alterações”, D6 no painel do D7 e mensagem na conversa", async () => {
      await cdp("Page.navigate", { url: V11 + "index.html" }); await espera(1500);
      ok(await js(`document.querySelector('meta[name="rf-versao"]').content`) === "11", "não é a SOL v11");
      await js(`document.getElementById("lDemo").click()`); await espera(1500);
      ok(await js(`document.body.classList.contains("ep-ativo")`), "painéis do D7 desligados");
      const aba = '#abas [data-a="d6"]';
      if (await js(`document.body.classList.contains("semdev")`)) await js(`document.getElementById("btDev").click()`);
      for (let i = 0; i < 30 && !(await js(`!!document.querySelector('${aba}')`)); i++) await espera(100);
      ok(await js(`!!document.querySelector('${aba}')`), "aba não apareceu");
      await js(`document.querySelector('${aba}').click()`); await espera(300);
      for (let i = 0; i < 40 && !(await js(`!!D6NoEstudio.quadro?.contentWindow?.SolD6?.pronto`)); i++) await espera(150);
      ok(await js(`D6NoEstudio.quadro.contentWindow.location.origin === location.origin`), "D6 fora da origem do Estúdio");
      await espera(400);
      ok(await doQuadro(`document.body.classList.contains("marcando") && document.body.classList.contains("embutido")`), "ferramentas não ligaram pelo postMessage de origem fixa");
      await doQuadro(`document.getElementById("btEnviar").click()`); await espera(800);
      await doQuadro(`document.getElementById("novoMsg").value="Teste na v11"; document.getElementById("btMandar").click()`); await espera(500);
      ok(await js(`[...document.querySelectorAll("#fio .m.d6-msg")].some(m=>m.textContent.includes("Teste na v11") && m.querySelector("img.d6-anexo"))`), "mensagem não chegou na conversa do Estúdio");
      await js(`EstudioPaineis.maximizar("dev")`); await espera(300); await js(`EstudioPaineis.maximizar("dev")`); await espera(300);
      ok(await doQuadro(`SolD6.r().estado.mensagens.some(m=>m.texto==="Teste na v11")`), "D6 recarregou ao maximizar");
      await foto("11-sol-v11-integrada.png");
    });
    await caso("T29 painel na largura mínima do D7 (300 px): D6 sem texto cortado", async () => {
      await cdp("Page.navigate", { url: V11 + "aprovacao-visual/prototipo/painel-d7-simulado.html" }); await espera(1500);
      await js(`(()=>{const p=document.getElementById("painel"); p.style.minWidth="0"; p.style.width="300px"; p.style.height="600px"})()`); await espera(700);
      const fr = `document.getElementById("fr").contentWindow`;
      ok(await js(`${fr}.innerWidth`) <= 300, "iframe não ficou estreito");
      const cortes = await js(`${fr}.eval(${JSON.stringify(CORTADOS)})`);
      await js(`${fr}.document.getElementById("btMarcar").click()`); await espera(200);
      const cortes2 = await js(`${fr}.eval(${JSON.stringify(CORTADOS)})`);
      ok(!cortes.length && !cortes2.length, [...cortes, ...cortes2].slice(0, 5).join(" | "));
    });
    await caso("T30 origem fixa: D6 de outra origem não conversa com o painel (nem recebe ordens)", async () => {
      const outro = V11_OUTRA;
      await cdp("Page.navigate", { url: outro + "aprovacao-visual/prototipo/painel-d7-simulado.html?d6=" + encodeURIComponent(V11 + "aprovacao-visual/prototipo/index.html?embutido=1") }); await espera(2500);
      ok(await js(`D6_MSGS.length`) === 0, "D6 de outra origem falou com o painel");
      await js(`D6.enviar({tipo:"abrir", revisao:"REV-0002"})`); await espera(500);
      const arv = await cdp("Page.getFrameTree"); const f = arv.result.frameTree.childFrames?.[0];
      const mundo = await cdp("Page.createIsolatedWorld", { frameId: f.frame.id, worldName: "t30" });
      const tit = (await cdp("Runtime.evaluate", { expression: `document.getElementById("tit").textContent`, contextId: mundo.result.executionContextId, returnByValue: true })).result?.result?.value;
      ok(tit && !tit.includes("Financeiro"), "D6 obedeceu ordem de outra origem: " + tit);
      await cdp("Page.navigate", { url: V11 + "aprovacao-visual/prototipo/painel-d7-simulado.html" }); await espera(2000);
      ok(await js(`D6_MSGS.some(m=>m.tipo==="pronto")`), "mesma origem deveria conversar");
    });
  } else {

  await caso("T01 abre com 3 revisões fictícias, identidade Solutions e histórico íntegro", async () => {
    await abrir(PAG + "?novo=1");
    ok(await js(`document.querySelectorAll("#listaRev .rev").length`) === 3, "revisões");
    ok(await js(`document.querySelector(".marca b").textContent`) === "SOLUTIONS", "marca");
    ok(await js(`getComputedStyle(document.querySelector(".top")).backgroundImage.includes("gradient")`), "topo em degradê");
    ok((await js(`document.getElementById("seloCadeia").textContent`)).startsWith("íntegro"), "cadeia");
    ok(await S(`s.versoes.every(v=>v.hash.startsWith("sha256:"))`), "hash sha256 das originais");
  });

  await caso("T02 caneta com mouse marca; desfazer e refazer pelos botões e pelo teclado", async () => {
    const vid = await S("s.proposta");
    ok(await js(`getComputedStyle(document.getElementById("ferr")).display`) === "none", "ferramentas deviam começar ocultas");
    await ligarMarcacao(); ok(await js(`getComputedStyle(document.getElementById("ferr")).display`) === "flex", "ferramentas não apareceram");
    await traco(await pt(0, 0.3, 0.3), await pt(0, 0.6, 0.5));
    ok(await S(NM(vid)) === 1, "não marcou");
    ok(await S(`r.marcas(s.proposta)[0].autor`) === "ana", "autoria");
    await clicar("#btDesf"); ok(await S(NM(vid)) === 0, "desfazer");
    await clicar("#btRef"); ok(await S(NM(vid)) === 1, "refazer");
    await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "z", code: "KeyZ", modifiers: 2, windowsVirtualKeyCode: 90 }); await cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "z", code: "KeyZ", modifiers: 2 });
    ok(await S(NM(vid)) === 0, "Ctrl+Z");
    await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "y", code: "KeyY", modifiers: 2, windowsVirtualKeyCode: 89 }); await cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "y", code: "KeyY", modifiers: 2 });
    ok(await S(NM(vid)) === 1, "Ctrl+Y");
  });

  await caso("T03 seta, retângulo, círculo e texto", async () => {
    const vid = await S("s.proposta");
    await clicar('[data-ferr="seta"]'); await traco(await pt(0, 0.7, 0.2), await pt(0, 0.55, 0.35));
    await clicar('[data-ferr="retangulo"]'); await traco(await pt(0, 0.2, 0.6), await pt(0, 0.45, 0.8));
    await clicar('[data-ferr="circulo"]'); await traco(await pt(0, 0.6, 0.6), await pt(0, 0.8, 0.85));
    await clicar('[data-ferr="texto"]'); await traco(await pt(0, 0.62, 0.15), await pt(0, 0.62, 0.15), {}, 1);
    ok(await js(`!document.getElementById("txtIn").hidden`), "caixa de texto não abriu");
    await cdp("Input.insertText", { text: "Botão maior aqui" });
    await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 }); await espera(80);
    const tipos = await S(`r.marcas(s.proposta).map(f=>f.tipo).join()`);
    ok(tipos === "caneta,seta,retangulo,circulo,texto", tipos);
    ok(await S(`r.marcas(s.proposta).at(-1).texto`) === "Botão maior aqui", "texto");
  });

  await caso("T04 cor e espessura escolhidas valem para a marcação", async () => {
    await clicar('[data-ferr="caneta"]'); await clicar('[data-cor="#43a047"]');
    await js(`(()=>{const e=document.getElementById("esp"); e.value=10; e.dispatchEvent(new Event("input"))})()`);
    await traco(await pt(0, 0.1, 0.9), await pt(0, 0.3, 0.92));
    const f = await S(`r.marcas(s.proposta).at(-1)`), z = await S(`SolD6.visores()[0].vista.z`);
    ok(f.cor === "#43a047", "cor " + f.cor); ok(Math.abs(f.espessura - 10 / z) < 0.05, "espessura " + f.espessura);
  });

  await caso("T05 borracha apaga só o que toca; desfazer devolve", async () => {
    const antes = await S(`r.marcas(s.proposta).length`);
    await clicar('[data-ferr="borracha"]'); await traco(await pt(0, 0.1, 0.9), await pt(0, 0.3, 0.92));
    ok(await S(`r.marcas(s.proposta).length`) === antes - 1, "borracha");
    ok(await S(`r.marcas(s.proposta).every(f=>f.cor!=="#43a047")`), "apagou a errada");
    await clicar("#btDesf"); ok(await S(`r.marcas(s.proposta).length`) === antes, "desfazer borracha");
  });

  await caso("T06 S Pen: caneta com pressão marca e, depois dela, o dedo passa a mover (palma ignorada)", async () => {
    await clicar('[data-ferr="caneta"]'); await clicar('[data-cor="#e53935"]');
    const n0 = await S(`r.marcas(s.proposta).length`);
    const a = await pt(0, 0.35, 0.65), b = await pt(0, 0.5, 0.7);
    await mouse("mousePressed", a, { pointerType: "pen", force: 0.2 });
    for (let k = 1; k <= 8; k++) await mouse("mouseMoved", [a[0] + (b[0] - a[0]) * k / 8, a[1] + (b[1] - a[1]) * k / 8], { pointerType: "pen", force: 0.2 + k * 0.1 });
    await mouse("mouseReleased", b, { pointerType: "pen" }); await espera(80);
    ok(await S(`r.marcas(s.proposta).length`) === n0 + 1, "caneta não marcou");
    ok(await S(`r.marcas(s.proposta).at(-1).pontos.some(p=>p.length===3 && p[2]>0.5)`), "pressão não registrada");
    ok(await S(`T.penVista && !T.dedoDesenha`), "dedo continua desenhando");
    ok((await js(`document.getElementById("dedoTxt").textContent`)) === "Dedo move", "rótulo do dedo");
  });

  await caso("T07 toque: um dedo desenha (sem caneta); dois dedos ampliam sem riscar", async () => {
    await tela(1280, 800, true, 2);                     // Galaxy Tab paisagem
    await abrir(PAG + "?novo=1&ferramentas=1"); const vid = await S("s.proposta");
    const a = await pt(0, 0.3, 0.3), b = await pt(0, 0.5, 0.4);
    await toque("touchStart", [a]); for (let k = 1; k <= 6; k++) await toque("touchMove", [[a[0] + (b[0] - a[0]) * k / 6, a[1] + (b[1] - a[1]) * k / 6]]); await toque("touchEnd", []); await espera(80);
    ok(await S(NM(vid)) === 1, "um dedo não desenhou");
    const z0 = await S(`SolD6.visores()[0].vista.z`);
    const c = await pt(0, 0.5, 0.5);
    await toque("touchStart", [[c[0] - 40, c[1]]]); await toque("touchStart", [[c[0] - 40, c[1]], [c[0] + 40, c[1]]]);
    for (let k = 1; k <= 6; k++) await toque("touchMove", [[c[0] - 40 - k * 15, c[1]], [c[0] + 40 + k * 15, c[1]]]);
    await toque("touchEnd", []); await espera(80);
    const z1 = await S(`SolD6.visores()[0].vista.z`);
    ok(z1 > z0 * 1.5, `pinça não ampliou ${z0}→${z1}`);
    ok(await S(NM(vid)) === 1, "pinça riscou");
    await tela(1440, 900);
  });

  await caso("T08 zoom (roda, botões, ajustar) e mover a imagem com a mão", async () => {
    await abrir(PAG + "?novo=1");
    const z0 = await S(`SolD6.visores()[0].vista.z`), c = await pt(0, 0.5, 0.5);
    await cdp("Input.dispatchMouseEvent", { type: "mouseWheel", x: c[0], y: c[1], deltaX: 0, deltaY: -300 }); await espera(80);
    ok(await S(`SolD6.visores()[0].vista.z`) > z0, "roda");
    await clicar("#btZoom"); await espera(50); ok(Math.abs(await S(`SolD6.visores()[0].vista.z`) - z0) < 1e-6, "ajustar");
    await clicar("#btMais"); ok(await S(`SolD6.visores()[0].vista.z`) > z0, "+");
    await clicar('[data-ferr="mao"]'); const x0 = await S(`SolD6.visores()[0].vista.x`);
    await traco(c, [c[0] + 120, c[1] + 40]);
    ok(Math.abs((await S(`SolD6.visores()[0].vista.x`)) - x0 - 120) < 1, "mover");
    ok(await S(`r.marcas(s.proposta).length`) === 0, "mão riscou");
  });

  await caso("T09 lado a lado (zoom sincronizado), alternar no mesmo ponto e tela cheia", async () => {
    await clicar('[data-modo="lado"]'); await espera(150);
    ok(await js(`document.querySelectorAll("#visores canvas").length`) === 2, "dois visores");
    ok(await S(`SolD6.visores()[0].vid===s.atual && SolD6.visores()[1].vid===s.proposta`), "lados");
    await clicar("#btMais"); await espera(50);
    ok(await S(`SolD6.visores()[0].vista.z===SolD6.visores()[1].vista.z`), "zoom não sincronizou");
    await ligarMarcacao(); await clicar('[data-ferr="caneta"]'); await traco(await pt(0, 0.4, 0.4), await pt(0, 0.6, 0.5));
    ok(await S(`r.marcas(s.atual).length`) === 1, "marcar a versão atual no lado a lado");
    await clicar('[data-modo="alternar"]'); await espera(150);
    const v0 = await S(`JSON.stringify(SolD6.visores()[0].vista)`), vid0 = await S(`SolD6.visores()[0].vid`);
    await clicar('[data-alt="atual"]'); ok(await S(`SolD6.visores()[0].vid===s.atual`) && vid0 !== (await S(`SolD6.visores()[0].vid`)), "alternar");
    ok(await S(`JSON.stringify(SolD6.visores()[0].vista)`) === v0, "alternar mudou o enquadramento");
    await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "v", code: "KeyV", windowsVirtualKeyCode: 86, text: "v" });
    ok(await S(`SolD6.visores()[0].vid===s.proposta`), "tecla V");
    await clicar("#btTela"); await espera(250);
    ok(await js(`!!document.fullscreenElement || document.getElementById("palco").classList.contains("cheia")`), "tela cheia");
    await foto("03-alternar-tela-cheia.png");
    await clicar("#btSairCheia"); await espera(250);
    ok(await js(`!document.fullscreenElement && !document.getElementById("palco").classList.contains("cheia")`), "sair tela cheia");
    await clicar('[data-modo="marcar"]');
  });

  await caso("T10 importar print (PNG) como nova proposta: original preservado com SHA-256", async () => {
    const png = pngFicticio(), arq = join(perfil, "print-ficticio.png"); writeFileSync(arq, png);
    const doc = await cdp("DOM.getDocument"); const no = await cdp("DOM.querySelector", { nodeId: doc.result.root.nodeId, selector: "#arquivo" });
    await cdp("DOM.setFileInputFiles", { nodeId: no.result.nodeId, files: [arq] }); await espera(300);
    ok(await js(`!!document.getElementById("mImp")`), "modal de importação");
    const n0 = await S("s.propostas.length");
    await clicar("#mImp"); await espera(400);
    ok(await S("s.propostas.length") === n0 + 1, "não importou");
    const esperado = "sha256:" + createHash("sha256").update(png).digest("hex");   // etapa 6 (G-10): SHA-256 dos BYTES do arquivo, o mesmo do D4/D8
    ok(await S(`r.versao(s.proposta).hash`) === esperado, "hash diferente do arquivo");
    ok(await S(`r.versao(s.proposta).largura===40 && r.versao(s.proposta).altura===30`), "dimensões");
    ok(await S(`r.versao(s.proposta).autor`) === "ana", "autoria da importação");
  });

  await caso("T11 decisões: ajustes exige nota; voltar à versão anterior; aprovar não publica", async () => {
    await abrir(PAG + "?novo=1");
    await clicar("#btAjustes"); await espera(50);
    ok(!(await js(`document.getElementById("veu").classList.contains("vis")`)), "abriu sem nota");
    await js(`document.getElementById("nota").value="Aumentar o botão de check-in"`); await clicar("#btAjustes"); await clicar("#mOk"); await espera(60);
    ok(await S("s.estado") === "ajustes_solicitados", "estado " + await S("s.estado"));
    ok(await js(`document.getElementById("btAprovar").disabled`), "decisão dupla liberada");
    const p2 = await S("s.proposta"); await clicar("#btVoltar"); await espera(80);
    ok(await S("s.proposta") !== p2 && (await S("s.estado")) === "em_revisao", "voltar");
    ok(await S("s.versoes.length") === 3, "voltar apagou versão");
    await clicar("#btAprovar"); await clicar("#mOk"); await espera(60);
    ok(await S("s.estado") === "aprovada", "aprovar");
    ok(await js(`SolD6.pacote().publicacao_autorizada===false && SolD6.pacote().decisoes.every(d=>d.publicacao_autorizada===false)`), "publicação");
    ok(await js(`![...document.querySelectorAll("button")].some(b=>/publicar/i.test(b.textContent))`), "existe botão publicar");
    await foto("04-decisao-historico.png");
  });

  await caso("T12 rejeitar outra revisão com motivo", async () => {
    await clicar('[data-rev="REV-0002"]'); await espera(150);
    await js(`document.getElementById("nota").value="Paleta fora da identidade do cliente"`); await clicar("#btRejeitar"); await clicar("#mOk"); await espera(60);
    ok(await S("s.estado") === "rejeitada", "rejeitar");
  });

  await caso("T13 enviar imagem marcada: PNG achatado com hash, original intacto", async () => {
    await clicar('[data-rev="REV-0003"]'); await espera(250); await ligarMarcacao();
    await traco(await pt(0, 0.45, 0.5), await pt(0, 0.55, 0.6));
    const h0 = await S(`r.versao(s.proposta).hash`), img0 = await S(`r.versao(s.proposta).imagem.length`);
    await clicar("#btEnviar"); await espera(500);
    ok(await js(`!document.getElementById("anexoImg").hidden`), "imagem não anexou na conversa");
    await js(`document.getElementById("novoMsg").value="Veja o círculo"`); await clicar("#btMandar"); await espera(150);
    const e = await S("s.envios.at(-1)");
    ok(await S(`s.mensagens.at(-1).envio===s.envios.at(-1).id && s.mensagens.at(-1).texto==="Veja o círculo"`), "mensagem sem a imagem");
    ok(e && e.imagem.startsWith("data:image/png") && e.hash_marcada.startsWith("sha256:"), "envio");
    ok(e.hash_original === h0 && (await S(`r.versao(s.proposta).hash`)) === h0 && (await S(`r.versao(s.proposta).imagem.length`)) === img0, "original mudou");
    ok(await js(`SolD6.sha256(SolD6.r().versao(SolD6.r().estado.proposta).imagem)`) === h0, "SHA-256 recalculado não bate");
    await foto("05-imagem-marcada-enviada.png");
  });

  await caso("T14 papéis: leitura não marca nem decide; desenvolvedor não decide", async () => {
    await abrir(PAG + "?como=carla&rev=REV-0001");
    const n0 = await S(`r.marcas(s.proposta).length`);
    await traco(await pt(0, 0.2, 0.2), await pt(0, 0.4, 0.4));
    ok(await S(`r.marcas(s.proposta).length`) === n0, "leitura marcou");
    ok(await js(`["btAprovar","btEnviar","btImportar","btMandar","btMarcar"].every(i=>document.getElementById(i).disabled) && document.querySelector('[data-ferr="caneta"]').disabled`), "botões ligados para leitura");
    await abrir(PAG + "?como=bruno&rev=REV-0003");
    ok(await js(`document.getElementById("btAprovar").disabled && !document.getElementById("btEnviar").disabled`), "desenvolvedor");
  });

  await caso("T15 persistência: recarregar mantém tudo; registro adulterado é recusado", async () => {
    await abrir(PAG + "?como=ana&rev=REV-0001");
    ok(await S("s.estado") === "aprovada", "perdeu a decisão");
    ok((await js(`document.getElementById("seloCadeia").textContent`)).startsWith("íntegro"), "cadeia após recarregar");
    await js(`(()=>{const k="sol-d6-aprovacao-visual-v1",o=JSON.parse(localStorage.getItem(k)); o.revs["REV-0001"].registro[3].por="falsario"; localStorage.setItem(k,JSON.stringify(o))})()`);
    await abrir(PAG + "?como=ana&rev=REV-0001"); await espera(100);
    ok((await js(`document.getElementById("aviso").textContent`)).includes("recusados"), "adulteração não avisada");
    ok(await S("s.estado") === "em_revisao", "usou dados adulterados");
  });

  await caso("T16 comentário escapa HTML (sem injeção)", async () => {
    await js(`document.getElementById("novoMsg").value='<img src=x onerror="window.__inj=1">oi'`); await clicar("#btMandar"); await espera(80);
    ok(await js(`window.__inj===undefined && !document.querySelector("#listaMsg li:first-child img")`), "injeção");
  });

  await caso("T17 tablet Samsung paisagem (1280×800): menu recolhido, painel de decisão visível, área de marcação larga", async () => {
    await tela(1280, 800, true, 2); await abrir(PAG + "?novo=1");
    ok(await js(`getComputedStyle(document.getElementById("lado")).transform!=="none"`), "menu lateral aberto");
    ok(await js(`document.getElementById("dir").getBoundingClientRect().left < 1280`), "painel escondido");
    ok(await js(`document.getElementById("visores").getBoundingClientRect().width > 850`), "área estreita");
    ok(await js(`parseInt(getComputedStyle(document.querySelector('[data-ferr="caneta"]')).height) >= 44`), "botões pequenos para toque");
    if (IMAGENS) { // marcações de demonstração com caneta
      await ligarMarcacao(); await clicar('[data-cor="#e53935"]'); const P = (x, y) => pt(0, x, y);
      await traco(await P(0.30, 0.47), await P(0.62, 0.47), { pointerType: "pen", force: 0.6 });
      await clicar('[data-ferr="circulo"]'); await traco(await P(0.16, 0.66), await P(0.42, 0.86), { pointerType: "pen", force: 0.5 });
      await clicar('[data-ferr="texto"]'); await traco(await P(0.45, 0.80), await P(0.45, 0.80), {}, 1); await cdp("Input.insertText", { text: "Botão verde maior" }); await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
      await espera(150); await foto("06-tablet-samsung-paisagem.png");
    }
  });

  await caso("T18 tablet retrato (800×1280): painel de decisão em gaveta aberta pelo botão", async () => {
    await tela(800, 1280, true, 2); await abrir(PAG + "?novo=1&modo=lado");
    ok(await js(`document.getElementById("dir").getBoundingClientRect().left >= 800`), "gaveta aberta sem pedir");
    await clicar("#btPainel"); await espera(300);
    ok(await js(`document.getElementById("dir").getBoundingClientRect().right <= 801`), "gaveta não abriu");
    await foto("07-tablet-retrato-gaveta.png");
    await tela(1440, 900);
  });

  await caso("T19 integração D7: dentro de painel móvel, conversa por postMessage (abrir, modo, pacote)", async () => {
    await abrir(DEMO); await espera(1200);
    ok(await js(`D6_MSGS.some(m=>m.tipo==="pronto")`), "sem 'pronto'");
    await js(`D6.enviar({tipo:"abrir", revisao:"REV-0002"}); D6.enviar({tipo:"modo", modo:"lado"})`); await espera(500);
    await js(`D6.enviar({tipo:"pacote"})`); await espera(300);
    const p = await js(`D6_MSGS.filter(m=>m.tipo==="pacote").at(-1)?.dados`);
    ok(p && p.revisao === "REV-0002" && p.formato === "sol.aprovacao-visual/1" && p.publicacao_autorizada === false, "pacote " + JSON.stringify(p)?.slice(0, 80));
    ok(await js(`D6_MSGS.some(m=>m.tipo==="modo" && m.dados.modo==="lado")`), "modo");
    await js(`(()=>{const p=document.getElementById("painel"); p.style.width="640px"; p.style.height="480px"})()`); await espera(400);
    ok(await js(`D6_MSGS.some(m=>m.tipo==="redimensionou")`), "não avisou redimensionamento");
    await foto("08-painel-movel-d7-simulado.png");
  });

  if (IMAGENS) { // prévias principais no computador
    await tela(1440, 900); await abrir(PAG + "?novo=1&como=ana&rev=REV-0001");
    const P = (x, y) => pt(0, x, y); await ligarMarcacao();
    await clicar('[data-cor="#e53935"]'); await clicar('[data-ferr="circulo"]'); await traco(await P(0.6, 0.38), await P(0.93, 0.52));
    await clicar('[data-ferr="seta"]'); await traco(await P(0.75, 0.75), await P(0.8, 0.55));
    await clicar('[data-ferr="texto"]'); await traco(await P(0.6, 0.8), await P(0.6, 0.8), {}, 1); await cdp("Input.insertText", { text: "Filtro ativo com mais contraste" }); await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await clicar('[data-cor="#2f6bff"]'); await clicar('[data-ferr="retangulo"]'); await traco(await P(0.2, 0.27), await P(0.55, 0.33));
    await clicar('[data-ferr="caneta"]'); await clicar('[data-cor="#fb8c00"]'); await traco(await P(0.25, 0.9), await P(0.5, 0.88));
    await js(`(()=>{const t=document.getElementById("novoMsg"); t.value="Gostei dos cartões. O filtro selecionado precisa de mais contraste."; document.getElementById("btMandar").click()})()`);
    await espera(200); await foto("01-computador-marcacao.png");
    await clicar('[data-modo="lado"]'); await espera(300); await foto("02-computador-lado-a-lado.png");
  }
  await caso("T21 “Marcar alterações” mostra e oculta as ferramentas; ocultas, o arraste move e não risca", async () => {
    await tela(1440, 900); await abrir(PAG + "?novo=1"); const vid = await S("s.proposta");
    const x0 = await S(`SolD6.visores()[0].vista.x`), c = await pt(0, 0.5, 0.5);
    await traco(c, [c[0] + 80, c[1]]);
    ok(await S(NM(vid)) === 0 && Math.abs((await S(`SolD6.visores()[0].vista.x`)) - x0 - 80) < 1, "com ferramentas ocultas devia mover");
    await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "m", code: "KeyM", windowsVirtualKeyCode: 77, text: "m" });
    ok(await js(`document.body.classList.contains("marcando") && document.getElementById("btMarcar").getAttribute("aria-pressed")==="true"`), "tecla M");
    await clicar("#btMarcar"); ok(await js(`getComputedStyle(document.getElementById("ferr")).display==="none"`), "não ocultou");
  });

  await caso("T22 marcar a tela atual e a proposta no modo Proposta (seletor “Marcar em”)", async () => {
    await ligarMarcacao(); await clicar('[data-ferr="retangulo"]');
    await clicar('[data-alvo="atual"]'); await espera(150);
    ok(await S(`SolD6.visores()[0].vid===s.atual`), "não trocou para a tela atual");
    await traco(await pt(0, 0.3, 0.3), await pt(0, 0.5, 0.5));
    await clicar('[data-alvo="proposta"]'); await espera(150);
    await traco(await pt(0, 0.3, 0.3), await pt(0, 0.5, 0.5));
    ok(await S(`r.marcas(s.atual).length===1 && r.marcas(s.proposta).length===1`), "marcações nas duas telas");
    await js(`document.getElementById("nota").value="ajustar as duas"`); await clicar("#btAjustes"); await clicar("#mOk"); await espera(60);
    ok(await S(`s.decisoes.at(-1).marcacoes.length===1 && s.decisoes.at(-1).marcacoes_atual.length===1`), "decisão sem as marcações das duas telas");
  });

  await caso("T23 conversa: imagem marcada + texto + áudio gravado (microfone simulado)", async () => {
    await abrir(PAG + "?novo=1&ferramentas=1&rev=REV-0002");
    await traco(await pt(0, 0.4, 0.4), await pt(0, 0.6, 0.6));
    await clicar("#btAnexar"); await espera(400);
    await clicar("#btGravar"); await espera(1600); await clicar("#btGravar");
    for (let i = 0; i < 30 && !(await js(`!document.getElementById("anexoAud").hidden`)); i++) await espera(100);
    ok(await js(`!document.getElementById("anexoAud").hidden`), "áudio não anexou");
    await js(`document.getElementById("novoMsg").value="Explico no áudio"`); await clicar("#btMandar"); await espera(150);
    const m = await S(`s.mensagens.at(-1)`);
    ok(m.texto === "Explico no áudio" && m.envio && m.audio && /^audio\//.test(m.audio.tipo) && m.audio.hash.startsWith("sha256:") && m.audio.duracao >= 1, "mensagem " + JSON.stringify({ ...m, audio: m.audio && { ...m.audio, dados: "…" } }).slice(0, 160));
    ok(await js(`!!document.querySelector("#listaMsg audio") && !!document.querySelector("#listaMsg img[data-ver]")`), "conversa não mostra áudio e imagem");
    ok(await js(`document.getElementById("anexoImg").hidden && document.getElementById("anexoAud").hidden && !document.getElementById("novoMsg").value`), "composição não limpou");
    await foto("09-conversa-imagem-texto-audio.png");
  });

  await caso("T24 rascunhos automáticos: nota, mensagem, anexo, texto em edição e preferências voltam após recarregar", async () => {
    await abrir(PAG + "?novo=1&ferramentas=1&rev=REV-0001");
    await clicar('[data-modo="lado"]'); await espera(200);
    await js(`(()=>{const n=document.getElementById("nota"); n.value="Rascunho da nota"; n.dispatchEvent(new Event("input")); const m=document.getElementById("novoMsg"); m.value="Rascunho da conversa"; m.dispatchEvent(new Event("input"))})()`);
    await clicar("#btAnexar"); await espera(400);
    await clicar('[data-ferr="texto"]'); await traco(await pt(1, 0.5, 0.5), await pt(1, 0.5, 0.5), {}, 1);
    await cdp("Input.insertText", { text: "texto pela metade" }); await espera(500);
    ok((await js(`document.getElementById("rascInfo").textContent`)).includes("Rascunho salvo"), "sem aviso de rascunho salvo");
    await abrir(PAG + "?rev=REV-0001"); await espera(300);
    ok(await js(`document.getElementById("nota").value`) === "Rascunho da nota", "nota");
    ok(await js(`document.getElementById("novoMsg").value`) === "Rascunho da conversa", "mensagem");
    ok(await js(`!document.getElementById("anexoImg").hidden`), "anexo");
    ok(await js(`!document.getElementById("txtIn").hidden && document.getElementById("txtIn").value==="texto pela metade"`), "texto em edição");
    ok(await S(`T.modo==="lado" && T.marcando && T.ferr==="texto"`), "preferências");
    await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 }); await espera(100);
    ok(await S(`r.marcas(s.proposta).some(f=>f.texto==="texto pela metade")`), "texto recuperado não virou marcação");
  });

  await caso("T25 painel lateral: arrastar muda a largura, botão oculta, cartão recolhe — e fica lembrado", async () => {
    const w0 = await js(`document.getElementById("dir").getBoundingClientRect().width`);
    const a = await js(`(()=>{const r=document.getElementById("alcaDir").getBoundingClientRect(); return [r.left+r.width/2, r.top+r.height/2]})()`);
    await traco(a, [a[0] - 120, a[1]]);
    const w1 = await js(`document.getElementById("dir").getBoundingClientRect().width`);
    ok(Math.abs(w1 - w0 - 120) < 3, `largura ${w0}→${w1}`);
    await clicar('[data-abre="historico"]'); ok(await js(`document.querySelector('[data-card="historico"]').classList.contains("fechado")`), "não recolheu");
    await clicar("#btPainel"); await espera(100);
    ok(await js(`getComputedStyle(document.getElementById("dir")).display==="none"`), "não ocultou");
    const larg = await js(`document.getElementById("visores").getBoundingClientRect().width`);
    await abrir(PAG + "?rev=REV-0001"); await espera(200);
    ok(await js(`document.body.classList.contains("sem-dir")`), "ocultar não foi lembrado");
    ok(Math.abs((await js(`document.getElementById("visores").getBoundingClientRect().width`)) - larg) < 2, "área não aproveitou o espaço");
    await clicar("#btPainel"); await espera(100);
    ok(Math.abs((await js(`document.getElementById("dir").getBoundingClientRect().width`)) - w1) < 3, "largura não foi lembrada");
    ok(await js(`document.querySelector('[data-card="historico"]').classList.contains("fechado")`), "cartão recolhido não foi lembrado");
  });

  await caso("T26 nenhum texto cortado: computador, tablet paisagem e retrato, painel estreito", async () => {
    const telas = [[1440, 900, false], [1280, 800, true], [800, 1280, true], [1024, 768, true], [720, 900, false]];
    const achados = [];
    for (const [w, h, m] of telas) {
      await tela(w, h, m, 1); await abrir(PAG + "?novo=1&ferramentas=1"); await espera(200);
      for (const modo of ["marcar", "lado"]) { await clicar(`[data-modo="${modo}"]`); await espera(150); (await js(CORTADOS)).forEach((x) => achados.push(`${w}x${h} ${modo}: ${x}`)); }
      if (w <= 980) { await clicar("#btPainel"); await espera(300); (await js(CORTADOS)).forEach((x) => achados.push(`${w}x${h} gaveta: ${x}`)); }
    }
    await tela(1440, 900);
    ok(!achados.length, achados.slice(0, 6).join(" | "));
  });

  await caso("T27 prévia integrada: Estúdio SOL v11 com painéis do D7 + aba “Marcar alterações” + mensagem na conversa do Estúdio", async () => {
    await tela(1440, 900); await abrir(INTEGRADA); await espera(1500);
    ok(await js(`document.querySelector('meta[name="rf-versao"]').content`) === "11", "a prévia integrada não é a SOL v11");
    ok(await js(`document.body.classList.contains("ep-ativo")`), "painéis do D7 não ligaram");
    ok(await js(`!!document.querySelector('#abas [data-a="d6"]') && document.querySelector('#abas [data-a="d6"]').classList.contains("at")`), "aba Marcar alterações");
    const fr = await js(`!!D6NoEstudio.quadro && !D6NoEstudio.quadro.parentNode.hidden`); ok(fr, "quadro do D6 não abriu");
    // executa dentro do iframe do D6 (mundo isolado do quadro)
    const arv = await cdp("Page.getFrameTree"); const filho = arv.result.frameTree.childFrames?.find((f) => f.frame.url.includes("prototipo/index.html"));
    ok(filho, "frame do D6"); const mundo = await cdp("Page.createIsolatedWorld", { frameId: filho.frame.id, worldName: "teste" });
    const emD6 = async (expr) => (await cdp("Runtime.evaluate", { expression: expr, contextId: mundo.result.executionContextId, awaitPromise: true, returnByValue: true })).result?.result?.value;
    ok(await emD6(`document.body.classList.contains("marcando") && document.body.classList.contains("embutido")`), "D6 embutido com ferramentas");
    await emD6(`document.getElementById("btEnviar").click()`); await espera(700);
    await emD6(`(()=>{document.getElementById("novoMsg").value="Aumentar o botão verde"; document.getElementById("btMandar").click(); return true})()`); await espera(500);
    ok(await js(`[...document.querySelectorAll("#fio .m.d6-msg")].some(m=>m.textContent.includes("Aumentar o botão verde") && m.querySelector("img.d6-anexo"))`), "mensagem com imagem não chegou na conversa do Estúdio");
    // ocultar e reabrir o painel pelo D7 não recarrega o D6
    await js(`window.__w6 = D6NoEstudio.quadro.contentWindow; true`);
    await js(`EstudioPaineis.ocultar("conv")`); await espera(200); await js(`EstudioPaineis.reabrir("conv")`); await espera(200);
    ok(await js(`(()=>{const w=D6NoEstudio.quadro.contentWindow; return w===window.__w6 && w.SolD6.r().estado.mensagens.some(m=>m.texto==="Aumentar o botão verde")})()`), "D6 recarregou ou perdeu a mensagem");
    await js(`EstudioPaineis.ocultar("lado")`); await espera(300);
    await foto("10-previa-integrada-estudio.png");
    await js(`EstudioPaineis.reabrir("lado")`);
    ok(!(await js(`[...document.querySelectorAll("button")].some(b=>/^\s*publicar/i.test(b.textContent) && !b.disabled && b.offsetParent)`)), "botão publicar ativo");
  });

  } // fim do conjunto padrão
  await caso("T20 nenhum erro de JavaScript em toda a execução", async () => { ok(erros.length === 0, erros.join(" | ")); });
} finally {
  try { ws?.close(); } catch (_) {}
  ch.kill("SIGKILL"); await espera(300); try { rmSync(perfil, { recursive: true, force: true }); } catch (_) {}
}
for (const [r, n] of R) console.log(r, n);
const f = R.filter((x) => x[0] === "FAIL").length;
console.log(`\n${R.length - f}/${R.length} PASS`);
process.exit(f ? 1 : 0);

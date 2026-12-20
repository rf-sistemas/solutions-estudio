// Teste de ponta a ponta da etapa 4 (Navegar e capturar) no Chrome headless, protocolo DevTools, sem dependências.
// Uso: node aprovacao-visual/teste/captura-e2e.mjs [caminho do chrome] [--imagens]
// Serve a pasta do repositório por http local (127.0.0.1) só durante o teste. Não acessa a internet.
// Mouse, caneta (pointerType "pen" com pressão) e toque reais do Chrome.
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
const SO_V11 = args.includes("--so-v11");     // usado por integracao/ensaiar-sol-v11.sh (cópia do main + patches, servida por http)
const V11 = (process.env.SOL_V11_URL || "").replace(/\/?$/, "/");
const CHROME = args.find((a) => !a.startsWith("--")) || process.env.CHROME || "google-chrome";
const DIR_IMG = resolve(AQUI, "../imagens");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json" };
const srv = createServer((q, r) => {
  const cam = resolve(RAIZ, "." + decodeURIComponent(new URL(q.url, "http://x").pathname));
  if (!cam.startsWith(RAIZ) || !existsSync(cam) || statSync(cam).isDirectory()) { r.writeHead(404); return r.end("não achei"); }
  r.writeHead(200, { "content-type": TIPOS[extname(cam)] || "application/octet-stream" }); r.end(readFileSync(cam));
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const BASE = `http://127.0.0.1:${srv.address().port}/aprovacao-visual/`;
const CAP = BASE + "captura/index.html";
const INTEGRADA = BASE + "previa-integrada/index.html";

const perfil = mkdtempSync(join(tmpdir(), "d6c-"));
const porta = 9800 + Math.floor(Math.random() * 400);
const ch = spawn(CHROME, ["--headless=new", "--no-sandbox", "--disable-gpu", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required", `--remote-debugging-port=${porta}`, `--user-data-dir=${perfil}`, "--window-size=1440,900", "about:blank"], { stdio: "ignore" });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pend = new Map(); const erros = [];
async function ligar() {
  for (let i = 0; i < 60; i++) { try { const l = await (await fetch(`http://127.0.0.1:${porta}/json`)).json(); const p = l.find((x) => x.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (_) {} await espera(150); }
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
    if (d.method === "Runtime.exceptionThrown") erros.push(d.params.exceptionDetails?.exception?.description || "exceção");
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") erros.push(d.params.args?.map((a) => a.value).join(" ")); };
}
const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; pend.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
async function js(expr) { const r = await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || "erro no JS"); return r.result?.result?.value; }
async function aguardar(expr, ms = 6000) { for (let t = 0; t < ms; t += 100) { try { if (await js(expr)) return true; } catch (_) {} await espera(100); } throw new Error("tempo esgotado: " + expr.slice(0, 80)); }
async function abrir(url) { await cdp("Page.navigate", { url }); await espera(300); await aguardar("!!(window.SolCaptura && SolCaptura.pronto) || !!window.CapturaNoEstudio"); await espera(500); }
const clicar = (sel) => js(`(()=>{const b=document.querySelector(${JSON.stringify(sel)}); if(!b) throw new Error("não achei ${sel.replace(/"/g, "'")}"); if(b.disabled) throw new Error("desabilitado ${sel.replace(/"/g, "'")}"); b.click(); return true})()`);
const S = (expr) => js(`(()=>{const T=SolCaptura.T; return ${expr}})()`);
async function mouse(tipo, [x, y], extra = {}) { await cdp("Input.dispatchMouseEvent", { type: tipo, x, y, button: "left", buttons: tipo === "mouseReleased" ? 0 : 1, clickCount: 1, ...extra }); }
async function traco(a, b, extra = {}, passos = 8) {
  await mouse("mousePressed", a, extra);
  for (let k = 1; k <= passos; k++) await mouse("mouseMoved", [a[0] + (b[0] - a[0]) * k / passos, a[1] + (b[1] - a[1]) * k / passos], extra);
  await mouse("mouseReleased", b, extra); await espera(80);
}
async function toque(tipo, pontos) { await cdp("Input.dispatchTouchEvent", { type: tipo, touchPoints: pontos.map(([x, y], i) => ({ x, y, id: i + 1, radiusX: 4, radiusY: 4, force: 1 })) }); }
async function foto(nome) { if (!IMAGENS) return; const r = await cdp("Page.captureScreenshot", { format: "png" }); mkdirSync(DIR_IMG, { recursive: true }); writeFileSync(join(DIR_IMG, nome), Buffer.from(r.result.data, "base64")); }
async function tela(w, h, mobile = false, dpr = 1) { await cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile }); await cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile, maxTouchPoints: 10 }); }
const ret = (sel) => js(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return {x:r.left,y:r.top,w:r.width,h:r.height}})()`);
const centro = async (sel, fx = 0.5, fy = 0.5) => { const r = await ret(sel); return [r.x + r.w * fx, r.y + r.h * fy]; };
// pixel de uma imagem (data URL) na página
const pixel = (dadosExpr, x, y) => js(`(async()=>{const im=new Image(); im.src=${dadosExpr}; await im.decode(); const c=document.createElement('canvas'); c.width=im.width; c.height=im.height; const g=c.getContext('2d'); g.drawImage(im,0,0); return [...g.getImageData(${x},${y},1,1).data]})()`);
const shaPag = (dadosExpr) => js(`CapturaTela.sha256(${dadosExpr})`);
// PNG fictício (um "print") 60×40 azul/branco
function pngFicticio() {
  const W = 60, H = 40, linhas = [];
  for (let y = 0; y < H; y++) { const l = [0]; for (let x = 0; x < W; x++) l.push(x < 30 ? 47 : 250, x < 30 ? 107 : 250, 255); linhas.push(Buffer.from(l)); }
  const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const v of b) x = t[(x ^ v) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const bloco = (tp, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(tp), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco("IHDR", ihdr), bloco("IDAT", deflateSync(Buffer.concat(linhas))), bloco("IEND", Buffer.alloc(0))]);
}
const PNG = join(perfil, "print-ficticio.png"); writeFileSync(PNG, pngFicticio());
async function porArquivo(sel) { const d = await cdp("DOM.getDocument", { depth: 1 }); const n = await cdp("DOM.querySelector", { nodeId: d.result.root.nodeId, selector: sel }); await cdp("DOM.setFileInputFiles", { nodeId: n.result.nodeId, files: [PNG] }); }
// captura da aba simulada (o Chrome headless não tem tela): um "vídeo" com o sistema pintado de magenta no lugar exato do iframe
const STUB_TELA = `(()=>{ navigator.mediaDevices.getDisplayMedia = async () => { const d=2, c=document.createElement('canvas'); c.width=innerWidth*d; c.height=innerHeight*d; const g=c.getContext('2d');
  const pinta=()=>{ g.fillStyle='#000'; g.fillRect(0,0,c.width,c.height); const r=document.getElementById('sis').getBoundingClientRect(); g.fillStyle='#ff00ff'; g.fillRect(r.left*d,r.top*d,r.width*d,r.height*d); };
  pinta(); const iv=setInterval(pinta,40); const s=c.captureStream(25); s.getTracks()[0].addEventListener('ended',()=>clearInterval(iv)); const st=s.getTracks()[0].stop.bind(s.getTracks()[0]); s.getTracks()[0].stop=()=>{clearInterval(iv); window.__parouCaptura=true; st();}; return s; }; return true })()`;
const SEM_TELA = `(()=>{ navigator.mediaDevices.getDisplayMedia = async () => { const e=new Error('não'); e.name='NotSupportedError'; throw e; }; return true })()`;
const CORTADOS = `(()=>{const out=[];const W=innerWidth;
  const fora=(el)=>{for(let p=el;p&&p!==document.body;p=p.parentElement){const r=p.getBoundingClientRect(); if(r.right<=0||r.left>=W) return true; const cs=getComputedStyle(p); if(cs.display==="none"||cs.visibility==="hidden") return true;} return false;};
  for(const el of document.querySelectorAll("body *")){ if(["SCRIPT","STYLE","OPTION","CANVAS","SVG","PATH","TEXTAREA","INPUT","SELECT","AUDIO","IMG","IFRAME"].includes(el.tagName.toUpperCase())) continue;
    const temTexto=[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()); if(!temTexto) continue;
    const r=el.getBoundingClientRect(); if(!r.width||!r.height||fora(el)) continue;
    const cs=getComputedStyle(el); const corta=(cs.overflowX!=="visible"||cs.textOverflow==="ellipsis");
    if((corta&&el.scrollWidth>el.clientWidth+1)||r.right>W+1) out.push((el.id||el.className||el.tagName)+": "+el.textContent.trim().slice(0,30)); }
  return out;})()`;
const R = []; const caso = async (nome, fn) => { try { await fn(); R.push(["PASS", nome]); } catch (e) { R.push(["FAIL", nome + " — " + e.message]); } };
const ok = (c, m) => { if (!c) throw new Error(m); };

try {
  await ligar(); await cdp("Page.enable"); await cdp("Runtime.enable"); await cdp("DOM.enable");
  await tela(1440, 900);
  if (SO_V11) {
    await caso("C18 SOL v11 com a linha proposta: aba “Navegar e capturar”, link abre dentro e isolado, contexto do projeto, captura vai para a marcação", async () => {
      await cdp("Page.navigate", { url: V11 + "index.html" }); await espera(1500);
      ok(await js(`document.querySelector('meta[name="rf-versao"]').content`) === "11", "não é a SOL v11");
      await js(`document.getElementById("lDemo").click()`); await espera(1500);
      if (await js(`document.body.classList.contains("semdev")`)) await js(`document.getElementById("btDev").click()`);
      await aguardar(`!!document.querySelector('#abas [data-a="cap"]') && !!document.querySelector('#abas [data-a="d6"]')`);
      // o teste não abre o Sistema MR de verdade: aponta o endereço publicado do projeto da demonstração para o sistema fictício da cópia
      await js(`E.projeto.site = location.origin + "/aprovacao-visual/captura/sistema-exemplo/index.html"; true`);
      await js(`document.querySelector('#abas [data-a="cap"]').click(); true`);
      const W = `CapturaNoEstudio.quadro.contentWindow`;
      await aguardar(`${W}.SolCaptura && ${W}.SolCaptura.T.av && ${W}.document.getElementById("sis").src.includes("sistema-exemplo")`, 8000);
      ok(await js(`${W}.location.origin === location.origin && ${W}.SolCaptura.T.av.isolado && ${W}.document.getElementById("sis").contentDocument === null`), "origem/isolamento");
      ok(await js(`${W}.SolCaptura.T.deteccao.projeto === E.projeto.codigo && ${W}.SolCaptura.T.deteccao.versao === String(E.projeto.versao)`), "contexto do projeto não chegou: " + JSON.stringify(await js(`${W}.SolCaptura.T.deteccao`)));
      await js(`(()=>{const w=${W}; w.navigator.mediaDevices.getDisplayMedia = async () => { const c=w.document.createElement('canvas'); c.width=innerWidth; c.height=innerHeight; const g=c.getContext('2d'); setInterval(()=>{g.fillStyle='#19b97a'; g.fillRect(0,0,c.width,c.height)},40); return c.captureStream(25); }; return true})()`);
      await js(`${W}.document.getElementById("btCapturar").click(); true`);
      await aguardar(`${W}.document.getElementById("mCap").classList.contains("vis")`, 8000);
      await js(`${W}.document.getElementById("mMarcar").click(); true`);
      await aguardar(`document.body.classList.contains("d6-ativo") && D6NoEstudio.quadro.contentWindow.SolD6.T.ativa.startsWith("CAP-")`, 8000);
      ok(!(await js(`[...document.querySelectorAll("button")].some(b=>/^\\s*publicar/i.test(b.textContent) && !b.disabled && b.offsetParent)`)), "botão publicar ativo");
    });
  } else {
  await abrir(CAP); await js("localStorage.clear(); true"); await abrir(CAP);

  await caso("C01 abre o sistema DENTRO do Estúdio (não em outra aba) e detecta projeto e versão", async () => {
    await aguardar(`SolCaptura.T.deteccao && SolCaptura.T.pagina`);
    ok(await js(`document.getElementById("sis").contentDocument.title`) === "Sistema Exemplo · Início", "sistema não abriu no quadro");
    ok(await S(`T.deteccao.projeto==="EXE" && T.deteccao.versao==="12" && T.deteccao.confiavel`), "detecção errada: " + JSON.stringify(await S("T.deteccao")));
    ok(await S(`/página/.test(T.deteccao.fonte) && /Estúdio/.test(T.deteccao.fonte) && /cadastrado/.test(T.deteccao.fonte)`), "fontes não registradas");
    ok(await js(`document.getElementById("seloIso").textContent`) === "tela do Estúdio", "selo de leitura");
    ok(await js(`document.getElementById("btNovaAba").href`) === BASE + "captura/sistema-exemplo/index.html", "nova aba deve continuar disponível");
  });
  await caso("C02 navegar pelos links do próprio sistema; endereço, voltar e avançar acompanham", async () => {
    await js(`document.getElementById("sis").contentDocument.querySelector('a[href="clientes.html"]').click(); true`);
    await aguardar(`SolCaptura.T.url.endsWith("clientes.html") && document.getElementById("sis").contentDocument.title.includes("Clientes")`);
    ok(await js(`document.getElementById("url").value.endsWith("clientes.html")`), "endereço não acompanhou");
    ok(!(await js(`document.getElementById("btVoltar").disabled`)), "voltar desabilitado");
    await clicar("#btVoltar"); await aguardar(`document.getElementById("sis").contentDocument.title.includes("Início")`);
    await clicar("#btAvancar"); await aguardar(`document.getElementById("sis").contentDocument.title.includes("Clientes")`);
    await js(`document.getElementById("sis").contentDocument.querySelector('a[href="agenda.html"]').click(); true`);
    await aguardar(`document.getElementById("sis").contentDocument.title.includes("Agenda")`);
    ok(await S(`T.pagina===null && T.deteccao.projeto==="EXE" && !/página/.test(T.deteccao.fonte)`), "página sem meta deve cair para Estúdio + cadastro");
    await js(`document.getElementById("url").value="javascript:alert(1)"; document.getElementById("fUrl").requestSubmit(); true`); await espera(200);
    ok(await js(`document.getElementById("vazio").classList.contains("vis") && document.getElementById("seloIso").textContent==="bloqueado"`), "endereço perigoso não foi barrado");
    await js(`SolCaptura.abrirEndereco(${JSON.stringify(BASE + "captura/sistema-exemplo/index.html")}); true`); await aguardar(`document.getElementById("sis").contentDocument.title.includes("Início")`);
  });
  await caso("C03 alternar navegar/desenhar: desenhar não mexe no sistema; caneta S Pen com pressão; palma ignorada", async () => {
    const antes = await js(`document.getElementById("sis").contentDocument.body.innerHTML.length`);
    await clicar("#btDesenhar"); ok(await js(`document.body.classList.contains("desenhando")`), "modo desenhar");
    const bt = await centro("#sis", 0.5, 0.3);   // por cima do botão "Ver clientes"? desenhar não pode clicar no sistema
    await traco(await centro("#sis", 0.2, 0.25), await centro("#sis", 0.45, 0.4), { pointerType: "pen", force: 0.6 });
    await traco(await centro("#sis", 0.3, 0.5), await centro("#sis", 0.6, 0.55));   // mouse
    ok(await S(`T.tracos.length===2 && T.tracos[0].pontos.some(p=>p[2]>0)`), "traço de caneta sem pressão: " + JSON.stringify(await S("T.tracos.map(t=>t.pontos[1])")));
    await toque("touchStart", [await centro("#sis", 0.7, 0.6)]); await toque("touchMove", [await centro("#sis", 0.8, 0.7)]); await toque("touchEnd", []); await espera(100);
    ok(await S(`T.tracos.length===2`), "palma (toque depois da caneta) riscou");
    ok(await js(`document.getElementById("sis").contentDocument.title.includes("Início") && document.getElementById("sis").contentDocument.body.innerHTML.length===${antes}`), "o sistema mudou ao desenhar");
    await clicar("#btDesfazer"); ok(await S(`T.tracos.length===1`), "desfazer");
    await traco(await centro("#sis", 0.3, 0.5), await centro("#sis", 0.6, 0.55)); void bt;
    await foto("11-captura-desenhar.png");
  });
  await caso("C04 voltar a navegar com traços pede decisão; capturar guarda a tela LIMPA e os traços como marcação", async () => {
    await clicar("#btNavegar"); ok(await js(`document.getElementById("mNav").classList.contains("vis")`), "não perguntou");
    await clicar("#nContinuar"); ok(await js(`document.body.classList.contains("desenhando") && SolCaptura.T.tracos.length===2`), "continuar perdeu os traços");
    await clicar("#btNavegar"); await clicar("#nCapturar");
    await aguardar(`document.getElementById("mCap").classList.contains("vis")`);
    ok(await S(`T.captura.metodo==="dom" && T.captura.marcacoes.length===2 && T.tracos.length===0`), "captura/traços: " + JSON.stringify(await S("[T.captura.metodo,T.captura.marcacoes.length,T.tracos.length]")));
    ok(!(await js(`document.body.classList.contains("desenhando")`)), "não voltou a navegar");
    ok(await S(`T.captura.hash`) === await shaPag("SolCaptura.T.captura.dados"), "SHA-256 da original não confere");
    // a original é a tela do sistema (topo verde) e NÃO tem o traço vermelho
    const topo = await pixel("SolCaptura.T.captura.dados", 10, 10);
    ok(topo[1] > topo[0] && topo[1] > 60, "topo do sistema não apareceu na captura: " + topo);
    const m0 = await S(`T.captura.marcacoes[0].pontos[2]`);
    const px = await pixel("SolCaptura.T.captura.dados", Math.round(m0[0]), Math.round(m0[1]));
    ok(!(px[0] > 200 && px[1] < 100 && px[2] < 100), "o traço entrou na imagem original: " + px);
    await foto("12-captura-tela.png");
  });
  await caso("C05 região selecionada (mouse): recorte nos pixels reais, tela inteira guardada e ligada por hash", async () => {
    await clicar("#mRegiao"); ok(!(await js(`document.getElementById("mRegAcoes").classList.contains("oculto")`)), "modo região");
    await traco(await centro("#mCapIm", 0.1, 0.1), await centro("#mCapIm", 0.6, 0.5));
    ok(!(await js(`document.getElementById("mRegOk").disabled`)), "região não ficou pronta");
    const reg = await S(`T.regiao`); const cap = await S(`({w:T.captura.largura,h:T.captura.altura,hash:T.captura.hash})`);
    ok(Math.abs(reg.largura - cap.w * 0.5) < cap.w * 0.03 && Math.abs(reg.altura - cap.h * 0.4) < cap.h * 0.03, "região fora de escala: " + JSON.stringify([reg, cap]));
    await clicar("#mRegOk"); await espera(300);
    ok(await S(`T.captura.regiao && T.captura.original.hash===${JSON.stringify(cap.hash)} && T.captura.largura===${reg.largura}`), "recorte sem ligação com a original");
    ok(await S(`T.anexos.some(a=>a.hash===${JSON.stringify(cap.hash)} && a.tipo==="captura")`), "tela inteira não ficou guardada nos anexos");
    await foto("13-captura-regiao.png");
  });
  await caso("C06 enviar para a marcação: abre o D6 com a captura congelada (SHA-256 conferido) e os traços como marcação", async () => {
    const h = await S(`T.captura.hash`), nm = await S(`T.captura.marcacoes.length`);
    await clicar("#mMarcar");
    await aguardar(`(()=>{const w=SolCaptura.quadroD6()?.contentWindow; return w && w.SolD6 && w.SolD6.T.ativa.startsWith("CAP-")})()`, 8000);
    const r = await js(`(()=>{const w=SolCaptura.quadroD6().contentWindow, r=w.SolD6.r(), s=r.estado, v=r.versao(s.proposta); return {h:v.hash, frozen:Object.isFrozen(v), marc:r.marcas(v.id).length, aut:r.marcas(v.id).every(f=>f.autor==="ana"), tit:s.titulo, marcando:w.document.body.classList.contains("marcando")}})()`);
    ok(r.h === h && r.frozen, "imagem trocada ou não congelada"); ok(r.marc === nm && r.aut, `marcações ${r.marc}/${nm}`);
    ok(/EXE v12/.test(r.tit) && r.marcando, "título/ferramentas: " + JSON.stringify(r));
    await espera(400); await foto("14-captura-na-marcacao.png");
  });
  await caso("C07 a imagem marcada enviada no D6 volta como anexo do pedido", async () => {
    await js(`(()=>{const d=SolCaptura.quadroD6().contentDocument; d.getElementById("btEnviar").click(); return true})()`); await espera(600);
    await js(`(()=>{const d=SolCaptura.quadroD6().contentDocument; d.getElementById("novoMsg").value="Trocar a cor do botão"; d.getElementById("btMandar").click(); return true})()`);
    await aguardar(`SolCaptura.T.anexos.some(a=>a.tipo==="marcada")`);
    ok(await js(`document.getElementById("txt").value.includes("Trocar a cor do botão")`), "texto da marcação não veio para o pedido");
    await clicar("#btVoltarNav"); ok(!(await js(`document.getElementById("marc").classList.contains("vis")`)), "voltar à navegação");
  });
  await caso("C08 D6 recusa imagem adulterada (hash) e pessoa só leitura", async () => {
    const w = `SolCaptura.quadroD6().contentWindow`;
    const n0 = await js(`Object.keys(${w}.SolD6.T.revs).length`);
    await js(`(()=>{SolCaptura.quadroD6().contentWindow.postMessage({destino:"sol-d6",tipo:"importar",dados:{imagem:SolCaptura.T.anexos[0].dados,hash:"sha256:${"0".repeat(64)}"}}, location.origin); return true})()`); await espera(500);
    ok(await js(`Object.keys(${w}.SolD6.T.revs).length`) === n0, "importou imagem com hash errado");
    await js(`(()=>{const w=SolCaptura.quadroD6().contentWindow; w.postMessage({destino:"sol-d6",tipo:"pessoa",pessoa:"carla"}, location.origin); return true})()`); await espera(200);
    await js(`(()=>{SolCaptura.quadroD6().contentWindow.postMessage({destino:"sol-d6",tipo:"importar",dados:{imagem:SolCaptura.T.anexos[0].dados}}, location.origin); return true})()`); await espera(500);
    ok(await js(`Object.keys(${w}.SolD6.T.revs).length`) === n0, "leitura importou");
    await js(`(()=>{const s=document.getElementById("selPessoa"); s.value="carla"; s.dispatchEvent(new Event("change")); return true})()`);
    ok(await js(`document.getElementById("btEnviar").disabled && document.getElementById("btGravar").disabled`), "leitura pode enviar pedido");
    await clicar("#btCapturar"); await aguardar(`document.getElementById("mCap").classList.contains("vis")`);
    ok(await js(`document.getElementById("mMarcar").disabled`), "leitura pode mandar para marcação");
    await clicar("#mDescartar");
    await js(`(()=>{const s=document.getElementById("selPessoa"); s.value="ana"; s.dispatchEvent(new Event("change")); return true})()`);
  });
  await caso("C09 sistema isolado: sem acesso ao Estúdio; captura da aba recorta só o sistema e para na hora", async () => {
    await js(`(()=>{const s=document.getElementById("selComo"); s.value="isolado"; s.dispatchEvent(new Event("change")); return true})()`); await espera(700);
    ok(await js(`document.getElementById("sis").contentDocument===null && !/allow-same-origin/.test(document.getElementById("sis").getAttribute("sandbox"))`), "sistema isolado ainda lê/é lido");
    ok(await js(`document.getElementById("seloIso").textContent==="isolado" && document.getElementById("btVoltar").disabled`), "selo/voltar do isolado");
    ok(await S(`T.deteccao.confiavel && !/página/.test(T.deteccao.fonte)`), "isolado: detecção deve vir do Estúdio/cadastro");
    await js(STUB_TELA); await js(`window.__parouCaptura=false; true`);
    await clicar("#btCapturar"); await aguardar(`document.getElementById("mCap").classList.contains("vis")`, 8000);
    ok(await S(`T.captura.metodo==="tela"`), "não usou a captura da aba");
    ok(await js(`window.__parouCaptura`), "a captura da aba continuou ligada");
    const dims = await S(`[T.captura.largura,T.captura.altura]`); const r = await ret("#sis");
    ok(Math.abs(dims[0] - r.w * 2) <= 2 && Math.abs(dims[1] - r.h * 2) <= 2, "recorte do tamanho errado: " + dims + " vs " + [r.w * 2, r.h * 2]);
    for (const [x, y] of [[3, 3], [dims[0] - 3, dims[1] - 3], [dims[0] >> 1, dims[1] >> 1]]) { const p = await pixel("SolCaptura.T.captura.dados", x, y); ok(p[0] > 200 && p[1] < 60 && p[2] > 200, `pixel (${x},${y}) fora do sistema: ${p}`); }
    ok(await js(`document.getElementById("barra").style.visibility===""`), "barra ficou escondida depois da captura");
    await clicar("#mDescartar");
  });
  await caso("C10 navegador sem captura (tablet): orienta e cai no print; print entra com SHA-256", async () => {
    await js(SEM_TELA); await js(`window.__pediuPrint=false; document.getElementById("arqPrint").click=()=>{window.__pediuPrint=true}; true`);
    await clicar("#btCapturar"); await espera(300);
    ok(await js(`document.getElementById("mPrint").classList.contains("vis") && /Importar print/.test(document.getElementById("mPrintMotivo").textContent)`), "não abriu a folha do print");
    ok(await js(`/Win \\+ Shift \\+ S/.test(document.getElementById("mPrintDica").textContent)`), "dica do computador");
    await clicar("#mPrintArq"); ok(await js(`window.__pediuPrint && !document.getElementById("mPrint").classList.contains("vis")`), "não abriu o seletor");
    await porArquivo("#arqPrint"); await aguardar(`document.getElementById("mCap").classList.contains("vis")`);
    ok(await S(`T.captura.metodo==="print" && T.captura.largura===60 && T.captura.marcacoes.length===0`), "print errado");
    ok(await js(`!document.getElementById("mRegAcoes").classList.contains("oculto")`), "print deve abrir pronto para recortar");
    ok(await S(`T.captura.hash`) === await shaPag("SolCaptura.T.captura.dados"), "hash do print");
    await clicar("#mRegCancelar"); await clicar("#mAnexar"); ok(await S(`T.anexos.some(a=>a.tipo==="print")`), "print não anexou");
  });
  await caso("C11 colar print (Ctrl+V) também abre a captura", async () => {
    await js(`(async()=>{const b=(await new Promise(r=>{const c=document.createElement("canvas");c.width=120;c.height=80;const g=c.getContext("2d");g.fillStyle="#2f6bff";g.fillRect(0,0,120,80);g.fillStyle="#fff";g.fillRect(60,0,60,80);c.toBlob(r,"image/png")})); const dt=new DataTransfer(); dt.items.add(new File([b],"colado.png",{type:"image/png"})); document.body.focus(); document.dispatchEvent(new ClipboardEvent("paste",{clipboardData:dt,bubbles:true})); return true})()`);
    await aguardar(`document.getElementById("mCap").classList.contains("vis") && SolCaptura.T.captura.metodo==="print"`);
    await clicar("#mDescartar");
  });
  await caso("C12 pedido com imagem, texto e áudio; projeto divergente exige confirmação; nunca publica", async () => {
    await js(`window.__pedidos=[]; window.parent===window; true`);
    if (await js(`document.body.classList.contains("sem-ped")`)) await clicar("#btPedido");
    ok(!(await js(`document.body.classList.contains("sem-ped")`)), "pedido não abriu");
    await clicar("#btGravar"); await espera(1300); await clicar("#btGravar");
    await aguardar(`SolCaptura.T.anexos.some(a=>a.tipo==="audio" && /^data:audio\\//.test(a.dados))`);
    await js(`document.getElementById("txt").value="Na agenda, o botão Salvar some no tablet."; true`);
    const n = await S(`T.anexos.length`);
    // detecção divergente: Estúdio diz v13, página diz v12
    await js(`SolCaptura.T.estudio={projeto:"EXE",versao:"13",fonte:"Estúdio (pedido em prévia)"}; SolCaptura.T.pagina={projeto:"EXE",versao:"12"}; SolCaptura.T.deteccao=CapturaCore.detectarProjeto({pagina:SolCaptura.T.pagina,estudio:SolCaptura.T.estudio}); SolCaptura.T.confirmado=null; true`);
    await js(`(()=>{SolCaptura.T.deteccao.divergente; document.getElementById("btEnviar").click(); return true})()`); await espera(150);
    ok(await S(`T.enviados.length===0`) && /divergentes/.test(await js(`document.getElementById("aviso").textContent`)), "enviou sem confirmar o projeto");
    await js(`SolCaptura.T.confirmado={projeto:"EXE",versao:"12"}; true`);
    await clicar("#btEnviar");
    ok(await S(`T.enviados.length===1 && T.enviados[0].anexos===${n} && T.enviados[0].fonte==="confirmado pela pessoa" && T.anexos.length===0`), "pedido não registrado: " + JSON.stringify(await S("T.enviados")));
    ok(await S(`T.ultimoPedido.publicacao_autorizada===false && T.ultimoPedido.anexos.every(a=>/^sha256:/.test(a.hash))`), "pedido sem hash ou autorizando publicação");
    await foto("15-captura-pedido.png");
    await clicar("#btFecharPed");
  });
  await caso("C13 barra móvel (arrastar, inclusive sobre sistema isolado), presa na área, gruda na borda, oculta e volta (H), posição guardada", async () => {
    ok(await js(`document.getElementById("selComo").value`) === "isolado", "pré-condição: sistema isolado aberto");
    const a0 = await ret("#barra"), p = await ret("#palco");
    const em = await js(`(()=>{const e=document.elementFromPoint(${a0.x + 12},${a0.y + a0.h / 2}); return e.closest("#alca")?"alca":(e.id||e.tagName)})()`); ok(em === "alca", "alça coberta por: " + em);
    await traco([a0.x + 12, a0.y + a0.h / 2], [p.x + 300, p.y + 120], {}, 10);
    const a1 = await ret("#barra"); ok(Math.abs(a1.x - (p.x + 300 - 12)) < 6 && Math.abs(a1.y - (p.y + 120 - a0.h / 2)) < 6, "não moveu: " + JSON.stringify([a0, a1]));
    await traco([a1.x + 12, a1.y + a1.h / 2], [p.x - 400, p.y + p.h + 400], {}, 10);
    const a2 = await ret("#barra"); ok(a2.x >= p.x + 7 && a2.y + a2.h <= p.y + p.h - 7, "saiu da área: " + JSON.stringify(a2));
    await traco([a2.x + 12, a2.y + a2.h / 2], [p.x + 30, p.y + 40], {}, 10);
    const a3 = await ret("#barra"); ok(Math.round(a3.x - p.x) === 8 && Math.round(a3.y - p.y) === 8, "não grudou no canto: " + JSON.stringify([a3.x - p.x, a3.y - p.y]));
    await clicar("#btOcultar"); ok(await js(`getComputedStyle(document.getElementById("barra")).display==="none" && getComputedStyle(document.getElementById("mini")).display!=="none"`), "não ocultou");
    await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "h", code: "KeyH", text: "h" }); await cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "h", code: "KeyH" }); await espera(100);
    ok(await js(`getComputedStyle(document.getElementById("barra")).display!=="none"`), "H não mostrou a barra");
    await abrir(CAP);
    const a4 = await ret("#barra"), p4 = await ret("#palco"); ok(Math.round(a4.x - p4.x) === 8 && Math.round(a4.y - p4.y) === 8, "posição não ficou guardada");
    ok(await js(`document.getElementById("selComo").value`) === "isolado", "escolha 'abrir como' não ficou guardada");
    await js(`(()=>{const s=document.getElementById("selComo"); s.value="estudio"; s.dispatchEvent(new Event("change")); return true})()`); await espera(500);
  });
  await caso("C14 computador 1440: sem textos cortados", async () => {
    await abrir(CAP); const c = await js(CORTADOS); ok(!c.length, c.join(" | "));
    await js(`(()=>{document.body.classList.remove("sem-ped"); return true})()`); await espera(200);
    const c2 = await js(CORTADOS); ok(!c2.length, c2.join(" | ")); await foto("16-captura-computador.png");
  });
  await caso("C15 tablet Samsung (800×1280, toque, densidade 2): barra compacta, toque desenha, captura em pixels reais", async () => {
    await tela(800, 1280, true, 2); await abrir(CAP); await espera(300);
    const c = await js(CORTADOS); ok(!c.length, c.join(" | "));
    const b = await ret("#barra"), p = await ret("#palco"); ok(b.x >= p.x && b.x + b.w <= p.x + p.w + 1 && b.y + b.h <= p.y + p.h + 1, "barra fora da tela no tablet");
    const alt = await js(`Math.min(...[...document.querySelectorAll("#barra button:not(.cor)")].filter(x=>x.offsetParent).map(x=>x.getBoundingClientRect().height))`); ok(alt >= 44, "botões pequenos para o dedo: " + alt);
    await js(`SolCaptura.irDesenhar(); true`);
    await toque("touchStart", [await centro("#sis", 0.3, 0.3)]); for (let k = 1; k <= 6; k++) await toque("touchMove", [await centro("#sis", 0.3 + k * 0.05, 0.3 + k * 0.03)]); await toque("touchEnd", []); await espera(100);
    ok(await S(`T.tracos.length===1`), "toque não desenhou");
    await js(`SolCaptura.irNavegar("capturar"); true`); await aguardar(`document.getElementById("mCap").classList.contains("vis")`);
    const lw = await js(`document.getElementById("sis").contentDocument.documentElement.clientWidth`);
    ok(await S(`T.captura.largura`) === lw * 2, "captura sem densidade 2: " + (await S(`T.captura.largura`)) + " vs " + lw * 2);
    await foto("17-captura-tablet.png");
    await clicar("#mDescartar");
    await js(`document.body.classList.remove("sem-ped"); true`); await espera(200);
    const c2 = await js(CORTADOS); ok(!c2.length, "gaveta do pedido: " + c2.join(" | "));
    await tela(1440, 900);
  });
  await caso("C19 colar pelo botão (área de transferência): print vai direto para recortar e marcar", async () => {
    await cdp("Browser.grantPermissions", { permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"], origin: new URL(BASE).origin });
    await cdp("Page.bringToFront");
    await js(`(async()=>{const b=(await new Promise(r=>{const c=document.createElement("canvas");c.width=120;c.height=80;const g=c.getContext("2d");g.fillStyle="#2f6bff";g.fillRect(0,0,120,80);g.fillStyle="#fff";g.fillRect(60,0,60,80);c.toBlob(r,"image/png")})); await navigator.clipboard.write([new ClipboardItem({"image/png":b})]); return true})()`);
    await clicar("#btColar"); await aguardar(`document.getElementById("mCap").classList.contains("vis") && SolCaptura.T.captura.metodo==="print"`);
    ok(!(await js(`document.getElementById("mRegAcoes").classList.contains("oculto")`)), "não abriu no recorte");
    await traco(await centro("#mCapIm", 0.05, 0.05), await centro("#mCapIm", 0.45, 0.9));
    await clicar("#mRegMarcar");
    await aguardar(`(()=>{const w=SolCaptura.quadroD6()?.contentWindow; const r=w&&w.SolD6&&w.SolD6.r(); return r && document.getElementById("marc").classList.contains("vis") && /Região capturada/.test(r.versao(r.estado.proposta).rotulo)})()`, 8000);
    ok(await S(`T.anexos.filter(a=>a.tipo==="print").length>=1`), "original do print não ficou guardada");
    await clicar("#btVoltarNav");
  });
  await caso("C20 colar na área da folha (toque e segure → Colar) e recusa texto", async () => {
    await js(`SolCaptura.abrirFolhaPrint(""); true`); ok(await js(`document.getElementById("mPrint").classList.contains("vis")`), "folha");
    await js(`(()=>{const z=document.getElementById("zonaColar"); z.focus(); const dt=new DataTransfer(); dt.setData("text/plain","oi"); z.dispatchEvent(new ClipboardEvent("paste",{clipboardData:dt,bubbles:true,cancelable:true})); return true})()`); await espera(100);
    ok(await js(`/não é imagem/.test(document.getElementById("aviso").textContent) && !document.getElementById("zonaColar").textContent.includes("oi")`), "aceitou texto");
    await js(`(async()=>{const b=(await new Promise(r=>{const c=document.createElement("canvas");c.width=120;c.height=80;const g=c.getContext("2d");g.fillStyle="#2f6bff";g.fillRect(0,0,120,80);g.fillStyle="#fff";g.fillRect(60,0,60,80);c.toBlob(r,"image/png")})); const dt=new DataTransfer(); dt.items.add(new File([b],"print.png",{type:"image/png"})); document.getElementById("zonaColar").dispatchEvent(new ClipboardEvent("paste",{clipboardData:dt,bubbles:true,cancelable:true})); return true})()`);
    await aguardar(`document.getElementById("mCap").classList.contains("vis") && !document.getElementById("mPrint").classList.contains("vis")`);
    await clicar("#mRegInteira");
    await aguardar(`document.getElementById("marc").classList.contains("vis")`); await clicar("#btVoltarNav");
  });
  await caso("C21 Android “Compartilhar → Solutions” (share target): o print chega pela folha de compartilhar e abre pronto para recortar", async () => {
    await abrir(CAP);
    ok(await js(`fetch("manifest.webmanifest").then(r=>r.json()).then(m=>m.share_target.method==="POST" && m.share_target.params.files[0].name==="prints" && m.icons.some(i=>i.sizes==="512x512"))`), "manifest sem share_target");
    await aguardar(`navigator.serviceWorker.ready.then(()=>true)`, 8000);
    if (!(await js(`!!navigator.serviceWorker.controller`))) { await abrir(CAP); await aguardar(`!!navigator.serviceWorker.controller`, 8000); }
    // o Android envia um formulário multipart para a ação do share_target; aqui o mesmo envio é feito por um formulário
    await js(`(()=>{const f=document.createElement("form"); f.id="fShare"; f.method="POST"; f.enctype="multipart/form-data"; f.action="compartilhar"; f.innerHTML='<input type="file" name="prints"><input name="titulo" value="Tela do agendamento">'; document.body.appendChild(f); return true})()`);
    await porArquivo("#fShare input[type=file]");
    await js(`document.getElementById("fShare").submit(); true`); await espera(800);
    await aguardar(`!!(window.SolCaptura && SolCaptura.T.captura && SolCaptura.T.captura.metodo==="compartilhado")`, 8000);
    ok(await js(`document.getElementById("mCap").classList.contains("vis") && !document.getElementById("mRegAcoes").classList.contains("oculto") && !location.search.includes("compartilhado")`), "não abriu no recorte ou endereço sujo");
    ok(await js(`document.getElementById("txt").value.includes("Tela do agendamento")`), "texto compartilhado não entrou no pedido");
    ok(await js(`caches.open("sol-compartilhado-v1").then(c=>c.keys()).then(k=>k.length===0)`), "o print ficou no cache depois de aberto");
    ok(await S(`T.captura.hash`) === await shaPag("SolCaptura.T.captura.dados"), "hash");
    await foto("20-print-compartilhado.png");
    await clicar("#mDescartar");
  });
  await caso("C22 Dell 2 em 1: alvos crescem com dedo/caneta e voltam com o mouse; Ctrl+Z desfaz; A grava áudio pela barra", async () => {
    await mouse("mousePressed", await centro(".top", 0.5, 0.5)); await mouse("mouseReleased", await centro(".top", 0.5, 0.5)); await espera(150);
    const h0 = await js(`document.getElementById("btCapturar").getBoundingClientRect().height`);
    await cdp("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 10 });
    await toque("touchStart", [await centro(".top", 0.5, 0.5)]); await toque("touchEnd", []); await espera(150);
    ok(await js(`document.body.classList.contains("toque")`), "toque não ligou alvos grandes");
    const h1 = await js(`document.getElementById("btCapturar").getBoundingClientRect().height`); ok(h1 >= 46 && h1 > h0, `alvo ${h0} → ${h1}`);
    await cdp("Emulation.setTouchEmulationEnabled", { enabled: false });
    await mouse("mousePressed", await centro(".top", 0.5, 0.5)); await mouse("mouseReleased", await centro(".top", 0.5, 0.5)); await espera(150);
    ok(!(await js(`document.body.classList.contains("toque")`)) && await js(`document.getElementById("btCapturar").getBoundingClientRect().height`) === h0, "mouse não voltou ao normal");
    await js(`SolCaptura.irDesenhar(); true`); await traco(await centro("#sis", 0.2, 0.2), await centro("#sis", 0.5, 0.3));
    const tecla = async (key, code, mod = 0) => { await cdp("Input.dispatchKeyEvent", { type: "keyDown", key, code, modifiers: mod, text: mod ? undefined : key }); await cdp("Input.dispatchKeyEvent", { type: "keyUp", key, code, modifiers: mod }); await espera(120); };
    await tecla("z", "KeyZ", 2); ok(await S(`T.tracos.length===0`), "Ctrl+Z não desfez");
    await js(`SolCaptura.irNavegar(); true`);
    const n0 = await S(`T.anexos.length`);
    await tecla("a", "KeyA"); await espera(1200); ok(await js(`document.getElementById("btAudioB").classList.contains("grav")`), "A não começou a gravar: " + await js(`document.getElementById("aviso").textContent + " / " + (document.activeElement && document.activeElement.id)`));
    await tecla("a", "KeyA"); await aguardar(`SolCaptura.T.anexos.length===${n0 + 1} && SolCaptura.T.anexos.at(-1).tipo==="audio"`);
    ok(await js(`document.getElementById("nAnexosB").textContent`) === String(n0 + 1), "contador da barra");
    await clicar("#btPedidoB"); ok(!(await js(`document.body.classList.contains("sem-ped")`)), "Pedido pela barra não abriu");
    await clicar("#btFecharPed");
  });
  await caso("C23 Galaxy Tab (Android, toque): sem captura da aba, a folha mostra Compartilhar, Colar e Galeria", async () => {
    await cdp("Emulation.setUserAgentOverride", { userAgent: "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36" });
    await tela(1280, 800, true, 2); await abrir(CAP);
    ok(await S(`T.perfil.perfil==="tablet" && !T.perfil.capturaDireta`), "perfil: " + JSON.stringify(await S("T.perfil")));
    await js(`(()=>{const s=document.getElementById("selComo"); s.value="isolado"; s.dispatchEvent(new Event("change")); return true})()`); await espera(500);
    await js(SEM_TELA); await clicar("#btCapturar"); await espera(300);
    ok(await js(`document.getElementById("mPrint").classList.contains("vis") && /Compartilhar/.test(document.getElementById("mPrintDica").textContent) && document.getElementById("mPrintArqT").textContent==="Escolher da galeria"`), "folha do tablet");
    const c = await js(CORTADOS); ok(!c.length, c.join(" | "));
    await foto("21-tablet-trazer-print.png");
    await clicar("#mPrintFechar");
    await js(`(()=>{const s=document.getElementById("selComo"); s.value="estudio"; s.dispatchEvent(new Event("change")); return true})()`);
    await cdp("Emulation.setUserAgentOverride", { userAgent: "" }); await tela(1440, 900); await abrir(CAP);
  });
  await caso("C16 Estúdio (prévia integrada SOL v11): “Abrir o sistema publicado” abre dentro, isolado; captura vai para Marcar alterações; pedido entra na conversa", async () => {
    await tela(1440, 900); await cdp("Page.navigate", { url: INTEGRADA + "?aba=previa" }); await aguardar(`!!window.CapturaNoEstudio && !!document.querySelector('#devc a') && E.projeto && E.projeto.codigo==="EXE"`, 10000); await espera(400);
    ok(await js(`[...document.querySelectorAll('#abas button')].map(b=>b.dataset.a).slice(0,2).join()`) === "d6,cap", "abas D6 e captura");
    await js(`[...document.querySelectorAll('#devc a')].find(a=>/Abrir o sistema publicado/.test(a.textContent)).click(); true`);
    const W = `CapturaNoEstudio.quadro.contentWindow`;
    await aguardar(`${W}.SolCaptura && ${W}.SolCaptura.T.av && ${W}.document.getElementById("sis").src.includes("sistema-exemplo")`, 8000);
    ok(await js(`document.body.classList.contains("cap-ativo") && !document.querySelector(".cap-quadro").hidden`), "não abriu na aba");
    ok(await js(`${W}.SolCaptura.T.av.isolado && ${W}.document.getElementById("sis").contentDocument===null`), "no Estúdio o sistema deve abrir isolado");
    ok(await js(`${W}.SolCaptura.T.deteccao.projeto==="EXE" && ${W}.SolCaptura.T.deteccao.versao==="12" && /Estúdio/.test(${W}.SolCaptura.T.deteccao.fonte)`), "detecção pelo Estúdio");
    await foto("18-estudio-navegar.png");
    // captura da aba (simulada) → aba Marcar alterações com a revisão CAP
    await js(`(()=>{const w=${W}; w.navigator.mediaDevices.getDisplayMedia = async () => { const c=w.document.createElement('canvas'); c.width=innerWidth; c.height=innerHeight; const g=c.getContext('2d'); const iv=setInterval(()=>{g.fillStyle='#19b97a'; g.fillRect(0,0,c.width,c.height)},40); const s=c.captureStream(25); return s; }; return true})()`);
    await js(`${W}.document.getElementById("btCapturar").click(); true`);
    await aguardar(`${W}.document.getElementById("mCap").classList.contains("vis")`, 8000);
    ok(await js(`${W}.SolCaptura.T.captura.metodo`) === "tela", "método no Estúdio");
    await js(`${W}.document.getElementById("mMarcar").click(); true`);
    await aguardar(`document.body.classList.contains("d6-ativo") && D6NoEstudio.quadro.contentWindow.SolD6.T.ativa.startsWith("CAP-")`, 8000);
    ok(!(await js(`document.body.classList.contains("cap-ativo")`)), "aba captura continuou ativa");
    await espera(300); await foto("19-estudio-captura-marcacao.png");
    // pedido → conversa
    await js(`document.querySelector('#abas [data-a="cap"]').click(); true`); await espera(200);
    await js(`(()=>{const d=${W}.document; d.getElementById("txt").value="Pedido de teste da etapa 4"; d.getElementById("btEnviar").click(); return true})()`); await espera(300);
    ok(await js(`[...document.querySelectorAll("#fio .cap-msg")].some(m=>m.textContent.includes("Pedido de teste da etapa 4") && m.textContent.includes("EXE v12"))`), "pedido não chegou na conversa");
    ok(!(await js(`[...document.querySelectorAll("button")].some(b=>/^\\s*publicar/i.test(b.textContent) && !b.disabled && b.offsetParent)`)), "botão publicar ativo");
    // as outras abas do Estúdio continuam funcionando
    await js(`document.querySelector('#abas [data-a="previa"]').click(); true`); await espera(200);
    ok(await js(`!document.body.classList.contains("cap-ativo") && !document.body.classList.contains("d6-ativo") && getComputedStyle(document.getElementById("devc")).display!=="none"`), "aba Prévia do Estúdio não voltou");
  });
  } // fim do conjunto padrão
  await caso("C17 nenhum erro de JavaScript em toda a execução", async () => { ok(erros.length === 0, erros.join(" | ")); });
} finally {
  try { ws?.close(); } catch (_) {}
  ch.kill("SIGKILL"); srv.close(); await espera(300); try { rmSync(perfil, { recursive: true, force: true }); } catch (_) {}
}
for (const [r, n] of R) console.log(r, n);
const f = R.filter((x) => x[0] === "FAIL").length;
console.log(`\n${R.length - f}/${R.length} PASS`);
process.exit(f ? 1 : 0);

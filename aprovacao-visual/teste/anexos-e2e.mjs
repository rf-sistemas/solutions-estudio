// D6 · Demanda nº 20, etapa 6 — integridade dos anexos no navegador de verdade (Chrome headless, protocolo DevTools, sem dependências).
// Uso: node aprovacao-visual/teste/anexos-e2e.mjs [caminho do chrome]
//      SOL_URL=http://.../ node aprovacao-visual/teste/anexos-e2e.mjs --so-sol   → Estúdio integrado (cópia do main + patch da etapa 6)
// A marcação e a captura do D6 rodam dentro de uma página "Estúdio" mínima (mesma origem) que só escuta o postMessage.
// O que sai delas é passado aos adaptadores do D4 (be0b5be, lido do git, sem alterar) e ao Anexos do D8 (d65ff96, idem, no navegador).
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync, existsSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname, extname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";
import { createRequire } from "node:module";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, "../..");
const require = createRequire(import.meta.url);
const I = require("../anexos/integridade-anexos.js");
const args = process.argv.slice(2);
const SO_SOL = args.includes("--so-sol");
const SOL = (process.env.SOL_URL || "").replace(/\/?$/, "/");
const CHROME = args.find((a) => !a.startsWith("--")) || process.env.CHROME || "google-chrome";
const tmp = mkdtempSync(join(tmpdir(), "d6anx-"));
const git = (ref, cam) => { try { return execFileSync("git", ["-C", RAIZ, "show", `${ref}:${cam}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch (_) { return null; } };
const D4_TXT = git(process.env.D4_REF || "be0b5be", "joana-estudio-d4/adaptador/canal-joana-d4.mjs");
const D8_TXT = git(process.env.D8_REF || "d65ff96", "estudio-integrado/cliente-estudio.js");
if (D4_TXT) writeFileSync(join(tmp, "canal-joana-d4.mjs"), D4_TXT);
const D4 = D4_TXT ? await import(pathToFileURL(join(tmp, "canal-joana-d4.mjs")).href) : null;

const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".webmanifest": "application/manifest+json" };
const host = (src) => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Estúdio mínimo (teste)</title></head><body style="margin:0">
<iframe id="q" src="${src}" style="width:1280px;height:800px;border:0"></iframe>
<script>window.__msgs=[];addEventListener("message",(e)=>{if(e.origin===location.origin&&e.data&&/^sol-d6/.test(e.data.origem||""))__msgs.push(e.data);});</script></body></html>`;
const PAGINAS = {
  "/__marcacao.html": host("/aprovacao-visual/prototipo/index.html?embutido=1&novo=1"),
  "/__captura.html": host("/aprovacao-visual/captura/index.html?embutido=1"),
  "/__d8.html": `<!DOCTYPE html><meta charset="utf-8"><script src="/__d8/cliente-estudio.js"></script><script src="/aprovacao-visual/anexos/integridade-anexos.js"></script><body>D8</body>`,
};
const srv = createServer((q, r) => {
  const p = new URL(q.url, "http://x").pathname;
  if (PAGINAS[p]) { r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return r.end(PAGINAS[p]); }
  if (p === "/__d8/cliente-estudio.js" && D8_TXT) { r.writeHead(200, { "content-type": TIPOS[".js"] }); return r.end(D8_TXT); }
  const cam = resolve(RAIZ, "." + decodeURIComponent(p));
  if (!cam.startsWith(RAIZ) || !existsSync(cam) || statSync(cam).isDirectory()) { r.writeHead(404); return r.end("não achei"); }
  r.writeHead(200, { "content-type": TIPOS[extname(cam)] || "application/octet-stream" }); r.end(readFileSync(cam));
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const porta = 9300 + Math.floor(Math.random() * 400);
const ch = spawn(CHROME, ["--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", `--remote-debugging-port=${porta}`, `--user-data-dir=${tmp}/perfil`, "--window-size=1440,900", "about:blank"], { stdio: "ignore" });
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
const ir = async (url) => { await cdp("Page.navigate", { url }); await espera(400); };
const sha = (b) => createHash("sha256").update(b).digest("hex");
const bytesDe = (d) => Buffer.from(I.lerDataUrl(d).bytes);
const W = `document.getElementById("q").contentWindow`;
const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const y of b) x = t[(x ^ y) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
function png(w, h) {   // tela fictícia: faixa azul no topo, fundo claro
  const linhas = []; for (let y = 0; y < h; y++) { const l = Buffer.alloc(1 + w * 4); for (let x = 0; x < w; x++) l.set(y < 12 ? [10, 42, 107, 255] : [243, 247, 255, 255], 1 + x * 4); linhas.push(l); }
  const ch = (t, d) => { const c = Buffer.alloc(4); c.writeUInt32BE(crc(Buffer.concat([Buffer.from(t), d]))); const l = Buffer.alloc(4); l.writeUInt32BE(d.length); return Buffer.concat([l, Buffer.from(t), d, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ch("IHDR", ih), ch("IDAT", deflateSync(Buffer.concat(linhas))), ch("IEND", Buffer.alloc(0))]);
}
const WEBM = "data:audio/webm;codecs=opus;base64," + readFileSync(join(AQUI, "amostras/chrome-mediarecorder.webm")).toString("base64");   // áudio real do MediaRecorder (I-1)

if (!SO_SOL) {
  await caso("A01 marcação real: “mensagem” sem mudança + “anexos” (original, marcada, áudio, texto, projeto/versão), SHA-256 dos bytes", async () => {
    await ir(BASE + "/__marcacao.html");
    await aguardar(`${W}.SolD6 && ${W}.SolD6.pronto && __msgs.some(m=>m.tipo==="pronto")`, 15000);
    await aguardar(`(()=>{const w=${W};const v=w.SolD6.r().versao(w.SolD6.r().estado.proposta);return v && [...w.document.images].some(i=>i.src===v.imagem && i.complete)})()`, 8000).catch(() => {});
    await espera(800);
    // G-10: a versão de exemplo semeada agora tem o hash dos bytes
    const v = await js(`(()=>{const r=${W}.SolD6.r(), v=r.versao(r.estado.proposta); return {hash:v.hash, imagem:v.imagem, id:v.id, projeto:r.estado.projeto}})()`);
    ok(v.hash === "sha256:" + sha(bytesDe(v.imagem)), "hash da versão não é o dos bytes: " + v.hash);
    // a tela de exemplo é SVG (fictícia): o canal não aceita SVG → a original fica PRESERVADA com aviso claro; marcada e áudio seguem
    await js(`(()=>{const w=${W}; w.document.getElementById("btAnexar").click(); return true})()`);
    await aguardar(`!!${W}.SolD6.T.pend.img`, 6000);
    await js(`(()=>{const w=${W}; w.document.getElementById("novoMsg").value="tela de exemplo em SVG"; w.document.getElementById("btMandar").click(); return true})()`);
    await aguardar(`__msgs.some(m=>m.tipo==="anexos")`, 8000);
    const ps = await js(`__msgs.find(m=>m.tipo==="anexos").dados`);
    ok(!ps.completo && ps.preservados.length === 1 && ps.preservados[0].papel === "original" && /SVG/.test(ps.preservados[0].motivo) && ps.preservados[0].dados === v.imagem, "SVG: " + JSON.stringify(ps.avisos));
    ok(ps.anexos.length === 1 && ps.anexos[0].papel === "marcada", "a marcada (PNG) seguiu");
    await aguardar(`/SVG/.test(${W}.document.getElementById("aviso").textContent) && ${W}.document.getElementById("aviso").className.includes("erro")`, 3000);
    // agora com uma tela de verdade (print PNG importado pelo botão da própria ferramenta)
    const arq = join(tmp, "print-ficticio.png"); writeFileSync(arq, png(160, 100));
    const doc = await cdp("DOM.getDocument", { depth: -1, pierce: true });
    const acha = (n) => n.nodeName === "IFRAME" ? n.contentDocument : (n.children || []).map(acha).find(Boolean);
    const docQ = acha(doc.result.root); const inp = await cdp("DOM.querySelector", { nodeId: docQ.nodeId, selector: "#arquivo" });
    await cdp("DOM.setFileInputFiles", { nodeId: inp.result.nodeId, files: [arq] });
    await aguardar(`!!${W}.document.getElementById("mImp")`, 5000); await js(`${W}.document.getElementById("mImp").click(); true`);
    await aguardar(`(()=>{const r=${W}.SolD6.r(); return r.versao(r.estado.proposta).imagem.startsWith("data:image/png")})()`, 5000); await espera(900);
    const vp = await js(`(()=>{const r=${W}.SolD6.r(), v=r.versao(r.estado.proposta); return {hash:v.hash, imagem:v.imagem, id:v.id, projeto:r.estado.projeto}})()`);
    ok(vp.hash === "sha256:" + sha(png(160, 100)), "G-10: hash do print importado não é o dos bytes do arquivo");
    Object.assign(v, vp);
    await js(`__msgs.length=0; (()=>{const w=${W}; w.document.getElementById("btAnexar").click(); return true})()`);
    await aguardar(`!!${W}.SolD6.T.pend.img`, 6000);
    await js(`(async()=>{const w=${W}, I=w.IntegridadeAnexosD6, d=${JSON.stringify(WEBM)}; w.SolD6.T.pend.audio={dados:d, hash:await I.hashD6(d), duracao:2.4}; w.document.getElementById("novoMsg").value="Aumentar o contraste do título (teste fictício)"; w.document.getElementById("btMandar").click(); return true})()`);
    await aguardar(`__msgs.some(m=>m.tipo==="anexos")`, 8000);
    const ms = await js(`__msgs.filter(m=>m.tipo==="mensagem"||m.tipo==="anexos")`);
    const msg = ms.find((m) => m.tipo === "mensagem").dados, p = ms.find((m) => m.tipo === "anexos").dados;
    ok(ms[0].tipo === "mensagem", "a mensagem de antes continua vindo primeiro");
    ok(typeof msg.imagem === "string" && typeof msg.audio === "string", "formato da mensagem mudou");
    ok(msg.hash_marcada === "sha256:" + sha(bytesDe(msg.imagem)), "G-10: hash_marcada não é o dos bytes");
    ok(p.formato === "sol.anexos-d6/1" && p.completo && p.publicacao_autorizada === false, "pacote: " + JSON.stringify(p.avisos));
    ok(JSON.stringify(p.anexos.map((a) => a.papel)) === '["original","marcada","audio"]', "papéis: " + p.anexos.map((a) => a.papel));
    ok(p.anexos[0].sha256 === sha(bytesDe(v.imagem)) && p.anexos[1].sha256 === sha(bytesDe(msg.imagem)) && p.anexos[2].sha256 === sha(bytesDe(WEBM)), "bytes do pacote ≠ originais");
    ok(p.anexos[1].hash_original === p.anexos[0].hash, "marcada sem referência à original");
    ok(p.texto.includes("contraste") && p.projeto === v.projeto && p.referencia.versao_d6 === v.id && p.referencia.hash_versao === v.hash, "texto/projeto/versão: " + JSON.stringify(p.referencia));
    ok((await I.conferirPacote(p)).ok, "conferência do pacote recebido");
    if (D4) {   // item 7: o arquivo que o adaptador do D4 recebe tem os mesmos bytes
      const s = D4.dePedidoCapturaD6(I.paraPedidoD4(p)); ok((await I.conferirSaidaD4(p, s)).ok && s.anexos.length === 3, "D4 pedido: bytes diferentes");
      const m = I.paraMensagemD4(p), s2 = D4.deMensagemD6(m.mensagem, m.pacote);
      ok(s2.anexos.length === 2 && sha(Buffer.from(s2.anexos[0].dados, "base64")) === p.anexos[1].sha256 && sha(Buffer.from(s2.anexos[1].dados, "base64")) === p.anexos[2].sha256, "D4 mensagem: bytes diferentes");
      ok(m.fora.length === 1 && m.fora[0].papel === "original", "fora");
    }
  });

  await caso("A02 pacote do canal com imagens (comImagens:true): o deMensagemD6 do D4 recebe a imagem marcada e o áudio, iguais", async () => {
    await js(`__msgs.length=0; ${W}.postMessage({destino:"sol-d6", tipo:"pacote", comImagens:true}, location.origin); true`);
    await aguardar(`__msgs.some(m=>m.tipo==="pacote")`, 5000);
    const pk = await js(`__msgs.find(m=>m.tipo==="pacote").dados`);
    ok(pk.envios.length && pk.envios.every((e) => e.imagem.startsWith("data:image/")), "pacote ainda com ref:");
    const m = pk.mensagens.at(-1);
    ok(m.envio && m.audio && m.audio.dados.startsWith("data:audio/"), "mensagem sem envio/áudio no pacote");
    if (D4) {
      const s = D4.deMensagemD6(m, pk);
      ok(s.anexos.length === 2, "D4 recebeu " + s.anexos.length);
      const e = pk.envios.find((x) => x.id === m.envio);
      ok(sha(Buffer.from(s.anexos[0].dados, "base64")) === sha(bytesDe(e.imagem)) && sha(Buffer.from(s.anexos[1].dados, "base64")) === sha(bytesDe(m.audio.dados)), "bytes diferentes");
      ok(s.anexos[0].hash_original === e.hash_original.replace(/^sha256:/, ""), "hash_original");
    }
    // sem comImagens continua como antes (ref:), para não pesar quem não precisa
    await js(`__msgs.length=0; ${W}.postMessage({destino:"sol-d6", tipo:"pacote"}, location.origin); true`);
    await aguardar(`__msgs.some(m=>m.tipo==="pacote")`, 5000);
    ok(await js(`__msgs.find(m=>m.tipo==="pacote").dados.envios.every(e=>e.imagem.startsWith("ref:"))`), "pacote sem imagens mudou");
  });

  await caso("A03 captura real: pedido com original + recorte + áudio + texto longo → “anexos” completo; hashes do pedido já são dos bytes", async () => {
    await ir(BASE + "/__captura.html");
    await aguardar(`${W}.SolCaptura && ${W}.SolCaptura.pronto`, 15000); await espera(600);
    const longo = "Ajustar o espaçamento da agenda. ".repeat(160);
    await js(`(async()=>{const w=${W}, CT=w.CapturaTela, T=w.SolCaptura.T;
      const cv=w.document.createElement("canvas"); cv.width=120; cv.height=80; const g=cv.getContext("2d"); g.fillStyle="#2f6bff"; g.fillRect(0,0,120,80); g.fillStyle="#fff"; g.fillRect(10,10,40,20);
      const o=cv.toDataURL("image/png"), ho=await CT.sha256(o); const rc=await CT.recortar(o,{x:10,y:10,largura:40,altura:20});
      T.anexos=[{tipo:"captura",nome:"Tela inteira (original)",dados:o,hash:ho,largura:120,altura:80,origem:{url:"x",metodo:"dom"}},
        {tipo:"regiao",nome:"Região",dados:rc.dados,hash:rc.hash,largura:40,altura:20,origem:{hash_original:ho,regiao:{x:10,y:10,largura:40,altura:20}}},
        {tipo:"audio",nome:"Áudio",dados:${JSON.stringify(WEBM)},hash:await CT.sha256(${JSON.stringify(WEBM)}),duracao:2}];
      T.confirmado={projeto:"EXE",versao:"12"}; w.document.getElementById("txt").value=${JSON.stringify(longo)}; __msgs.length=0;
      w.document.getElementById("btEnviar").click(); return true})()`);
    await aguardar(`__msgs.some(m=>m.tipo==="anexos")`, 8000);
    const ped = await js(`__msgs.find(m=>m.tipo==="pedido").dados`), p = await js(`__msgs.find(m=>m.tipo==="anexos").dados`);
    ok(ped.anexos.every((a) => a.hash === "sha256:" + sha(bytesDe(a.dados))), "G-10: hash do pedido não é o dos bytes");
    ok(ped.anexos[1].origem.hash_original === ped.anexos[0].hash, "recorte não aponta para a original");
    ok(p.completo && JSON.stringify(p.anexos.map((a) => a.papel)) === '["original","recorte","audio","texto"]', "papéis: " + p.anexos.map((a) => a.papel) + " " + JSON.stringify(p.avisos));
    ok(p.projeto === "EXE" && p.versao === "12" && p.anexos[1].regiao && p.anexos[1].hash_original === p.anexos[0].hash, "projeto/versão/recorte");
    ok(ped.texto.length === 4000 && p.texto.length <= 3800 && Buffer.from(bytesDe(p.anexos[3].dados)).toString("utf8") === longo.trim(), "texto longo: o pedido cortava em 4000; o pacote leva inteiro");
    ok(p.avisos.some((a) => a.codigo === "texto_longo"), "sem aviso do texto longo");
    if (D4) { const s = D4.dePedidoCapturaD6(I.paraPedidoD4(p)); ok((await I.conferirSaidaD4(p, s)).ok && s.anexos.length === 4, "D4: bytes diferentes"); ok(s.texto.endsWith("[projeto EXE, versão 12]"), "D4 cortou a referência"); }
  });

  await caso("A04 captura com anexo corrompido: aviso claro na tela, conteúdo preservado no pacote, o resto segue", async () => {
    await js(`(async()=>{const w=${W}, CT=w.CapturaTela, T=w.SolCaptura.T;
      const cv=w.document.createElement("canvas"); cv.width=50; cv.height=50; cv.getContext("2d").fillRect(0,0,20,20); const o=cv.toDataURL("image/png");
      const cortado=o.slice(0, o.length-40);
      T.anexos=[{tipo:"captura",nome:"Tela inteira (original)",dados:o,hash:await CT.sha256(o)},{tipo:"imagem",nome:"print cortado",dados:cortado,hash:await CT.sha256(cortado)}];
      T.confirmado={projeto:"EXE",versao:"12"}; w.document.getElementById("txt").value="teste com arquivo cortado"; __msgs.length=0; w.document.getElementById("btEnviar").click(); return true})()`);
    await aguardar(`__msgs.some(m=>m.tipo==="anexos")`, 8000);
    const p = await js(`__msgs.find(m=>m.tipo==="anexos").dados`), ped = await js(`__msgs.find(m=>m.tipo==="pedido").dados`);
    ok(!p.completo && p.anexos.length === 1 && p.preservados.length === 1, "pacote: " + JSON.stringify(p.avisos));
    ok(p.preservados[0].dados === ped.anexos[1].dados, "conteúdo do preservado mudou");
    await aguardar(`${W}.document.getElementById("aviso").className.includes("erro") && /não pode seguir/.test(${W}.document.getElementById("aviso").textContent)`, 3000);
  });

  await caso("A05 D8 real no navegador: Anexos.guardar do D8 grava os mesmos bytes (SHA-256 e tamanho) e lê de volta iguais", async () => {
    ok(D8_TXT, "cliente-estudio.js do D8 não encontrado no git");
    await ir(BASE + "/__d8.html"); await aguardar(`!!(window.ClienteEstudio && window.IntegridadeAnexosD6)`);
    const r = await js(`(async()=>{const I=IntegridadeAnexosD6, cv=document.createElement("canvas"); cv.width=64; cv.height=48; const g=cv.getContext("2d"); g.fillStyle="#e5484d"; g.fillRect(4,4,30,20);
      const o=cv.toDataURL("image/png"); g.strokeStyle="#0a2a6b"; g.lineWidth=4; g.strokeRect(2,2,40,30); const m=cv.toDataURL("image/png");
      const p=await I.montar({origem:"captura",autor:"pessoa.ficticia",projeto:"EXE",versao:"12",texto:"teste D8",itens:[{papel:"original",dados:o},{papel:"marcada",dados:m},{papel:"audio",dados:${JSON.stringify(WEBM)},duracao:2}]});
      const metas=await I.entregarD8(ClienteEstudio.Anexos, p);
      const lidos=[]; for (const a of p.anexos){ const x=await ClienteEstudio.Anexos.ler(a.sha256); const b=new Uint8Array(await x.blob.arrayBuffer()); lidos.push(await I.sha256(b)===a.sha256 && b.length===a.tamanho); }
      return {n:p.anexos.length, metas, lidos, esperados:p.anexos.map(a=>a.sha256)}})()`);
    ok(r.n === 3 && r.metas.map((m) => m.sha256).join() === r.esperados.join(), "metas do D8: " + JSON.stringify(r.metas));
    ok(r.lidos.every(Boolean), "o D8 leu bytes diferentes de volta");
  });
} else {
  // ---------- Estúdio integrado (cópia do main + patch da etapa 6) ----------
  ok(SOL.startsWith("http"), "SOL_URL não informado");
  await caso("S01 SOL integrada: o Estúdio carrega o módulo e a aba “Marcar alterações” manda “d6:anexos” sem perder nada (a original SVG da demonstração fica preservada com aviso)", async () => {
    await cdp("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await ir(SOL + "index.html");
    await aguardar(`!!(window.IntegridadeAnexosD6 && window.D6NoEstudio && document.getElementById("lDemo"))`, 15000);
    await js(`document.getElementById("lDemo").click(); true`); await espera(1500);   // modo demonstração do Estúdio (sem login real)
    await js(`(()=>{ if (document.body.classList.contains("semdev")) document.getElementById("btDev").click(); window.__anx=[]; window.__msg=[]; document.addEventListener("d6:anexos",(e)=>__anx.push(e.detail)); document.addEventListener("d6:mensagem",(e)=>__msg.push(e.detail)); return true})()`);
    await aguardar(`!!document.querySelector('#abas [data-a="d6"]')`, 6000);
    await js(`document.querySelector('#abas [data-a="d6"]').click(); true`);
    const Q = `D6NoEstudio.quadro.contentWindow`;
    await aguardar(`${Q}.SolD6 && ${Q}.SolD6.pronto`, 15000); await espera(1200);
    await js(`(()=>{const w=${Q}; w.document.getElementById("btAnexar").click(); return true})()`);
    await aguardar(`!!${Q}.SolD6.T.pend.img`, 6000);
    await js(`(async()=>{const w=${Q}; w.document.getElementById("novoMsg").value="Teste da etapa 6 na SOL (fictício)"; w.document.getElementById("btMandar").click(); return true})()`);
    await aguardar(`__anx.length>0 && __msg.length>0`, 8000);
    const p = await js(`__anx[0]`);
    // demonstração: a tela de exemplo é SVG → a original fica PRESERVADA com aviso (nada some); a marcada (PNG) segue
    ok(p.anexos.some((a) => a.papel === "marcada") && (p.anexos.some((a) => a.papel === "original") || p.preservados.some((x) => x.papel === "original" && /SVG/.test(x.motivo))), "pacote: " + JSON.stringify(p.avisos));
    ok(p.texto.includes("etapa 6") && p.publicacao_autorizada === false, "texto/publicação");
    ok((await I.conferirPacote(p)).ok, "bytes do pacote");
    if (D4) { const s = D4.dePedidoCapturaD6(I.paraPedidoD4(p)); ok((await I.conferirSaidaD4(p, s)).ok, "D4: bytes diferentes"); }
    ok(await js(`document.querySelectorAll(".d6-msg").length>0`), "a bolha da conversa (de antes) sumiu");
  });
}

await caso("A99 nenhum erro de JavaScript em toda a execução", async () => { ok(!erros.length, erros.join(" | ")); });

ch.kill(); srv.close(); await new Promise((r) => { ch.once("exit", r); setTimeout(r, 3000); }); try { rmSync(tmp, { recursive: true, force: true }); } catch (_) { /* o Chrome ainda fechando: a pasta temporária fica para o sistema */ }
for (const [s, n] of R) console.log(`${s} ${n}`);
const pass = R.filter((x) => x[0] === "PASS").length;
console.log(`\n${pass}/${R.length} PASS`);
process.exit(pass === R.length ? 0 : 1);

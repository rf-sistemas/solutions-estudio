// Editor de vídeo no Chromium de verdade. Uso: node --test editor-video/testes/tela.test.mjs   (IMAGENS=1 grava capturas em evidencias/)
// cores.webm: 6 s, 320x180, uma cor por segundo (vermelho, verde, azul, amarelo, magenta, ciano) e um tom: a cor diz qual instante foi exportado.
import { describe, test, before, after } from "node:test"; import assert from "node:assert/strict"; import { createServer } from "node:http"; import { createRequire } from "node:module";
import { readFile, mkdtemp, rm, writeFile } from "node:fs/promises"; import { join, dirname, extname, resolve } from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url"; import { tmpdir } from "node:os";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || "playwright");
const AQUI = dirname(fileURLToPath(import.meta.url)), RAIZ = resolve(AQUI, ".."), CORES = join(AQUI, "cores.webm");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webm": "video/webm" };
let nav, srv, srv2, base, fora, tmp;
const servir = (cors) => new Promise((ok) => { const s = createServer(async (q, r) => {
  const u = new URL(q.url, "http://x"), c = resolve(RAIZ, "." + (/%(?:25)?\.webm$/.test(u.pathname) ? "/testes/cores.webm" : decodeURIComponent(u.pathname))); if (!c.startsWith(RAIZ)) return r.writeHead(400).end();
  try { const b = await readFile(c), h = { "content-type": TIPOS[extname(c)] || "application/octet-stream", "accept-ranges": "bytes", ...(cors || u.searchParams.has("cors") ? { "access-control-allow-origin": "*" } : {}) }, m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || "");
    if (m) { const i = +m[1], f = m[2] ? Math.min(+m[2], b.length - 1) : b.length - 1; r.writeHead(206, { ...h, "content-range": `bytes ${i}-${f}/${b.length}`, "content-length": f - i + 1 }); r.end(b.subarray(i, f + 1)); } else { r.writeHead(200, h); r.end(b); } } catch { r.writeHead(404).end(); } });
  s.listen(0, "127.0.0.1", () => ok(s)); });
before(async () => { srv = await servir(); srv2 = await servir(); base = `http://127.0.0.1:${srv.address().port}`; fora = `http://127.0.0.1:${srv2.address().port}`; tmp = await mkdtemp(join(tmpdir(), "edv-")); nav = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}); });
after(async () => { await nav?.close(); srv?.close(); srv2?.close(); await rm(tmp, { recursive: true, force: true }); });

async function abrir({ vp = { width: 1366, height: 768 }, arquivo = CORES, url = base + "/index.html", ctx, toque = false } = {}) {
  ctx ||= await nav.newContext({ viewport: vp, hasTouch: toque, acceptDownloads: true }); const p = await ctx.newPage(); p.setDefaultTimeout(12000); p.erros = []; p.pedidos = [];
  p.on("pageerror", (e) => p.erros.push(e.message)); p.on("console", (m) => m.type() === "error" && !/Failed to load|CORS/.test(m.text()) && p.erros.push(m.text())); p.on("request", (q) => p.pedidos.push(q.url()));
  await p.goto(url); if (arquivo) { await p.setInputFiles("#arq", arquivo); await p.waitForFunction(() => EditorVideo.S.fonte); } return p;
}
const ir = async (p, t) => { await p.evaluate((t) => new Promise((r) => { const v = EditorVideo.S.fonte.v; if (Math.abs(v.currentTime - t) < 1e-4) return r(); v.addEventListener("seeked", () => r(), { once: true }); v.currentTime = t; EditorVideo.S.antes = t; }), t); };
const campo = async (p, id, v) => { await p.fill(id, v); await p.press(id, "Enter"); };
const selecao = async (p, a, b) => { await campo(p, "#sFim", String(b)); await campo(p, "#sIni", String(a)); };
const acao = (p, a) => p.click(`[data-a=${a}]`), ed = (p) => p.evaluate(() => EditorVideo.S.ed), agora = (p) => p.evaluate(() => EditorVideo.agora());
async function riscar(p, a, b) { const r = await p.locator("#tinta").boundingBox(), q = ([x, y]) => [r.x + x * r.width, r.y + y * r.height]; await p.mouse.move(...q(a)); await p.mouse.down(); await p.mouse.move(...q([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]), { steps: 4 }); await p.mouse.move(...q(b), { steps: 4 }); await p.mouse.up(); }
const nomeCor = ([r, g, b]) => (r > 128 ? "R" : "") + (g > 128 ? "G" : "") + (b > 128 ? "B" : "");   // R vermelho · G verde · B azul · RG amarelo · RB magenta · GB ciano
async function exportar(p, oque) { if (oque) await p.selectOption("#oque", oque); const [d] = await Promise.all([p.waitForEvent("download", { timeout: 40000 }), p.click("#btExportar")]); const c = join(tmp, Math.random().toString(36).slice(2) + ".webm"); await d.saveAs(c); return { c, nome: d.suggestedFilename() }; }
// lê o arquivo exportado: duração, tamanho e a cor de um ponto em cada instante
const examinar = async (p, c, tempos, ponto = [0.9, 0.9]) => p.evaluate(async ({ b64, tempos, ponto }) => { const v = document.createElement("video"); v.muted = true; v.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), (x) => x.charCodeAt(0))], { type: "video/webm" })); await new Promise((r, e) => { v.onloadeddata = r; v.onerror = e; });
  const k = document.createElement("canvas"); k.width = v.videoWidth; k.height = v.videoHeight; const g = k.getContext("2d"), cores = []; for (const t of tempos) { const q = new Promise((r) => v.requestVideoFrameCallback(r)); await new Promise((r) => { v.onseeked = r; v.currentTime = t; }); await Promise.race([q, new Promise((r) => setTimeout(r, 400))]);   // "seeked" pode vir antes do quadro novo
    g.drawImage(v, 0, 0); cores.push([...g.getImageData(ponto[0] * k.width | 0, ponto[1] * k.height | 0, 1, 1).data].slice(0, 3)); }
  const a = await new AudioContext().decodeAudioData(Uint8Array.from(atob(b64), (x) => x.charCodeAt(0)).buffer), d = a.getChannelData(0), nivel = (i, f) => { let s = 0; const x = i * a.sampleRate | 0, y = f * a.sampleRate | 0; for (let n = x; n < y; n++) s += d[n] * d[n]; return Math.sqrt(s / (y - x)); };
  return { dur: v.duration, w: v.videoWidth, h: v.videoHeight, cores, som: tempos.map((t) => nivel(Math.max(0, t - 0.1), t + 0.1)) }; }, { b64: (await readFile(c)).toString("base64"), tempos, ponto });
const foto = (p, n) => process.env.IMAGENS ? p.screenshot({ path: join(RAIZ, "evidencias", n) }) : null;
const fim = async (p) => { assert.deepEqual(p.erros, []); await p.context().close(); };

describe("tela", { concurrency: 3 }, () => {
test("T-01 abre o arquivo, toca, pausa, anda 5 s e um quadro; nada sai do aparelho", async () => {
  const p = await abrir(); assert.ok(Math.abs(await p.evaluate(() => EditorVideo.S.fonte.dur) - 6) < 0.1);
  await acao(p, "tocar"); await p.waitForFunction(() => EditorVideo.agora() > 0.5); await acao(p, "tocar"); const t = await agora(p); await p.waitForTimeout(200); assert.equal(await agora(p), t);
  await ir(p, 0); await acao(p, "avanca5"); assert.ok(Math.abs(await agora(p) - 5) < 0.01); await acao(p, "volta1"); assert.ok(Math.abs(await agora(p) - 4.967) < 0.01); await acao(p, "volta5"); assert.equal(await agora(p), 0);
  await p.keyboard.press("Space"); await p.waitForFunction(() => EditorVideo.S.tocando && EditorVideo.agora() > 0.1); await p.keyboard.press("Space"); assert.equal(await p.evaluate(() => EditorVideo.S.tocando), false);
  assert.deepEqual(p.pedidos.filter((u) => !u.startsWith(base) && !u.startsWith("blob:")), []); await fim(p);
});
test("T-02 a prévia pula o corte e para na imagem congelada; sem 'Com a edição' toca o original", async () => {
  const p = await abrir(); await selecao(p, 1, 4); await acao(p, "retirar"); await ir(p, 4.5); await acao(p, "congelar"); await p.fill("#congelados input", "1"); await p.press("#congelados input", "Tab");
  const vistos = () => p.evaluate(() => new Promise((r) => { const l = [], i = setInterval(() => { l.push([performance.now(), EditorVideo.agora(), !!EditorVideo.S.parado]); if (!EditorVideo.S.tocando) { clearInterval(i); r(l); } }, 15); }));
  await acao(p, "inicio"); await acao(p, "tocar"); const v = await vistos(); assert.ok(!v.some(([, t]) => t > 1.1 && t < 3.9), "mostrou o pedaço cortado");
  const par = v.filter((x) => x[2]); const tempo = par.at(-1)[0] - par[0][0]; assert.ok(tempo > 850 && tempo < 1200, "congelou " + tempo); assert.ok(par.every((x) => Math.abs(x[1] - 4.5) < 0.01)); assert.ok(v.at(-1)[1] > 5.9);
  await p.uncheck("#previa"); await acao(p, "inicio"); await acao(p, "tocar"); await p.waitForFunction(() => EditorVideo.agora() > 1.6); const t = await agora(p); assert.ok(t < 3); await fim(p);
});
test("T-03 as 7 ferramentas desenham; mover, alça, cor, tempo, apagar, desfazer e refazer", async () => {
  const p = await abrir(); await ir(p, 1); let y = 0.1; for (const f of ["livre", "realce", "linha", "seta", "ret", "elipse"]) { await p.click(`[data-f=${f}]`); await riscar(p, [0.1, y], [0.4, y + 0.1]); y += 0.13; }
  await p.click("[data-f=texto]"); const r = await p.locator("#tinta").boundingBox(); await p.mouse.click(r.x + r.width * 0.55, r.y + r.height * 0.2); await p.waitForTimeout(50); await p.keyboard.type("Olá <b>"); let e = await ed(p);
  assert.deepEqual(e.marcas.map((m) => m.tipo), ["livre", "realce", "linha", "seta", "ret", "elipse", "texto"]); assert.equal(e.marcas[6].texto, "Olá <b>"); assert.ok(e.marcas[0].pts.length > 4); assert.deepEqual([e.marcas[2].ini, e.marcas[2].fim], [1, 4]);
  await foto(p, "marcacoes.png"); await p.click("[data-f=mover]"); await riscar(p, [0.25, 0.41], [0.55, 0.61]); let m = (await ed(p)).marcas[2]; assert.ok(Math.abs(m.pts[0][0] - 0.4) < 0.02 && Math.abs(m.pts[0][1] - 0.56) < 0.02, JSON.stringify(m.pts));
  await riscar(p, m.pts[1], [0.9, 0.9]); m = (await ed(p)).marcas[2]; assert.ok(Math.abs(m.pts[1][0] - 0.9) < 0.01 && Math.abs(m.pts[0][0] - 0.4) < 0.02);
  await p.click('#cores [data-c="#19c37d"]'); await campo(p, "#mFim", "2,5"); m = (await ed(p)).marcas[2]; assert.deepEqual([m.cor, m.fim], ["#19c37d", 2.5]);
  const tinta = () => p.evaluate(() => { const c = document.getElementById("tinta"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i] > 0; return n; });
  const cheio = await tinta(); await ir(p, 5); await p.waitForTimeout(50); assert.equal(await tinta(), 0); await ir(p, 1); await p.waitForTimeout(50); assert.ok(cheio > 500 && await tinta() > 500);
  await p.click("#mApagar"); assert.equal((await ed(p)).marcas.length, 6); await p.click("#btDesfazer"); assert.equal((await ed(p)).marcas.length, 7); await p.click("#btRefazer"); assert.equal((await ed(p)).marcas.length, 6); await fim(p);
});
test("T-04 exporta o vídeo com corte, congelado e marcas: ordem das cores, duração, som e desenho conferidos no arquivo", async () => {
  const p = await abrir(); await selecao(p, 1, 3); await acao(p, "retirar"); await ir(p, 3.5); await acao(p, "congelar"); await p.fill("#congelados input", "1.5"); await p.press("#congelados input", "Tab");
  await p.click('#cores [data-c="#111111"]'); await p.evaluate(() => { const e = document.getElementById("esp"); e.value = 24; e.dispatchEvent(new Event("input")); }); await p.click("[data-f=linha]"); await riscar(p, [0.1, 0.5], [0.6, 0.5]);   // só na imagem congelada
  // vermelho 0–1 · amarelo 1–1,5 · congelado 1,5–3 (com a linha preta) · amarelo 3–3,5 · magenta 3,5–4,5 · ciano 4,5–5,5
  const x = await exportar(p), a = await examinar(p, x.c, [0.5, 1.25, 2.2, 3.25, 4, 5]); assert.ok(Math.abs(a.dur - 5.5) < 0.35, "duração " + a.dur); assert.deepEqual([a.w, a.h], [320, 180]);
  assert.deepEqual(a.cores.map(nomeCor), ["R", "RG", "RG", "RG", "RB", "GB"]); const l = await examinar(p, x.c, [0.5, 1.2, 2.2, 3.35], [0.3, 0.5]); assert.deepEqual(l.cores.map(nomeCor), ["R", "RG", "", "RG"], "a linha só aparece no congelado");
  assert.ok(a.som[0] > 0.02 && a.som[4] > 0.02, "sem som " + a.som); assert.ok(a.som[2] < 0.005, "o congelado deve ser silencioso " + a.som[2]); assert.match(x.nome, /^cores-editado-\d{8}-\d{4}\.(webm|mp4)$/);
  if (process.env.IMAGENS) await writeFile(join(RAIZ, "evidencias", "exportado.webm"), await readFile(x.c)); await fim(p);
});
test("T-05 salva um trecho com nome e exporta só ele; toca só o trecho", async () => {
  const p = await abrir(); await selecao(p, 2, 4); await acao(p, "salvar"); await p.fill("#trechos input", "Gol do Zé"); await p.press("#trechos input", "Tab"); const id = (await ed(p)).trechos[0].id;
  await p.click("#trechos li button:first-of-type"); await p.waitForFunction(() => EditorVideo.S.tocando); await p.waitForFunction(() => !EditorVideo.S.tocando); assert.ok(Math.abs(await agora(p) - 4) < 0.02);
  const x = await exportar(p, id), a = await examinar(p, x.c, [0.3, 0.8, 1.3, 1.7]); assert.ok(Math.abs(a.dur - 2) < 0.3, "duração " + a.dur); assert.deepEqual(a.cores.map(nomeCor), ["B", "B", "RG", "RG"]); assert.match(x.nome, /^cores-gol-do-ze-/); await fim(p);
});
test("T-06 cancelar a exportação não gera arquivo e a tela volta", async () => {
  const p = await abrir(); let baixou = false; p.on("download", () => { baixou = true; }); await p.click("#btExportar"); await p.waitForFunction(() => document.getElementById("prog").value > 0.1); await foto(p, "exportando.png"); await p.click("#btCancelar"); await p.waitForFunction(() => !EditorVideo.S.exportando);
  assert.equal(await p.locator("#dlg").isVisible(), false); assert.match(await p.textContent("#aviso"), /cancelada/); await p.waitForTimeout(300); assert.equal(baixou, false); await fim(p);
});
test("T-07 salva a imagem do quadro com a marca no tamanho do vídeo", async () => {
  const p = await abrir(); await ir(p, 2.5); await p.click('#cores [data-c="#ffffff"]'); await p.click("[data-f=linha]"); await p.evaluate(() => { const e = document.getElementById("esp"); e.value = 24; e.dispatchEvent(new Event("input")); }); await riscar(p, [0.1, 0.5], [0.9, 0.5]);
  const [d] = await Promise.all([p.waitForEvent("download"), p.click("#btImagem")]); const b = (await readFile(await d.path())).toString("base64"); assert.equal(d.suggestedFilename(), "cores-0-02-5.png");
  const r = await p.evaluate(async (b) => { const i = new Image(); i.src = "data:image/png;base64," + b; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0); return [i.width, i.height, [...g.getImageData(160, 90, 1, 1).data], [...g.getImageData(160, 20, 1, 1).data]]; }, b);
  assert.deepEqual(r.slice(0, 2), [320, 180]); assert.equal(nomeCor(r[2]), "RGB"); assert.equal(nomeCor(r[3]), "B"); await fim(p);
});
test("T-08 link direto: com permissão do site exporta; sem permissão toca, mas explica e bloqueia a exportação", async () => {
  const p = await abrir({ arquivo: null }); const usar = async (u) => { await p.fill("#link", u); await p.press("#link", "Enter"); await p.waitForFunction((u) => EditorVideo.S.fonte && EditorVideo.S.fonte.url === u, u); };
  await usar(fora + "/testes/cores.webm?cors=1"); assert.equal(await p.isEnabled("#btExportar"), true); await selecao(p, 0, 1); await acao(p, "manter"); const x = await exportar(p); assert.equal(nomeCor((await examinar(p, x.c, [0.5])).cores[0]), "R");
  await usar(fora + "/testes/cores.webm"); assert.equal(await p.isDisabled("#btExportar"), true); assert.equal(await p.isDisabled("#btImagem"), true); assert.match(await p.textContent("#motivo"), /baixe o vídeo/); await acao(p, "tocar"); await p.waitForFunction(() => EditorVideo.agora() > 0.3); await acao(p, "tocar");
  await p.fill("#link", "https://vimeo.com/123"); await p.press("#link", "Enter"); assert.match(await p.textContent("#aviso"), /Vimeo/); await p.fill("#link", fora + "/nada.mp4"); await p.press("#link", "Enter"); await p.waitForFunction(() => /não abriu como vídeo/.test(document.getElementById("aviso").textContent)); await fim(p);
});
test("T-16 link com % no nome (solto ou codificado) abre, sai do 'Abrindo o link…' e exporta com nome válido", async () => {
  const p = await abrir({ arquivo: null }); for (const [arq, nome] of [["100%.webm", "100%.webm"], ["100%25.webm", "100%.webm"], ["promo%C3%A7%C3%A3o%20100%.webm", "promo%C3%A7%C3%A3o%20100%.webm"]]) {
    const u = `${fora}/${arq}?cors`; await p.fill("#link", u); await p.press("#link", "Enter"); await p.waitForFunction((u) => EditorVideo.S.fonte && EditorVideo.S.fonte.url === u, u); assert.equal(await p.evaluate(() => EditorVideo.S.fonte.nome), nome); assert.doesNotMatch(await p.textContent("#aviso"), /Abrindo/); }
  await selecao(p, 1, 5.5); await acao(p, "retirar"); const x = await exportar(p); assert.match(x.nome, /^[a-z0-9-]+-editado-\d{8}-\d{4}\.(webm|mp4)$/); await fim(p);
});
test("T-09 YouTube (player SIMULADO com o mesmo protocolo): toca, anda, corta, congela e marca; exportar fica bloqueado", async () => {
  const p = await abrir({ arquivo: null }); await p.route("https://www.youtube-nocookie.com/**", (r) => r.fulfill({ contentType: "text/html", body: `<body style="background:#234"><script>let t=0,s=-1,a=0;const at=()=>s===1?t+(performance.now()-a)/1000:t,m=(i)=>parent.postMessage(JSON.stringify({event:"infoDelivery",info:i}),"*");onmessage=(e)=>{const d=JSON.parse(e.data);if(d.event==="listening")m({duration:20,currentTime:0,playerState:5});if(d.func==="playVideo"){a=performance.now();s=1;m({playerState:1})}if(d.func==="pauseVideo"){t=at();s=2;m({playerState:2,currentTime:t})}if(d.func==="seekTo"){t=d.args[0];a=performance.now();m({currentTime:t})}};setInterval(()=>s===1&&m({currentTime:at()}),250)</script>` }));
  await p.fill("#link", "https://youtu.be/dQw4w9WgXcQ"); await p.press("#link", "Enter"); await p.waitForFunction(() => EditorVideo.S.fonte); assert.equal(await p.evaluate(() => EditorVideo.S.fonte.dur), 20);
  await selecao(p, 1, 10); await acao(p, "retirar"); await p.evaluate(() => EditorVideo.S.fonte.ir(11)); await acao(p, "congelar"); await p.click("[data-f=ret]"); await riscar(p, [0.2, 0.2], [0.6, 0.6]); assert.equal((await ed(p)).marcas.length, 1);
  await acao(p, "inicio"); await acao(p, "tocar"); await p.waitForFunction(() => EditorVideo.S.parado, null, { timeout: 8000 }); assert.equal(await agora(p), 11); await acao(p, "tocar"); assert.equal(await p.isDisabled("#btExportar"), true); assert.match(await p.textContent("#motivo"), /YouTube/); await fim(p);
});
test("T-10 a edição volta ao reabrir o mesmo vídeo; o projeto salvo abre em outro navegador; projeto ruim é recusado", async () => {
  const p = await abrir(); await selecao(p, 1, 2); await acao(p, "retirar"); await acao(p, "congelar"); await p.waitForTimeout(400); const [d] = await Promise.all([p.waitForEvent("download"), p.click("#btSalvarProj")]); const c = join(tmp, "x.projeto.json"); await d.saveAs(c);
  const q = await abrir({ ctx: p.context() }); assert.deepEqual([(await ed(q)).cortes.length, (await ed(q)).congelados.length], [1, 1]); assert.match(await q.textContent("#aviso"), /recuperada/); assert.deepEqual(q.erros, []); await fim(p);
  const o = await abrir(); assert.equal((await ed(o)).cortes.length, 0); await o.setInputFiles("#arqProj", c); await o.waitForFunction(() => EditorVideo.S.ed.cortes.length === 1); const ruim = join(tmp, "ruim.json"); await writeFile(ruim, "{}"); await o.setInputFiles("#arqProj", ruim); await o.waitForFunction(() => /não é um projeto/.test(document.getElementById("aviso").textContent)); assert.equal((await ed(o)).cortes.length, 1); await fim(o);
});
test("T-11 linha do tempo: arrastar as alças seleciona, tocar na faixa anda, tocar no corte traz de volta", async () => {
  const p = await abrir(); const f = await p.locator("#faixa").boundingBox(), y = f.y + 25, x = (t) => f.x + t / 6 * f.width; const puxa = async (a, b) => { await p.mouse.move(a, y); await p.mouse.down(); await p.mouse.move(b, y, { steps: 5 }); await p.mouse.up(); };
  await puxa(f.x + 6, x(1.5)); await puxa(f.x + f.width - 6, x(3)); const s = await p.evaluate(() => EditorVideo.S.sel); assert.ok(Math.abs(s.ini - 1.5) < 0.05 && Math.abs(s.fim - 3) < 0.05, JSON.stringify(s));
  await p.mouse.click(x(5), y); assert.ok(Math.abs(await agora(p) - 5) < 0.05); await acao(p, "retirar"); assert.equal((await ed(p)).cortes.length, 1); await p.click("#cortes button"); assert.equal((await ed(p)).cortes.length, 0); await fim(p);
});
test("T-12 telas: Dell, Galaxy Tab deitado e em pé e celular, sem rolagem lateral e com o vídeo à vista; toque desenha", async () => {
  for (const [n, w, h] of [["dell", 1366, 768], ["tab-deitado", 1280, 800], ["tab-em-pe", 800, 1280], ["celular", 390, 844]]) {
    const p = await abrir({ vp: { width: w, height: h }, toque: n !== "dell" }); const r = await p.evaluate(() => ({ s: document.documentElement.scrollWidth, q: document.getElementById("quadro").getBoundingClientRect().toJSON(), e: document.getElementById("btExportar").getBoundingClientRect().toJSON() }));
    assert.ok(r.s <= w, n + " rola de lado " + r.s); assert.ok(r.q.height > 180 && r.q.width > 300, n + JSON.stringify(r.q)); assert.ok(r.e.right <= w); await foto(p, n + ".png");
    if (n === "tab-deitado") { await p.click("[data-f=elipse]"); const c = await p.context().newCDPSession(p), t = (type, x, y) => c.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] }); await t("touchStart", r.q.x + 50, r.q.y + 50); await t("touchMove", r.q.x + 150, r.q.y + 120); await t("touchMove", r.q.x + 250, r.q.y + 180); await t("touchEnd"); assert.equal((await ed(p)).marcas[0].tipo, "elipse"); }
    await fim(p); }
});
test("T-13 arquivo único aberto do disco (file://): abre, marca e exporta", async () => {
  const p = await abrir({ url: pathToFileURL(join(RAIZ, "editor-video-teste.html")).href }); await selecao(p, 4, 5); await acao(p, "manter"); const x = await exportar(p); assert.equal(nomeCor((await examinar(p, x.c, [0.5])).cores[0]), "RB"); assert.deepEqual(p.pedidos.filter((u) => /^http/.test(u)), []); await fim(p);
});
test("T-15 imagem do quadro: 12 saltos seguidos e salva na hora; sempre a cor do instante pedido", async () => {
  const p = await abrir(); for (let i = 0; i < 12; i++) { const s = [0, 3, 1, 5, 2, 4][i % 6]; await p.evaluate((t) => { EditorVideo.S.fonte.v.currentTime = t; }, s + 0.5); const [d] = await Promise.all([p.waitForEvent("download"), p.click("#btImagem")]); const b = (await readFile(await d.path())).toString("base64");
    const c = await p.evaluate(async (b) => { const i = new Image(); i.src = "data:image/png;base64," + b; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0); return [...g.getImageData(160, 90, 1, 1).data]; }, b); assert.equal(nomeCor(c), ["R", "G", "B", "RG", "RB", "GB"][s], "instante " + s); await p.waitForTimeout(150); } await fim(p);   // a pausa evita o limite do Chromium de 10 downloads por segundo
});
test("T-14 arquivo que não é vídeo é recusado com explicação e o vídeo aberto continua", async () => {
  const p = await abrir(); const c = join(tmp, "falso.mp4"); await writeFile(c, "não sou vídeo"); await p.setInputFiles("#arq", c); await p.waitForFunction(() => /não conseguiu abrir/.test(document.getElementById("aviso").textContent)); assert.equal(await p.evaluate(() => EditorVideo.S.fonte.nome), "cores.webm"); await fim(p);
});
});

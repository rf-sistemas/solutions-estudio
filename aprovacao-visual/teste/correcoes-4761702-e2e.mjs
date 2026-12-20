// D6 · Demanda nº 20 — CONTRAPROVAS NO NAVEGADOR das correções do parecer D5 4761702.
// E7-1 (áudio injetado na lista), E7-2 (armazenamento cheio), E7-8 (aviso do limite de texto), C-1 (papel no Estúdio) e C-4 (hash dos bytes).
// Chrome headless local; serve a pasta do repositório em 127.0.0.1 só durante o teste; nada sai da máquina; dados fictícios.
// Uso: node aprovacao-visual/teste/correcoes-4761702-e2e.mjs      (CHROME e PLAYWRIGHT opcionais)
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, resolve, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const AQUI = dirname(fileURLToPath(import.meta.url)), RAIZ = resolve(AQUI, "../..") + "/";
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const { chromium } = await import(PW);
const CHROME = process.env.CHROME || ["/usr/bin/google-chrome", "/opt/pw-browsers/chromium"].find(existsSync);
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".png": "image/png" };
const P_CMP = "/aprovacao-visual/comparacao/", P_D6 = "/aprovacao-visual/prototipo/index.html";
const HOST_CMP = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="rf-versao" content="14"><title>host</title></head><body>
<script>var sessao = { user: { email: "pessoa@exemplo.invalid" } }; window.SolConta = { usuarioDe: () => new URLSearchParams(location.search).get("u") };</script>
<script src="${P_CMP}comparacao-no-estudio.js" data-comparacao="${P_CMP}index.html" data-botao="flutuante" data-revisores="renato.couto"></script></body></html>`;
const HOST_D6 = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>host</title></head><body><div id="abas"></div><div id="devp" style="height:700px;display:flex"></div>
<script>const u = new URLSearchParams(location.search).get("u"); window.SOL_VISUAL = { modo: "estudio", pessoa: { id: u, nome: u }, projeto: "AAA", versao: "1" };</script>
<script src="/aprovacao-visual/integracao/d6-no-estudio.js" data-d6="${P_D6}" data-revisores="renato.couto"></script></body></html>`;
const srv = createServer((q, r) => {
  const u = new URL(q.url, "http://x");
  if (u.pathname === "/__host-cmp.html" || u.pathname === "/__host-d6.html") { r.writeHead(200, { "content-type": TIPOS[".html"] }); return r.end(u.pathname === "/__host-cmp.html" ? HOST_CMP : HOST_D6); }
  const f = join(RAIZ, decodeURIComponent(u.pathname));
  if (!f.startsWith(RAIZ) || !existsSync(f) || statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": TIPOS[extname(f)] || "application/octet-stream" }); r.end(readFileSync(f));
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const nav = await chromium.launch({ executablePath: CHROME, args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
const R = []; const ok = (c, m) => { if (!c) throw new Error(m); };
const caso = async (nome, fn) => { try { await fn(); R.push(["PASS", nome]); } catch (e) { R.push(["FAIL", nome + " — " + e.message.split("\n")[0]]); } };
const erros = [];

async function marcacao(c) {
  const p = await c.newPage(); p.on("pageerror", (e) => erros.push(e.message)); p.on("dialog", (d) => { erros.push("diálogo: " + d.message()); d.dismiss(); });
  await p.goto(BASE + P_D6 + "?produtividade=1"); await p.waitForFunction(() => window.SolD6 && SolD6.pronto && window.SolProdutividade && SolProdutividade.pronto, null, { timeout: 15000 }); await p.waitForTimeout(300);
  return p;
}
const S = (p, corpo) => p.evaluate(`(async()=>{const T=SolD6.T, r=SolD6.r(), P=window.SolProdutividade; const v=SolD6.visores()[T.visorAtivo]||SolD6.visores()[0]; ${corpo}})()`);
const marcar = (p, x = 40) => S(p, `const f=r.marcar(T.eu, v.vid, {tipo:"retangulo",cor:"#e53935",espessura:4,pontos:[[${x},40],[${x + 60},90]]}); SolD6.depois(); return f.id;`);
const recarregar = async (p) => { await p.reload(); await p.waitForFunction(() => window.SolProdutividade && SolProdutividade.pronto, null, { timeout: 15000 }); await p.waitForTimeout(600); };
// WAV real (PCM 16 bits, 8 kHz) com N segundos: estrutura inteira, para passar pelo contrato da etapa 6
const WAV = `(seg)=>{const n=8000*seg, b=new Uint8Array(44+n*2), d=new DataView(b.buffer), s=(o,t)=>[...t].forEach((c,i)=>b[o+i]=c.charCodeAt(0));
  s(0,"RIFF");d.setUint32(4,36+n*2,true);s(8,"WAVE");s(12,"fmt ");d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,8000,true);d.setUint32(28,16000,true);d.setUint16(32,2,true);d.setUint16(34,16,true);s(36,"data");d.setUint32(40,n*2,true);
  for(let i=0;i<n;i++) d.setInt16(44+i*2, Math.round(3000*Math.sin(i/7)), true); return b;}`;

await caso("K01 E7-1 áudio com aspas/HTML posto direto no estado (fora do núcleo) não executa na lista, nem depois de recarregar", async () => {
  const c = await nav.newContext({ viewport: { width: 1440, height: 900 } }); const p = await marcacao(c);
  const id = await marcar(p);
  await S(p, `r.estado.anotacoes.push({ id:"N-x", versao:v.vid, marcacao:${JSON.stringify(id)}, autor:T.eu, texto:null, criado_em:new Date().toISOString(),
    audio:{ dados:'data:audio/webm;base64,AAAA"><img src=x onerror="window.__d6=(window.__d6||0)+1">', hash:"h", duracao:1 } }); SolD6.depois(); P.ir(1); return true;`);
  await p.waitForTimeout(700);
  const a = await p.evaluate(() => ({ n: window.__d6 || 0, img: document.querySelectorAll("#listaObs img").length, aviso: /áudio inválido, não exibido/.test(document.getElementById("listaObs").innerText) }));
  await recarregar(p);
  const b = await p.evaluate(() => window.__d6 || 0);
  await c.close();
  ok(a.n === 0 && b === 0, "código injetado rodou: " + JSON.stringify({ a, b })); ok(a.img === 0, "img injetada na lista"); ok(a.aviso, "sem o aviso de áudio inválido");
});

await caso("K02 E7-2 armazenamento: 4 anotações com áudio real de ~1,8 MB + marcação depois → tudo volta ao recarregar (áudio no IndexedDB)", async () => {
  const c = await nav.newContext({ viewport: { width: 1440, height: 900 } }); const p = await marcacao(c);
  const ids = []; for (let i = 0; i < 4; i++) ids.push(await marcar(p, 20 + i * 70));
  const res = [];
  for (let i = 0; i < 4; i++) res.push(await S(p, `const b=(${WAV})(112+${i}); let bin=""; for(let k=0;k<b.length;k+=32768) bin+=String.fromCharCode.apply(null,b.subarray(k,k+32768));
    const d="data:audio/wav;base64,"+btoa(bin), h=await window.IntegridadeAnexosD6.hashD6(d);
    try { r.anotarMarcacao(T.eu, v.vid, ${JSON.stringify(ids[i])}, { texto:"anotação ${i + 1}", audio:{dados:d, hash:h, duracao:112} }); SolD6.depois(); return "ok:"+b.length; } catch(e){ return "recusa:"+e.message }`));
  ok(res.every((x) => x.startsWith("ok:")), "anotação recusada: " + res.join(" | "));
  await marcar(p, 330); await p.waitForTimeout(1500);   // gravação assíncrona no IndexedDB
  const ls = await S(p, "return Object.keys(localStorage).filter(k=>k.startsWith('sol-d6')).reduce((s,k)=>s+localStorage.getItem(k).length,0);");
  await recarregar(p);
  const volta = await S(p, "return {obs:P.obsAtivas().length, anot:P.obsAtivas().reduce((s,o)=>s+o.anotacoes.length,0), audios:P.obsAtivas().flatMap(o=>o.anotacoes).filter(a=>a.audio&&a.audio.dados.startsWith('data:audio/wav;base64,')).length};");
  await c.close();
  console.log("K02", JSON.stringify({ res, localStorageChars: ls, volta }));
  ok(volta.obs === 5 && volta.anot === 4 && volta.audios === 4, "não voltou tudo: " + JSON.stringify(volta)); ok(ls < 1e6, "o localStorage ainda guarda os áudios (" + ls + " caracteres)");
});

await caso("K03 E7-2 com o localStorage quase cheio (outros sistemas): a marcação seguinte é guardada ou avisa e tenta de novo — nada some calado", async () => {
  const c = await nav.newContext({ viewport: { width: 1440, height: 900 } }); const p = await marcacao(c);
  const enchido = await p.evaluate(() => { let n = 0; for (const t of [256 * 1024, 4096, 64]) { const bloco = "x".repeat(t); try { for (; n < 100000; n++) localStorage.setItem("outro-sistema-" + n, bloco); } catch (_) {} } return n; });
  const id = await marcar(p, 50); await p.waitForTimeout(800);
  const aviso = await p.evaluate(() => (document.getElementById("aviso") || {}).innerText || "");
  // libera espaço (a pessoa apaga algo) e a próxima gravação leva o que estava pendente
  await p.evaluate(() => { for (let i = 0; i < 4; i++) localStorage.removeItem("outro-sistema-" + i); });
  await marcar(p, 150); await p.waitForTimeout(800);
  await recarregar(p);
  const ids = await S(p, "return P.obsAtivas().map(o=>o.marcacao);");
  await c.close();
  console.log("K03", JSON.stringify({ blocos: enchido, aviso: aviso.slice(0, 120), volta: ids.length }));
  ok(/não|cheio|espa/i.test(aviso), "sem aviso com o armazenamento cheio: " + JSON.stringify(aviso.slice(0, 80)));
  ok(ids.includes(id), "a marcação feita com o armazenamento cheio sumiu ao recarregar");
});

await caso("K04 E7-8 anotação: contador visível; acima de 2000 caracteres o Salvar fica desligado e diz quanto tirar (nada é cortado)", async () => {
  const c = await nav.newContext({ viewport: { width: 1440, height: 900 } }); const p = await marcacao(c);
  await marcar(p); await S(p, "P.ir(1); return true;");
  await p.evaluate(() => document.querySelector("#listaObs [data-anotar]").click()); await p.waitForTimeout(300);
  await p.fill("#anTxt", "z".repeat(2005)); await p.waitForTimeout(150);
  const a = await p.evaluate(() => ({ conta: document.getElementById("anConta").innerText, off: document.getElementById("anSalvar").disabled, valor: document.getElementById("anTxt").value.length }));
  await p.fill("#anTxt", "z".repeat(2000)); await p.waitForTimeout(150);
  const b = await p.evaluate(() => ({ conta: document.getElementById("anConta").innerText, off: document.getElementById("anSalvar").disabled }));
  await c.close();
  ok(a.off && /tire 5 caracteres/.test(a.conta) && a.valor === 2005, "acima do limite: " + JSON.stringify(a)); ok(!b.off && /2000 \/ 2000/.test(b.conta), "no limite: " + JSON.stringify(b));
});

async function comparacaoNoHost(c, u) {
  const p = await c.newPage(); p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(`${BASE}/__host-cmp.html?u=${encodeURIComponent(u)}`); await p.waitForFunction(() => window.ComparacaoNoEstudio, null, { timeout: 10000 });
  const im = await p.evaluate(() => { const cv = (cor) => { const c = document.createElement("canvas"); c.width = 300; c.height = 200; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 300, 200); g.fillStyle = cor; g.fillRect(20, 20, 80, 30); return c.toDataURL("image/png"); }; return { atual: cv("#2f6bff"), proposta: cv("#11894b") }; });
  await p.evaluate((im) => ComparacaoNoEstudio.comparar({ titulo: "Caso C-1", projeto: "AAA", versao: "3", atual: { imagem: im.atual }, proposta: { imagem: im.proposta } }), im);
  await p.waitForFunction(() => { const w = ComparacaoNoEstudio.quadro && ComparacaoNoEstudio.quadro.contentWindow; return w && w.SolComparacao && w.SolComparacao.pronto && w.SolComparacao.cmp && w.SolComparacao.caso && w.SolComparacao.caso.titulo === "Caso C-1"; }, null, { timeout: 15000 });
  await p.waitForTimeout(400);
  return { p, im };
}
await caso("K05 C-1 comparação no Estúdio: logado fora de data-revisores entra como desenvolvedor e não decide; renato.couto (na lista) decide", async () => {
  const c = await nav.newContext({ viewport: { width: 1440, height: 900 } });
  const { p } = await comparacaoNoHost(c, "joao.dev");
  const r = await p.evaluate(() => { const T = ComparacaoNoEstudio.quadro.contentWindow.SolComparacao, a = T.cmp.rodada().alteracoes[0];
    let d; try { T.cmp.decidir(T.eu, a.id, "aprovar", { versao: { atual: T.cmp.estado.atual.hash, proposta: T.cmp.rodada().proposta.hash } }); d = "decidiu"; } catch (e) { d = e.codigo; }
    return { papel: T.cmp.estado.participantes[T.eu], eu: T.eu, decidir: d, botao: !!T.cmp && !!document.querySelector("[data-aprovar]") }; });
  const c2 = await nav.newContext({ viewport: { width: 1440, height: 900 } });
  const { p: p2 } = await comparacaoNoHost(c2, "renato.couto");
  const r2 = await p2.evaluate(() => { const T = ComparacaoNoEstudio.quadro.contentWindow.SolComparacao; return { papel: T.cmp.estado.participantes[T.eu], pode: T.cmp.pode(T.eu, "decidir") }; });
  await c.close(); await c2.close();
  console.log("K05", JSON.stringify({ r, r2 }));
  ok(r.eu === "joao.dev" && r.papel === "desenvolvedor" && r.decidir === 403, "fora da lista: " + JSON.stringify(r)); ok(r2.papel === "revisor" && r2.pode, "renato.couto: " + JSON.stringify(r2));
});

await caso("K06 C-4 comparação: o hash da tela é o SHA-256 dos BYTES da imagem (não do texto do data URL)", async () => {
  const c = await nav.newContext({ viewport: { width: 1440, height: 900 } });
  const { p, im } = await comparacaoNoHost(c, "renato.couto");
  const h = await p.evaluate(() => { const T = ComparacaoNoEstudio.quadro.contentWindow.SolComparacao; return { atual: T.cmp.estado.atual.hash, proposta: T.cmp.rodada().proposta.hash }; });
  await c.close();
  const bytes = (u) => Buffer.from(u.split(",")[1], "base64");
  const hb = (u) => "sha256:" + createHash("sha256").update(bytes(u)).digest("hex"), ht = (u) => "sha256:" + createHash("sha256").update(u).digest("hex");
  ok(h.atual === hb(im.atual) && h.proposta === hb(im.proposta), "hash não é dos bytes"); ok(h.atual !== ht(im.atual), "ainda é o hash do texto");
});

await caso("K07 C-1 marcação no Estúdio: logado fora de data-revisores não decide (desenvolvedor); renato.couto decide", async () => {
  const res = {};
  for (const u of ["joao.dev", "renato.couto"]) {
    const c = await nav.newContext({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage(); p.on("pageerror", (e) => erros.push(e.message));
    await p.goto(`${BASE}/__host-d6.html?u=${u}`); await p.waitForFunction(() => window.D6NoEstudio, null, { timeout: 10000 }); await p.evaluate(() => D6NoEstudio.abrir());
    await p.waitForFunction(() => { const w = D6NoEstudio.quadro && D6NoEstudio.quadro.contentWindow; return w && w.SolD6 && w.SolD6.pronto; }, null, { timeout: 15000 });
    res[u] = await p.evaluate(() => { const w = D6NoEstudio.quadro.contentWindow, T = w.SolD6.T, r = w.SolD6.r(); return { eu: T.eu, papel: r.estado.participantes[T.eu], decide: r.pode(T.eu, "decidir"), marca: r.pode(T.eu, "marcar") }; });
    await c.close();
  }
  console.log("K07", JSON.stringify(res));
  ok(res["joao.dev"].papel === "desenvolvedor" && !res["joao.dev"].decide && res["joao.dev"].marca, "fora da lista: " + JSON.stringify(res["joao.dev"]));
  ok(res["renato.couto"].papel === "revisor" && res["renato.couto"].decide, "renato.couto: " + JSON.stringify(res["renato.couto"]));
});

await caso("K99 nenhum erro de JavaScript", async () => { ok(!erros.length, erros.slice(0, 3).join(" | ")); });
await nav.close(); srv.close();
for (const [s, n] of R) console.log(s, n);
const f = R.filter((x) => x[0] === "FAIL").length; console.log(`${R.length - f}/${R.length} ${f ? "FAIL" : "PASS"}`);
process.exit(f ? 1 : 0);

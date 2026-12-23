// D5 → D7: a conversa com a Joana INTEGRADA no index.html da SOL v17 (depois de aplicar.sh), modo demonstração, rota do D4 simulada (só GET).
// D7 21/12: componente 1.0.1 (correção da nova mensagem no mesmo protocolo, teste real DEM-20261221-FPQS6ZSW)
// D7 21/12 22:30Z: componente 1.0.2 do D5 (solutions-tests ba608ec, P19-1..3), aplicado sem alteração
// Uso: ESTUDIO=<clone com o patch aplicado> [PLAYWRIGHT=...] node --test integracao-d7/integrado.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";
const RAIZ = process.env.ESTUDIO, PW = process.env.PLAYWRIGHT || "/opt/node-tools/node_modules/playwright";
if (!RAIZ) throw new Error("defina ESTUDIO=<clone do solutions-estudio com o patch aplicado>");
const { chromium } = await import(join(PW, "index.mjs"));
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".json": "application/json", ".webmanifest": "application/manifest+json" };
let srv, base, nav;
before(async () => {
  srv = createServer(async (q, r) => { const c = decodeURIComponent(new URL(q.url, "http://x").pathname); if (c.includes("..")) { r.writeHead(400); return r.end(); }
    try { const b = await readFile(join(RAIZ, c)); r.writeHead(200, { "content-type": T[extname(c)] || "application/octet-stream" }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0, "127.0.0.1");
  await new Promise((ok) => srv.once("listening", ok)); base = `http://127.0.0.1:${srv.address().port}`;
  nav = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
});
after(async () => { await nav?.close(); srv?.close(); });
async function abrir(vp = { width: 1280, height: 800 }) {
  const ctx = await nav.newContext({ viewport: vp, hasTouch: true }); const p = await ctx.newPage(); p.erros = []; p.fora = [];
  p.on("pageerror", (e) => p.erros.push(e.message)); p.on("request", (q) => { if (!q.url().startsWith(base) && !/^(data|blob):/.test(q.url())) p.fora.push(q.method() + " " + q.url()); });
  await p.goto(`${base}/index.html?demo=1`);
  await p.waitForFunction(() => window.EstudioDia && window.EstudioConversa && document.getElementById("edDestino"), null, { timeout: 15000 });
  await p.waitForTimeout(400); return p;
}

const hr = (s) => new Date(Date.now() - s * 1000).toISOString();
test("J-01 liga sozinha no iniciar() da v17, junto com a Central Hoje; sem login nada aparece e nada é lido", async () => {
  const p = await abrir();
  const r = await p.evaluate(() => ({ v: EstudioConversa.VERSAO, ativo: document.body.classList.contains("ec-ativo"), cartoes: document.querySelectorAll(".ec-cartao").length, hoje: EstudioDia.VERSAO, versao: SISTEMA.versao }));
  assert.deepEqual(r, { v: "1.0.2", ativo: true, cartoes: 0, hoje: "2.5.0", versao: 18 });   // D1 v1.6: Central Hoje 2.4.0 (recebimento pela Joana integral)
  assert.deepEqual(p.erros, []); assert.deepEqual(p.fora, []);
  await p.context().close();
});
test("J-02 com o canal ligado: o registro do D8 na conversa abre o cartão; estados e resposta vêm da rota (só GET); Sair desliga", async () => {
  for (const vp of [{ width: 1280, height: 800 }, { width: 800, height: 1280 }, { width: 1366, height: 768 }, { width: 1920, height: 1080 }]) {
    const p = await abrir(vp), metodos = [];
    const prot = "DEM-20261221-INTG0009";
    await p.route(/\/estudio-joana\/estudio\/v1\/pedidos/, (rota) => {
      const q = rota.request(); metodos.push(q.method()); const u = new URL(q.url());
      if (u.pathname.endsWith("/pedidos")) return rota.fulfill({ status: 200, contentType: "application/json", body: '{"pedidos":[]}' });
      return rota.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ situacao: "em_conversa", eventos: [
        { seq: 1, tipo: "pedido", autor: "solicitante", por: "renato.couto", em: hr(11) },
        { seq: 2, tipo: "recebimento_confirmado", autor: "sistema", por: "estudio", em: hr(10) },
        { seq: 3, tipo: "resposta_joana", autor: "joana", por: "joana_mcp", texto: "Combinado.", em: hr(0) }].filter((e) => e.seq > Number(u.searchParams.get("desde") || 0)) }) });
    });
    await p.evaluate(() => { window.joanaAqui = () => true; document.querySelector('#listaProj [data-p="mr"]').click(); });
    await p.waitForTimeout(400);
    await p.evaluate((x) => bolha("motor", "Registrado para a Joana com o protocolo " + x + ". Ela responde por aqui; nada foi enviado ao Motor."), prot);
    try { await p.waitForSelector(`.ec-cartao[data-protocolo="${prot}"].ec-concluida`, { state: "attached", timeout: 6000 })   /* 1.2.0: o cartão existe, oculto pela conversa limpa */; } catch (e) { throw new Error("diag: " + JSON.stringify(await p.evaluate(() => [EstudioConversa.rastros(), [...document.querySelectorAll(".ec-cartao")].map((c) => c.className + " " + c.textContent.slice(0, 160)), document.getElementById("fio").innerText.slice(-160)])) + " metodos=" + metodos.join(",")); }
    assert.match(await p.textContent(`.ec-cartao[data-protocolo="${prot}"] .ec-tempo`), /Respondida em 1[01] s · dentro da meta/);
    await p.waitForTimeout(1200);
    assert.equal(await p.textContent(".ec-bolha .corpo"), "Combinado.");
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, true);
    assert.ok(metodos.length >= 1 && metodos.every((m) => m === "GET"), metodos.join(","));
    await p.evaluate(() => EstudioConversa.desligar()); assert.equal(await p.locator(".ec-cartao, .ec-bolha").count(), 0);
    assert.deepEqual(p.erros, []);
    await p.context().close();
  }
});

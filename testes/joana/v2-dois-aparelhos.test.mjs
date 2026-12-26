// D4 · V-2 (parecer D3 d9f3e1f): a PÁGINA real (index.html, encaixe do D8, histórico do D7, adaptador do D4) em dois navegadores separados,
// com o mesmo login simulado e UM servidor em memória para os dois. Nada sai da máquina.
// Uso: node --test --test-concurrency=1 testes/joana/v2-dois-aparelhos.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
const RAIZ = new URL("../../", import.meta.url).pathname;
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const { chromium } = await import(PW), CHROME = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
let srv, base, nav;
before(async () => {
  srv = createServer((q, r) => { const c0 = decodeURIComponent(new URL(q.url, "http://x").pathname), c = c0 === "/" ? "/index.html" : c0, f = join(RAIZ, c);
    if (c.includes("..") || !existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(c)] || "application/octet-stream", "Cache-Control": "no-store" }); r.end(readFileSync(f)); });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); base = `http://127.0.0.1:${srv.address().port}`; nav = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
});
after(async () => { await nav?.close(); srv?.close(); });

const nuvem = () => ({ ev: [], seq: 0, n: 0, foraLista: false });
async function aparelho(z, viewport) {
  const c = await nav.newContext({ viewport, serviceWorkers: "block" }), B = "/functions/v1/estudio-joana/estudio/v1/pedidos";
  await c.route((u) => !u.href.startsWith(base), async (r) => {
    const q = r.request(), u = new URL(q.url()); if (!u.hostname.endsWith(".supabase.co")) return r.abort();
    if (u.pathname.startsWith(B)) {
      const m = /^(?:\/(DEM-[^/]+))?(\/\w+)?$/.exec(u.pathname.slice(B.length));
      if (q.method() === "POST") { const b = JSON.parse(q.postData()), prot = m[1] || "DEM-20261226-NOVA" + String(++z.n).padStart(4, "0");
        z.ev.push({ prot, seq: ++z.seq, tipo: m[1] ? "mensagem_solicitante" : "pedido", autor: "solicitante", texto: b.texto, em: new Date().toISOString() });
        setTimeout(() => z.ev.push({ prot, seq: ++z.seq, tipo: "resposta_joana", autor: "joana", texto: "Resposta da Joana a: " + b.texto, em: new Date().toISOString() }), 900);
        return r.fulfill({ status: 201, json: { protocolo: prot, situacao: "recebido" } }); }
      if (m[1]) return r.fulfill({ json: { situacao: "em_conversa", eventos: z.ev.filter((e) => e.prot === m[1] && e.seq > Number(u.searchParams.get("desde") || 0)).map(({ prot, ...e }) => e) } });
      if (z.foraLista) return r.fulfill({ status: 503, json: { erro: "fora do ar" } });
      return r.fulfill({ json: { pedidos: [...new Set(z.ev.map((e) => e.prot))].reverse().map((x) => ({ protocolo: x, projeto: "teste", criado_em: z.ev.find((e) => e.prot === x).em })) } });
    }
    if (u.pathname.startsWith("/rest/v1/projetos")) return r.fulfill({ json: [{ id: "teste", nome: "Projeto de teste", codigo: "TST", sigla: "TS", cor: "#334155", ativo: true, ordem: 1 }] });
    return r.fulfill({ json: u.pathname.startsWith("/rest/") ? [] : u.pathname.endsWith("estudio-motor") ? { pedido: null, mensagens: [], versoes: [] } : {} });
  });
  const SESSAO = { access_token: "h." + Buffer.from('{"sub":"u-1"}').toString("base64") + ".x", user: { id: "u-1", email: "renato.couto@teste.invalid", user_metadata: { usuario: "renato.couto", nome: "Renato Couto" } } };
  await c.addInitScript((s) => { if (window.top === window) sessionStorage.setItem("sol_sessao", s); }, JSON.stringify(SESSAO));
  const p = await c.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(base + "/index.html"); await p.waitForSelector("#menuGestao [data-v]", { state: "attached", timeout: 20000 }); await p.waitForFunction(() => E.projeto?.id === "teste" && document.getElementById("txt") && SolCanalJoana.decidir({ ia: "auto", projeto: "teste", token: "x" }), null, { timeout: 20000 });
  await p.waitForSelector("#fio > *"); await p.waitForLoadState("networkidle");   // o projeto termina de abrir (a caixa é redesenhada) antes de digitar
  const digitar = async (t) => { await p.evaluate(() => { E.ia = "joana"; }); await p.fill("#txt", t); await p.click("#btEnv"); };
  const enviar = async (t) => { await digitar(t); await p.waitForFunction((x) => [...document.querySelectorAll("#fio .m.joana .corpo")].some((y) => y.textContent === "Resposta da Joana a: " + x), t, { timeout: 20000 });
    await p.waitForFunction(() => !EstudioJoanaRapida.aguardando().length, null, { timeout: 20000 }); return z.ev.find((e) => e.texto === t).prot; };
  return { c, p, erros, digitar, enviar };
}
const PC = { width: 1280, height: 800 }, CEL = { width: 390, height: 844 };

test("VT-1 computador → celular: o celular mostra a conversa e a mensagem entra no mesmo pedido; '+ Nova' continua abrindo outro", async () => {
  const z = nuvem(), pc = await aparelho(z, PC), A = await pc.enviar("Encaminhe ao D1: corrija a divergência."), cel = await aparelho(z, CEL);
  await cel.p.waitForFunction(() => /corrija a divergência/.test(document.getElementById("fio").innerText), null, { timeout: 20000 });
  assert.equal(await cel.enviar("Prossiga com o pedido da mensagem 1."), A); assert.equal(await cel.enviar("Mais um detalhe."), A); assert.equal(z.n, 1, "nenhum pedido a mais");
  await cel.p.evaluate(() => document.getElementById("btNova").click()); const B = await cel.enviar("Outro assunto, conversa nova."); assert.notEqual(B, A);
  assert.equal(await pc.enviar("Sigo no computador."), A, "o computador continua no pedido dele");
  assert.deepEqual([...pc.erros, ...cel.erros], []); await pc.c.close(); await cel.c.close();
});
test("VT-2 lista fora do ar no celular: a mensagem fica guardada, nenhum pedido é aberto, e o reenvio entra na conversa certa", async () => {
  const z = nuvem(), pc = await aparelho(z, PC), A = await pc.enviar("Pedido feito no computador."); z.foraLista = true; const cel = await aparelho(z, CEL);
  await cel.digitar("Prossiga pelo celular."); await cel.p.waitForFunction(() => (SolCanalJoana.pendentes("teste") || []).length === 1, null, { timeout: 20000 }); assert.equal(z.n, 1);
  z.foraLista = false; await cel.p.evaluate(() => window.dispatchEvent(new Event("online"))); await cel.p.waitForFunction(() => !(SolCanalJoana.pendentes("teste") || []).length, null, { timeout: 20000 });
  assert.deepEqual(z.ev.filter((e) => e.texto === "Prossiga pelo celular.").map((e) => e.prot), [A]); assert.equal(z.n, 1); assert.deepEqual(cel.erros, []); await pc.c.close(); await cel.c.close();
});

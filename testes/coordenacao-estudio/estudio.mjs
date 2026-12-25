// D7 · Estúdio deste ramo no Chromium, com login simulado. A porta (window.COORDENACAO_PORTA) é ligada a funções do teste. Nada sai da máquina.
import { createServer } from "node:http"; import { readFileSync, existsSync, mkdirSync } from "node:fs"; import { join, extname } from "node:path";
const RAIZ = new URL("../../", import.meta.url).pathname, PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const { chromium } = await import(PW), CHROME = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined), FOTOS = process.env.FOTOS || ""; if (FOTOS) mkdirSync(FOTOS, { recursive: true });
export const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/manifest+json" };
export const TELAS = { "galaxy-paisagem": { viewport: { width: 1205, height: 753 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2.125 }, "tablet-paisagem": { viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1.5 }, "tablet-navegador": { viewport: { width: 1280, height: 672 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1.5 }, "tablet-retrato": { viewport: { width: 800, height: 1280 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1.5 }, "notebook-1366": { viewport: { width: 1366, height: 768 } } };
export const SESSAO = { access_token: "h." + Buffer.from('{"sub":"u-1"}').toString("base64") + ".x", user: { id: "u-1", email: "renato.couto@teste.invalid", user_metadata: { usuario: "renato.couto", nome: "Renato Couto" } } };
let srv, nav, base; export const navegador = () => nav;
export async function ligar() {
  srv = createServer((q, r) => { const c = decodeURIComponent(new URL(q.url, "http://x").pathname), f = join(RAIZ, c); if (c.includes("..") || !existsSync(f) || c.endsWith("/")) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": TIPOS[extname(c)] || "application/octet-stream" }); r.end(readFileSync(f)); });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); base = `http://127.0.0.1:${srv.address().port}`; nav = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
}
export async function desligar() { await nav?.close(); srv?.close(); }
/** estudio(metodo, caminho, corpo) → {status, corpo} serve a conversa e a porta; null na porta = tela sem o D8 */
export async function abrir({ estudio, pedidos, central, assinar, tela = "tablet-paisagem", porta = {} }) {
  const c = await nav.newContext({ ...TELAS[tela], serviceWorkers: "block" }), rede = [];
  await c.route((u) => !u.href.startsWith(base), async (r) => {
    const q = r.request(), u = new URL(q.url()); if (!u.hostname.endsWith(".supabase.co")) return r.abort();
    if (/\/ordens(\/|$)|\/maestro\//.test(u.pathname)) rede.push(u.pathname);
    const m = /^\/functions\/v1\/estudio-joana(\/estudio\/v1\/pedidos.*)$/.exec(u.pathname);
    if (m) { if (m[1] === "/estudio/v1/pedidos" && q.method() === "GET") return r.fulfill({ json: { pedidos: u.searchParams.get("projeto") === "teste" ? await pedidos() : [] } }); const x = await estudio(q.method(), m[1] + u.search, q.postData() ? JSON.parse(q.postData()) : undefined); return r.fulfill({ status: x.status, json: x.corpo }); }
    if (u.pathname.startsWith("/rest/v1/projetos")) return r.fulfill({ json: [["teste", "Projeto de teste", "TST"], ["outro", "Outro projeto", "OUT"]].map(([id, nome, codigo], i) => ({ id, nome, codigo, sigla: codigo.slice(0, 2), cor: "#334155", ativo: true, ordem: i })) });
    return r.fulfill({ json: u.pathname.startsWith("/rest/") ? [] : u.pathname.endsWith("estudio-motor") ? { pedido: null, mensagens: [], versoes: [] } : {} });
  });
  await c.addInitScript((x) => { if (window.top === window && !sessionStorage.getItem("__t")) { sessionStorage.setItem("__t", "1"); sessionStorage.setItem("sol_sessao", x); localStorage.setItem("sol_projeto", '"teste"'); } }, JSON.stringify(SESSAO));
  const p = await c.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message));
  if (porta) {
    await p.exposeFunction("t_estudio", async (...a) => (await estudio(...a)) ?? null); if (central) await p.exposeFunction("t_central", async (...a) => (await central(...a)) ?? null); await p.exposeFunction("t_assinar", async (t, k) => { try { return { ok: await assinar(t, k) }; } catch (e) { return { nome: e.name, erro: e.message }; } });
    await p.addInitScript(({ central, extra }) => { const sem = (r) => { if (!r) throw new TypeError("rede"); return r; };
      window.COORDENACAO_PORTA = { estudio: async (...a) => sem(await window.t_estudio(...a)), ...(central ? { central: async (...a) => sem(await window.t_central(...a)) } : {}), assinar: async (t, k) => { const r = await window.t_assinar(t, k); if (r.nome) throw Object.assign(new Error(r.erro), { name: r.nome }); return r.ok; }, ...extra }; }, { central: !!central, extra: porta });
  }
  await p.goto(base + "/index.html"); await p.waitForFunction(() => E.projeto?.id === "teste" && document.querySelectorAll("#fio > .m").length > 1, null, { timeout: 20000 });
  return { c, p, erros, rede, reler: () => p.evaluate(() => EstudioCoordenacao.atualizar()), foto: async (n) => { if (FOTOS) { await p.waitForTimeout(250); await p.screenshot({ path: join(FOTOS, n + ".png") }); } } };
}

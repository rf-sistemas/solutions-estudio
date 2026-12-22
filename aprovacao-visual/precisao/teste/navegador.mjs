// Navegador de verdade (Chrome headless, protocolo DevTools) para os testes da leitura das marcações. Sem dependências.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";
export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml" };
export const espera = (ms) => new Promise((r) => setTimeout(r, ms));
export async function abrirNavegador({ paginas = {}, raiz = RAIZ } = {}) {
  const srv = createServer((q, r) => {
    const p = decodeURIComponent(new URL(q.url, "http://x").pathname); if (paginas[p]) { r.writeHead(200, { "content-type": TIPOS[".html"] }); return r.end(paginas[p]); }
    const cam = resolve(raiz, "." + p); if (!cam.startsWith(raiz) || !existsSync(cam) || statSync(cam).isDirectory()) { r.writeHead(404); return r.end("não achei"); }
    r.writeHead(200, { "content-type": TIPOS[extname(cam)] || "application/octet-stream" }); r.end(readFileSync(cam));
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const perfil = mkdtempSync(join(tmpdir(), "d6prec-"));
  const ch = spawn(process.env.CHROME || "google-chrome", ["--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", "--remote-debugging-port=0", `--user-data-dir=${perfil}`, "--window-size=1440,900", "about:blank"], { stdio: "ignore" });
  let ws; for (let i = 0; i < 100 && !ws; i++) { try { const porta = readFileSync(join(perfil, "DevToolsActivePort"), "utf8").split("\n")[0]; const p = (await (await fetch(`http://127.0.0.1:${porta}/json`)).json()).find((x) => x.type === "page"); if (p) ws = new WebSocket(p.webSocketDebuggerUrl); } catch (_) {} if (!ws) await espera(150); }
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map(), erros = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } if (d.method === "Runtime.exceptionThrown") erros.push(d.params.exceptionDetails?.exception?.description || "exceção"); if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") erros.push(d.params.args.map((a) => a.value ?? a.description).join(" ")); };
  const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; pend.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  await cdp("Runtime.enable"); await cdp("Page.enable");
  const js = async (expression) => { const r = await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || "erro na página"); return r.result?.result?.value; };
  const aguardar = async (expr, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(expr).catch(() => false)) return; await espera(60); } throw new Error("tempo esgotado: " + expr); };
  return { base: `http://127.0.0.1:${srv.address().port}`, cdp, js, aguardar, erros,
    ir: (u) => cdp("Page.navigate", { url: /^(http|file):/.test(u) ? u : `http://127.0.0.1:${srv.address().port}${u}` }),
    tela: async (w, h, mobile = false) => { await cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile }); await cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile, maxTouchPoints: 10 }); },
    foto: async (cam, clip) => { const r = await cdp("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 1 } } : {}) }); mkdirSync(dirname(cam), { recursive: true }); writeFileSync(cam, Buffer.from(r.result.data, "base64")); },
    fechar: async () => { ws.close(); const fim = new Promise((ok) => ch.once("exit", ok)); ch.kill(); await fim; srv.close(); try { rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (_) { /* pasta temporária ainda em uso */ } } };
}

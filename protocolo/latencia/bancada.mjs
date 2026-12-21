// Bancada de latência "envio → tela" (D1, 21/12/2026). Tudo local e descartável: Postgres 16, um "Edge" em Node, um modelo
// simulado com perfis de tempo, um empurrador por WebSocket (o papel do Supabase Realtime) e uma tela real no Chrome headless.
// O relógio da medição é o da PRÓPRIA TELA: do clique em "enviar" até o texto da resposta aparecer no DOM.
// Nada sai desta máquina; nenhum serviço pago; nenhum dado do HML.
// Uso: node bancada.mjs [repeticoes] > saida.json
import { spawn, execFileSync } from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import http from "node:http";
import pg from "pg"; import { WebSocketServer } from "ws"; import puppeteer from "puppeteer-core";

const N = Number(process.argv[2] ?? 20), PG = "/usr/lib/postgresql/16/bin", porta = 55400 + Math.floor(Math.random() * 90);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bancada-")); fs.chmodSync(dir, 0o777);
const comoNobody = { uid: process.getuid() === 0 ? 65534 : undefined };
execFileSync(PG + "/initdb", ["-D", dir + "/db", "-A", "trust", "-U", "t", "--locale=C"], { stdio: "ignore", ...comoNobody });
execFileSync(PG + "/pg_ctl", ["-D", dir + "/db", "-l", dir + "/pg.log", "-o", `-p ${porta} -k ${dir} -c listen_addresses=`, "-w", "start"], { stdio: "ignore", ...comoNobody });
const cfg = { host: dir, port: porta, user: "t", database: "postgres" };
const db = new pg.Client(cfg); await db.connect();
await db.query(`create table mensagens (id bigserial primary key, protocolo text, autor text, texto text, final boolean default false, em timestamptz default clock_timestamp());
  create function avisa() returns trigger language plpgsql as $$ begin
    if new.autor = 'renato' then perform pg_notify('nova_msg', new.id::text);      -- "processamento imediato": gatilho no INSERT (sem cron)
    else perform pg_notify('resposta', row_to_json(new)::text); end if;           -- o que o Realtime (postgres_changes) entregaria
    return new; end $$;
  create trigger t after insert or update on mensagens for each row execute function avisa();`);

// ---- "modelo" simulado: SSE com tempo até o 1º trecho (ttft) e ritmo de saída (tok/s). Perfis = premissas, não medições.
let perfil = { ttft: 0, tps: 1e9, tokens: 120 };
const llm = http.createServer(async (req, res) => {
  res.writeHead(200, { "content-type": "text/event-stream" });
  await new Promise((r) => setTimeout(r, perfil.ttft));
  const passo = Math.max(1, Math.round(perfil.tps / 20));   // 20 rajadas por segundo
  for (let i = 0; i < perfil.tokens; i += passo) { res.write(`data: ${"palavra ".repeat(Math.min(passo, perfil.tokens - i))}\n\n`); await new Promise((r) => setTimeout(r, 1000 * passo / perfil.tps)); }
  res.end("data: [FIM]\n\n");
}).listen(0); const portaLLM = llm.address().port;

// ---- "Edge" (o que seria a função do Supabase acionada pelo gatilho): lê a mensagem, chama o modelo em streaming e grava a resposta
const edge = new pg.Client(cfg); await edge.connect(); await edge.query("listen nova_msg");
const grava = new pg.Client(cfg); await grava.connect();
edge.on("notification", async (n) => {
  const { rows: [m] } = await grava.query("select * from mensagens where id = $1", [n.payload]);
  const r = await fetch(`http://127.0.0.1:${portaLLM}/`); let texto = "", id = null, ultimo = 0;
  for await (const pedaco of r.body) {
    for (const l of new TextDecoder().decode(pedaco).split("\n").filter((x) => x.startsWith("data: "))) {
      const t = l.slice(6); if (t === "[FIM]") continue; texto += t;
      if (id === null) id = (await grava.query("insert into mensagens(protocolo, autor, texto) values ($1,'joana',$2) returning id", [m.protocolo, texto])).rows[0].id;
      else if (Date.now() - ultimo > 150) { await grava.query("update mensagens set texto = $2 where id = $1", [id, texto]); ultimo = Date.now(); }
    }
  }
  if (id !== null) await grava.query("update mensagens set texto = $2, final = true where id = $1", [id, texto]);
});

// ---- "Realtime": empurra cada mudança da resposta para a tela por WebSocket
const rt = new pg.Client(cfg); await rt.connect(); await rt.query("listen resposta");
const web = http.createServer(async (req, res) => {
  if (req.url === "/") { res.writeHead(200, { "content-type": "text/html" }); return res.end(TELA); }
  if (req.url.startsWith("/enviar")) { const p = new URL(req.url, "http://x").searchParams.get("p"); await grava.query("insert into mensagens(protocolo, autor, texto) values ($1,'renato','oi Joana')", [p]); res.end("ok"); return; }
  res.writeHead(404).end();
}).listen(0); const wss = new WebSocketServer({ server: web });
rt.on("notification", (n) => { for (const c of wss.clients) c.send(n.payload); });
const TELA = `<!doctype html><meta charset=utf-8><div id=conversa></div><script>
const ws = new WebSocket("ws://" + location.host); let pend = null;
ws.onmessage = (e) => { const r = JSON.parse(e.data); if (!pend || r.protocolo !== pend.p) return;
  let el = document.getElementById("r" + r.id); if (!el) { el = document.createElement("p"); el.id = "r" + r.id; document.getElementById("conversa").append(el); }
  el.textContent = r.texto;   // a resposta está NA TELA
  requestAnimationFrame(() => { if (pend.primeiro == null) pend.primeiro = performance.now() - pend.t0;
    if (r.final && pend.final == null) { pend.final = performance.now() - pend.t0; pend.resolve({ primeiro: pend.primeiro, final: pend.final }); } }); };
window.enviar = (p) => new Promise((resolve) => { pend = { p, t0: performance.now(), resolve }; fetch("/enviar?p=" + p); });
window.pronto = new Promise((r) => (ws.onopen = r));
</script>`;

const nav = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--headless=new"] });
const pag = await nav.newPage(); await pag.goto(`http://127.0.0.1:${web.address().port}/`); await pag.evaluate(() => window.pronto);
const PERFIS = {
  "so-infra (modelo instantâneo)": { ttft: 0, tps: 1e9, tokens: 120 },
  "modelo rápido sem raciocínio (premissa: 1º trecho 0,8 s; 80 tok/s; 150 tokens)": { ttft: 800, tps: 80, tokens: 150 },
  "modelo com raciocínio curto (premissa: 1º trecho 4 s; 60 tok/s; 150 tokens)": { ttft: 4000, tps: 60, tokens: 150 },
  "modelo com raciocínio longo (premissa: 1º trecho 12 s; 50 tok/s; 200 tokens)": { ttft: 12000, tps: 50, tokens: 200 },
};
const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return Math.round(s[Math.min(s.length - 1, Math.floor(q * s.length))]); };
const saida = { versao: "BANCADA-LATENCIA/1", em: new Date().toISOString(), repeticoes: N, perfis: {} };
for (const [nome, p] of Object.entries(PERFIS)) {
  perfil = p; const prim = [], fin = [];
  for (let i = 0; i < N; i++) { const r = await pag.evaluate((x) => window.enviar(x), `${nome.slice(0, 8)}-${i}`); prim.push(r.primeiro); fin.push(r.final); }
  saida.perfis[nome] = { primeiro_texto_ms: { p50: pct(prim, 0.5), p95: pct(prim, 0.95), max: Math.round(Math.max(...prim)) }, resposta_completa_ms: { p50: pct(fin, 0.5), p95: pct(fin, 0.95), max: Math.round(Math.max(...fin)) } };
}
console.log(JSON.stringify(saida, null, 1));
await nav.close(); for (const c of [db, edge, grava, rt]) await c.end(); llm.close(); web.close();
execFileSync(PG + "/pg_ctl", ["-D", dir + "/db", "-m", "fast", "-w", "stop"], { stdio: "ignore", ...comoNobody }); fs.rmSync(dir, { recursive: true, force: true });
process.exit(0);

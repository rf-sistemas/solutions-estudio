// D8 · Demanda nº 20 · item 10 — ENSAIO do encaixe na SOL v14 publicada do D7 (@96ee6e3, main) SEM alterar a v14: numa cópia descartável.
//  1. git worktree temporário em 96ee6e3 → `git apply --check` e aplica sol-v14-canal-joana.patch SÓ na cópia;
//  2. junta, como ficaria depois do merge, o encaixe do D8 e os 2 módulos do D4 @9835cf8 (joana-estudio-d4/…), sem cópia no ramo;
//  3. abre a v14 no Chromium (Playwright pré-instalado) com ?token= (modo LOCAL da própria v14). TODA chamada ao Supabase é interceptada:
//     /functions/v1/estudio-joana/estudio/v1/* → anfitrião do D8 + rota do D4 + banco v4 do D4 no PGlite (ou Postgres 16 com D4_PSQL);
//     /rest/v1/projetos → um projeto fictício; o Motor (estudio-motor) só é contado. Nada sai da máquina.
//  Cenários: A) como está no patch (desligado) = SOL igual à v14 (Automático vai ao Motor);  B) data-ligado="1" = Automático → Joana
//  (DEM, Motor 0), Motor sem protocolo bloqueado, queda de rede guarda e o segundo toque chega UMA vez.
// Uso (da raiz do repositório): node estudio-integrado/canal-d4/encaixe-sol/ensaiar-sol-v14.mjs [--imagens <dir>]
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync, existsSync, cpSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, dirname, resolve, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url)), RAIZ = resolve(AQUI, "../../..");
const IMG = process.argv.includes("--imagens") ? resolve(process.argv[process.argv.indexOf("--imagens") + 1]) : null;
const V14 = "96ee6e3", D4C = "9835cf8";
const git = (...a) => execFileSync("git", ["-C", RAIZ, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const { laboratorio, bancoPGlite, bancoPsql, ORIGEM } = await import("../teste/apoio.mjs");
const { chromium } = createRequire(import.meta.url)("playwright");

const R = []; const caso = async (n, fn) => { try { await fn(); R.push(["PASS", n]); } catch (e) { R.push(["FAIL", n + " — " + e.message]); } };
const ok = (c, m) => { if (!c) throw new Error(m); };
const WT = mkdtempSync(join(tmpdir(), "d8-v14-")), SERVE = mkdtempSync(join(tmpdir(), "d8-v14-serve-"));
let srv = null, nav = null, banco = null;
try {
  git("worktree", "add", "--detach", WT, V14);
  const PATCH = join(AQUI, "sol-v14-canal-joana.patch");
  await caso("S01 patch aplica limpo na v14 publicada do D7 (@96ee6e3, main) — só numa cópia; muda apenas index.html", async () => {
    execFileSync("git", ["-C", WT, "apply", "--check", PATCH]); execFileSync("git", ["-C", WT, "apply", PATCH]);
    ok(execFileSync("git", ["-C", WT, "diff", "--name-only"], { encoding: "utf8" }).trim() === "index.html", "o patch mexe em outro arquivo");
    ok(git("rev-parse", V14 + ":index.html").trim() === execFileSync("git", ["-C", WT, "rev-parse", "HEAD:index.html"], { encoding: "utf8" }).trim(), "a v14 do ramo mudou");
  });
  cpSync(WT, SERVE, { recursive: true, filter: (s) => !s.includes("/.git") });
  mkdirSync(join(SERVE, "estudio-integrado/canal-d4/encaixe-sol"), { recursive: true });
  cpSync(join(AQUI, "sol-canal-joana.js"), join(SERVE, "estudio-integrado/canal-d4/encaixe-sol/sol-canal-joana.js"));
  for (const f of ["nucleo/cliente-estudio.mjs", "adaptador/canal-joana-d4.mjs"]) {
    mkdirSync(join(SERVE, "joana-estudio-d4", dirname(f)), { recursive: true });
    writeFileSync(join(SERVE, "joana-estudio-d4", f), git("show", `${D4C}:joana-estudio-d4/${f}`));
  }
  const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".webmanifest": "application/manifest+json" };
  srv = createServer((q, r) => { const f = join(SERVE, normalize(decodeURIComponent(new URL(q.url, "http://x").pathname)));
    if (!f.startsWith(SERVE) || !existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": TIPOS[extname(f)] || "application/octet-stream" }); r.end(readFileSync(f)); });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const BASE = `http://127.0.0.1:${srv.address().port}/index.html`;
  banco = process.env.D4_PSQL ? bancoPsql() : await bancoPGlite();
  const L = laboratorio(banco);
  nav = await chromium.launch();
  const chamadas = { motor: 0, joana: 0, outras: [] };
  async function pagina(ligado) {
    const html = readFileSync(join(WT, "index.html"), "utf8");
    writeFileSync(join(SERVE, "index.html"), ligado ? html.replace('data-rota="estudio-joana"></script>', 'data-rota="estudio-joana" data-ligado="1"></script>') : html);
    const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block" });
    const p = await ctx.newPage(); const rede = { ok: true };
    await ctx.route((u) => !u.href.startsWith(`http://127.0.0.1:${srv.address().port}/`), async (rt) => {
      const q = rt.request(), u = new URL(q.url());
      if (!u.hostname.endsWith(".supabase.co")) return rt.abort();
      const m = /^\/functions\/v1\/estudio-joana(\/estudio\/v1\/.*)$/.exec(u.pathname);
      if (m) {
        chamadas.joana++; if (!rede.ok) return rt.abort("internetdisconnected");
        const x = await L.atender({ metodo: q.method(), url: m[1] + u.search, cabecalhos: { ...q.headers(), origin: ORIGEM }, corpo: q.postData() });
        return rt.fulfill({ status: x.status, headers: { ...x.cabecalhos, "access-control-allow-origin": "*" }, body: JSON.stringify(x.corpo) });
      }
      if (u.pathname === "/functions/v1/estudio-motor") {   // "abrir" é a leitura que a v14 já faz ao abrir a conversa; só "pedido" gasta o Motor
        const acao = (() => { try { return JSON.parse(q.postData() || "{}").acao; } catch (_) { return null; } })();
        if (acao !== "abrir") chamadas.motor++;
        return rt.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(acao === "abrir" ? { pedido: null, mensagens: [], versoes: [] } : { pedido: { etapa: 2 } }) });
      }
      if (u.pathname.startsWith("/rest/v1/projetos")) return rt.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([{ id: "teste", nome: "Projeto interno de teste (fictício)", codigo: "TST", sigla: "TS", cor: "#334155", ativo: true, ordem: 1 }]) });
      chamadas.outras.push(q.method() + " " + u.pathname);
      return rt.fulfill({ status: 200, contentType: "application/json", body: u.pathname.startsWith("/rest/") ? "[]" : "{}" });
    });
    const token = L.sessoes.entrar("func01", "Ana Fictícia");
    await p.goto(BASE + "?token=" + encodeURIComponent(token)); await p.waitForFunction(() => typeof E !== "undefined" && E.projeto && document.getElementById("txt"), null, { timeout: 20000 });
    if (ligado) await p.waitForFunction(() => window.SolCanalJoana && SolCanalJoana.decidir({ ia: "auto", projeto: "teste", token: "x" }), null, { timeout: 20000 });
    return { p, ctx, rede };
  }
  const escrever = async (p, t, ia = "auto") => { await p.evaluate((ia) => { E.ia = ia; }, ia); await p.fill("#txt", t); await p.click("#btEnv"); };
  const pedidosNoBanco = async () => (await banco.sql("select count(*)::int n from estudio_joana.pedidos"))[0].n;

  await caso("S02 desligado (como no patch): a SOL faz o que a v14 faz — Automático vai ao Motor, nenhum DEM", async () => {
    const { p, ctx } = await pagina(false); const antes = await pedidosNoBanco();
    ok(await p.evaluate(() => SolCanalJoana.LIGADO === false && SolCanalJoana.decidir({ ia: "auto", projeto: "teste", token: "x" }) === null), "encaixe ligado sem data-ligado");
    ok(await p.evaluate(() => IAS.find((i) => i.id === "joana").ok === false && /hoje o Motor/.test(IAS[0].nota)), "IAS mudou com o encaixe desligado");
    await escrever(p, "Pedido de teste com o encaixe desligado."); await p.waitForTimeout(1200);
    ok(chamadas.motor === 1 && chamadas.joana === 0 && (await pedidosNoBanco()) === antes, JSON.stringify(chamadas));
    await ctx.close();
  });
  await caso("S03 ligado: Automático → Joana pela rota autenticada; protocolo DEM na conversa; Motor 0; IAS mostra a Joana disponível", async () => {
    chamadas.motor = 0; const { p, ctx } = await pagina(true); const antes = await pedidosNoBanco();
    ok(await p.evaluate(() => IAS.find((i) => i.id === "joana").ok === true && /Joana/.test(IAS[0].nota)), "IAS");
    await escrever(p, "Quero um relatório semanal de entregas do projeto de teste.");
    await p.waitForFunction(() => /protocolo DEM-\d{8}-[0-9A-Z]{8}/.test(document.getElementById("fio").textContent), null, { timeout: 15000 });
    ok(chamadas.motor === 0, "Motor chamado"); ok((await pedidosNoBanco()) === antes + 1, "pedido não chegou ao banco v4");
    ok(await p.evaluate(() => document.getElementById("txt").value === ""), "texto não limpou");
    if (IMG) { mkdirSync(IMG, { recursive: true }); await p.screenshot({ path: join(IMG, "21-sol-v14-encaixe-joana.png") }); }
    await ctx.close();
  });
  await caso("S04 ligado: Motor escolhido sem protocolo autorizado é bloqueado (escolherCanal do D4); nada sai", async () => {
    chamadas.motor = 0; chamadas.joana = 0; const { p, ctx } = await pagina(true);
    await escrever(p, "Pedido direto ao Motor sem protocolo.", "motor"); await p.waitForTimeout(800);
    ok(chamadas.motor === 0 && chamadas.joana === 0, JSON.stringify(chamadas));
    ok(/protocolo autorizado pelo Renato/.test(await p.textContent("#aviso")), "aviso");
    await ctx.close();
  });
  await caso("S05 ligado: sem conexão o pedido fica guardado e o texto continua na caixa; o segundo toque, com a rede de volta, chega UMA vez", async () => {
    const { p, ctx, rede } = await pagina(true); const antes = await pedidosNoBanco();
    await p.evaluate(() => localStorage.removeItem("sol_joana:joana_conversa:sessao:teste"));   // conversa nova
    rede.ok = false; await escrever(p, "Pedido escrito com a internet caída, sem duplicar."); await p.waitForTimeout(1200);
    ok(/guardado/.test(await p.textContent("#aviso")) && (await p.inputValue("#txt")).includes("internet caída"), "aviso/rascunho");
    ok(await p.evaluate(() => SolCanalJoana.pendentes("teste").length) === 1, "não guardou");
    rede.ok = true; await p.click("#btEnv");
    await p.waitForFunction(() => /protocolo DEM-/.test(document.getElementById("fio").textContent), null, { timeout: 15000 });
    await p.evaluate(() => SolCanalJoana.retomar({ projeto: "teste", token: sessao.access_token, func: FUNC, anon: CONFIG.anon }));
    ok((await pedidosNoBanco()) === antes + 1, "duplicou ou não chegou: " + ((await pedidosNoBanco()) - antes));
    ok(await p.evaluate(() => SolCanalJoana.pendentes("teste").length) === 0, "ficou pendente");
    await ctx.close();
  });
  await caso("S06 ligado, com o rascunho do D7 (paineis/estudio-rascunho.js, v14): marcação do D6 vira rascunho com imagem; Enviar leva texto + imagem à Joana com o MESMO SHA-256 dos bytes; o rascunho é confirmado pelo DEM (não volta)", async () => {
    chamadas.motor = 0; const { p, ctx } = await pagina(true);
    const r = JSON.parse(await p.evaluate(async () => {
      sessao.user = { email: "ana.ficticia@laboratorio.invalid" };                 // login fictício com usuário (o D7 guarda o rascunho por pessoa)
      localStorage.removeItem("sol_joana:joana_conversa:sessao:teste");
      const cv = document.createElement("canvas"); cv.width = 200; cv.height = 90; const g = cv.getContext("2d"); g.fillStyle = "#eef2f8"; g.fillRect(0, 0, 200, 90); g.strokeStyle = "#e53935"; g.lineWidth = 4; g.strokeRect(60, 20, 90, 45);
      const dados = cv.toDataURL("image/png"), bin = atob(dados.split(",")[1]), u8 = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      const sha = [...new Uint8Array(await crypto.subtle.digest("SHA-256", u8))].map((x) => x.toString(16).padStart(2, "0")).join("");
      const k = EstudioRascunho.chave(SOL_VISUAL.pessoa.id, SOL_VISUAL.projeto);
      localStorage.setItem(k, JSON.stringify({ itens: [{ id: "r1", em: new Date().toISOString(), origem: "Marcar alterações", texto: "Aumentar o botão de check-in (ver marcação).", anexos: [{ nome: "imagem-marcada.png", dados, tipo: "image/png", sha256: sha }], noCompositor: true }] }));
      document.body.appendChild(document.createElement("div"));                   // o D7 devolve o rascunho à caixa quando a tela muda
      return JSON.stringify({ k, sha });
    }));
    await p.waitForFunction(() => document.getElementById("txt").value.includes("check-in") && E.pendentes.length === 1, null, { timeout: 10000 });
    await p.evaluate(() => { E.ia = "auto"; }); await p.click("#btEnv");
    await p.waitForFunction(() => /protocolo DEM-/.test(document.getElementById("fio").textContent), null, { timeout: 15000 });
    ok(chamadas.motor === 0, "Motor chamado");
    ok(await p.evaluate((k) => localStorage.getItem(k) === null, r.k), "rascunho do D7 continuou pendente");
    const ax = await banco.sql("select count(*)::int n from estudio_joana.anexos where sha256 = $1", [r.sha]).catch(async () => [{ n: -1 }]);
    ok(ax[0].n >= 1, "imagem não chegou com o mesmo SHA-256 (" + ax[0].n + ")");
    await p.reload(); await p.waitForTimeout(1500);
    ok(!(await p.inputValue("#txt")).includes("check-in"), "rascunho voltou depois de enviado");
    await ctx.close();
  });
  ok(true, ""); if (chamadas.outras.length) console.log("chamadas ao Supabase respondidas localmente (fictícias):", [...new Set(chamadas.outras)].join(", "));
} finally {
  try { await nav?.close(); } catch (_) {} try { srv?.close(); } catch (_) {} try { await banco?.fechar?.(); } catch (_) {}
  try { git("worktree", "remove", "--force", WT); } catch (_) {} rmSync(SERVE, { recursive: true, force: true }); rmSync(WT, { recursive: true, force: true });
}
for (const [r, n] of R) console.log(r, n);
const f = R.filter((x) => x[0] === "FAIL").length; console.log(`\n${R.length - f}/${R.length} PASS`); process.exitCode = f ? 1 : 0;

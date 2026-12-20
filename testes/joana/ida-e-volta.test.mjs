// Demanda 20 · prioridade 1 (D7) — PROVA DE CONCEITO de ida e volta da Joana NA CONVERSA DO ESTÚDIO (SOL v14 publicada + este ramo).
//
// O que é de verdade aqui (os 3 arquivos do D8/D4 estão no ramo IDÊNTICOS aos dos donos, conferidos pelo blob em J-00):
//   ida   = index.html deste ramo + encaixe do D8 (sol-canal-joana.js @4cc3f05) + cliente e adaptador do D4 (@be0b5be);
//   rota  = rota HTTP do D4 (estudio-joana.ts) atrás do anfitrião do D8, sobre o banco v3 do D4 (PGlite, dados fictícios);
//   Joana = as FERRAMENTAS MCP do D4 (estudio_caixa, estudio_responder), as mesmas que a Joana usa pelo conector.
// O que NÃO é a Joana: o texto da resposta é FIXO e diz que foi gravado pelo teste. Nada aqui gera ou imita resposta.
// Supabase interceptado; o Motor só é contado (tem de ficar em 0 no canal da Joana).
//
// Precisa do laboratório do D8 (worktree de 4cc3f05 com `npm install` em estudio-integrado/canal-d4 e .banco/ gerado):
//   D8_LAB=/tmp/d8wt node --test --test-concurrency=1 testes/joana/ida-e-volta.test.mjs     (sem D8_LAB: os testes são pulados)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { execFileSync } from "node:child_process";

const RAIZ = new URL("../../", import.meta.url).pathname;
const LAB = process.env.D8_LAB, D8C = "4cc3f05", D4C = "be0b5be";
const pular = !LAB || !existsSync(join(LAB || "/x", "estudio-integrado/canal-d4/node_modules")) ? "sem D8_LAB (laboratório do D8 com PGlite)" : false;
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const CHROME = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".png": "image/png", ".css": "text/css", ".webmanifest": "application/manifest+json" };
export const RESPOSTA = "[PROVA DE CONCEITO D7] Texto fixo gravado pelo teste com a ferramenta estudio_responder do D4. Não foi escrito pela Joana.";

const git = (...a) => execFileSync("git", ["-C", RAIZ, ...a]);
function doDono(commit, rel) {   // conteúdo exatamente igual ao blob do dono
  const c = git("show", `${commit}:${rel}`), blob = git("rev-parse", `${commit}:${rel}`).toString().trim();
  assert.equal(execFileSync("git", ["hash-object", "--stdin"], { input: c }).toString().trim(), blob, rel);
  return c;
}

let srv, base, nav, L, banco, troca = {}, ligado = false;
export const DOS_DONOS = [[D8C, "estudio-integrado/canal-d4/encaixe-sol/sol-canal-joana.js"], [D4C, "joana-estudio-d4/nucleo/cliente-estudio.mjs"], [D4C, "joana-estudio-d4/adaptador/canal-joana-d4.mjs"]];
test("J-00 os 3 arquivos do D8 e do D4 no ramo são byte a byte os dos donos (nenhuma linha do D7 neles)", () => {
  for (const [c, f] of DOS_DONOS) assert.equal(execFileSync("git", ["hash-object", join(RAIZ, f)]).toString().trim(), git("rev-parse", `${c}:${f}`).toString().trim(), f);
});
const chamadas = { motor: [], joana: 0 };
before(async () => {
  if (pular) return;
  const apoio = await import(join(LAB, "estudio-integrado/canal-d4/teste/apoio.mjs"));
  banco = await apoio.bancoPGlite(); L = apoio.laboratorio(banco); globalThis.__ORIGEM = apoio.ORIGEM;
  srv = createServer((q, r) => {
    const cam = decodeURIComponent(new URL(q.url, "http://x").pathname);
    let corpo = cam in troca ? troca[cam] : null;
    if (corpo === null) { const f = join(RAIZ, cam); if (!f.startsWith(RAIZ) || !existsSync(f)) { r.writeHead(404); return r.end(); } corpo = readFileSync(f); }
    if (cam === "/index.html" && ligado) corpo = corpo.toString().replace('data-rota="estudio-joana"></script>', 'data-rota="estudio-joana" data-ligado="1"></script>');
    r.writeHead(200, { "Content-Type": TIPOS[extname(cam)] || "application/octet-stream", "Cache-Control": "no-store" }); r.end(corpo);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${srv.address().port}`;
  const { chromium } = await import(PW); nav = await chromium.launch({ executablePath: CHROME });
});
after(async () => { await nav?.close(); srv?.close(); await banco?.fechar?.(); });

async function pagina(u = "func01") {
  const ctx = await nav.newContext({ viewport: { width: 1400, height: 860 }, serviceWorkers: "block" });
  const p = await ctx.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await ctx.route((x) => !x.href.startsWith(base), async (rt) => {
    const q = rt.request(), url = new URL(q.url());
    if (!url.hostname.endsWith(".supabase.co")) return rt.abort();
    const m = /^\/functions\/v1\/estudio-joana(\/estudio\/v1\/.*)$/.exec(url.pathname);
    if (m) { chamadas.joana++;
      const x = await L.atender({ metodo: q.method(), url: m[1] + url.search, cabecalhos: { ...q.headers(), origin: globalThis.__ORIGEM }, corpo: q.postData() });
      return rt.fulfill({ status: x.status, headers: { ...x.cabecalhos, "access-control-allow-origin": "*" }, body: JSON.stringify(x.corpo) }); }
    if (url.pathname === "/functions/v1/estudio-motor") {
      const b = (() => { try { return JSON.parse(q.postData() || "{}"); } catch (_) { return {}; } })();
      if (b.acao !== "abrir") chamadas.motor.push(b);
      return rt.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b.acao === "abrir" ? { pedido: null, mensagens: [], versoes: [] } : { pedido: { etapa: 2 } }) });
    }
    if (url.pathname.startsWith("/rest/v1/projetos")) return rt.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([{ id: "teste", nome: "Projeto interno de teste (fictício)", codigo: "TST", sigla: "TS", cor: "#334155", ativo: true, ordem: 1 }]) });
    return rt.fulfill({ status: 200, contentType: "application/json", body: url.pathname.startsWith("/rest/") ? "[]" : "{}" });
  });
  const token = L.sessoes.entrar(u, u + " (fictício)");
  await p.goto(`${base}/index.html?token=${encodeURIComponent(token)}`);
  await p.waitForFunction(() => typeof E !== "undefined" && E.projeto && document.getElementById("txt"), null, { timeout: 20000 });
  if (ligado) await p.waitForFunction(() => window.SolCanalJoana && SolCanalJoana.decidir({ ia: "auto", projeto: "teste", token: "x" }), null, { timeout: 20000 });
  return { p, ctx, erros };
}
const escrever = async (p, t, ia = "joana") => { await p.evaluate((ia) => { E.ia = ia; }, ia); await p.fill("#txt", t); await p.click("#btEnv"); };
const nPedidos = async () => (await banco.sql("select count(*)::int n from estudio_joana.pedidos"))[0].n;

test("J-01 desligado (padrão do ramo): a SOL faz o que a v14 publicada faz; nenhuma bolha da Joana, nenhum DEM", { skip: pular }, async () => {
  ligado = false; chamadas.motor = []; const antes = await nPedidos();
  const { p, ctx, erros } = await pagina();
  assert.equal(await p.evaluate(() => IAS.find((i) => i.id === "joana").ok), false);
  assert.equal(await p.evaluate(async () => (await EstudioJoana.buscar()).length), 0);
  await escrever(p, "Pedido com o canal desligado.", "auto"); await p.waitForTimeout(900);
  assert.equal(chamadas.motor.length, 1, "Automático segue indo ao Motor como na v14");
  assert.equal(await nPedidos(), antes); assert.equal(await p.locator(".m.joana").count(), 0);
  assert.deepEqual(erros, []); await ctx.close();
});

let protocolo = null;
test("J-02 IDA: escolhendo Joana, o pedido vira demanda DEM pela rota do D4; o Motor não é chamado", { skip: pular }, async () => {
  ligado = true; chamadas.motor = []; const antes = await nPedidos();
  const { p, ctx, erros } = await pagina();
  assert.equal(await p.evaluate(() => IAS.find((i) => i.id === "joana").ok), true);
  await escrever(p, "Joana, preciso de um relatório semanal de entregas no projeto de teste.");
  await p.waitForFunction(() => /protocolo DEM-\d{8}-[0-9A-Z]{8}/.test(document.getElementById("fio").textContent), null, { timeout: 15000 });
  protocolo = /DEM-\d{8}-[0-9A-Z]{8}/.exec(await p.textContent("#fio"))[0];
  assert.equal(await nPedidos(), antes + 1); assert.equal(chamadas.motor.length, 0, "nada ao Motor");
  assert.deepEqual(erros, []); await ctx.close();
});

test("J-03 lado da Joana: a caixa do conector (estudio_caixa do D4) mostra o pedido e a resposta entra por estudio_responder", { skip: pular }, async () => {
  const caixa = JSON.stringify(await L.equipe.caixa(0));
  assert.ok(caixa.includes(protocolo), "o pedido não apareceu na caixa da Joana");
  const r = await L.equipe.responder(protocolo, RESPOSTA);
  assert.ok(r && !r.isError, "estudio_responder recusou: " + JSON.stringify(r));
});

test("J-04 VOLTA: a resposta aparece na conversa como bolha JOANA · DEM; não vai ao Motor nem à caixa de texto", { skip: pular }, async () => {
  ligado = true; chamadas.motor = [];
  const { p, ctx, erros } = await pagina();
  await p.evaluate(() => EstudioJoana.buscar());
  await p.waitForSelector(".m.joana", { timeout: 15000 });
  const b = await p.evaluate(() => { const d = document.querySelector(".m.joana"); return { q: d.querySelector(".q").textContent, corpo: d.querySelector(".corpo").textContent, origem: d.dataset.origem }; });
  assert.match(b.q, /JOANA · COORDENAÇÃO · DEM-/); assert.equal(b.corpo, RESPOSTA); assert.equal(b.origem, "joana");
  assert.equal(await p.inputValue("#txt"), "", "a resposta não pode ir para a caixa de texto");
  if (process.env.IMG) await p.screenshot({ path: join(process.env.IMG, "joana-volta-na-conversa.png") });
  await escrever(p, "Pedido ao Motor depois da resposta.", "auto");   // Automático → Joana (D4), mas confere que o texto da Joana não viaja
  await p.waitForTimeout(800);
  assert.ok(chamadas.motor.every((c) => !JSON.stringify(c).includes("PROVA DE CONCEITO")), "texto da Joana chegou ao Motor");
  assert.equal(chamadas.motor.length, 0);
  assert.deepEqual(erros, []); await ctx.close();
});

test("J-05 sem duplicar: reabrir o projeto e buscar de novo mostram a resposta UMA vez", { skip: pular }, async () => {
  ligado = true; const { p, ctx } = await pagina();
  await p.evaluate(() => EstudioJoana.buscar()); await p.waitForSelector(".m.joana");
  await p.evaluate(async () => { await abrirProjeto(); await EstudioJoana.buscar(); await EstudioJoana.buscar(); });
  await p.waitForTimeout(500);
  assert.equal(await p.locator(".m.joana", { hasText: "PROVA DE CONCEITO" }).count(), 1);
  await ctx.close();
});

test("J-06 outra pessoa não vê a conversa de quem pediu (rota do D4: só o solicitante)", { skip: pular }, async () => {
  ligado = true; const { p, ctx } = await pagina("func02");
  await p.evaluate(() => EstudioJoana.buscar()); await p.waitForTimeout(800);
  assert.equal(await p.locator(".m.joana", { hasText: "PROVA DE CONCEITO" }).count(), 0);
  await ctx.close();
});

test("J-07 Motor escolhido sem protocolo autorizado: bloqueado pelo D4, nada sai", { skip: pular }, async () => {
  ligado = true; chamadas.motor = []; const { p, ctx } = await pagina();
  await escrever(p, "Direto ao Motor, sem protocolo.", "motor"); await p.waitForTimeout(700);
  assert.equal(chamadas.motor.length, 0); assert.match(await p.textContent("#aviso"), /protocolo/);
  await ctx.close();
});

test("J-08 Sair apaga o que o canal guardou no aparelho (sol_joana:) e o que a aba viu da Joana", { skip: pular }, async () => {
  ligado = true; const { p, ctx } = await pagina();
  await p.evaluate(() => EstudioJoana.buscar()); await p.waitForSelector(".m.joana");
  assert.ok(await p.evaluate(() => sessionStorage.getItem("sol_joana_vistos_v1") !== null));
  // lido no mesmo instante do Sair (antes da recarga: o ?token= do teste logaria de novo e a conversa voltaria, como deve)
  const r = await p.evaluate(() => { localStorage.setItem("sol_joana:teste", "1"); sair("Sessão encerrada (teste).");
    return { ls: Object.keys(localStorage).filter((k) => k.startsWith("sol_joana:")), ss: sessionStorage.getItem("sol_joana_vistos_v1") }; });
  assert.deepEqual(r, { ls: [], ss: null });
  await ctx.close();
});

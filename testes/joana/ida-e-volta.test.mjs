// Demanda 20 (D7) — PROVA DE IDA E VOLTA da Joana NA CONVERSA DO ESTÚDIO com o canal do D4 **v4** (9835cf8), decisão da coordenação 22:56Z.
// (A prova anterior, 280c991, usou o D4 v3 be0b5be; a saída dela fica em saidas/sol-joana-ida-e-volta-v3.txt.)
//
// Tudo de verdade, nada copiado para o ramo além dos 3 arquivos da página (idênticos aos dos donos, J-00):
//   página = index.html deste ramo + encaixe do D8 (sol-canal-joana.js @3589450, mesmo blob da 1c5d140) + cliente e adaptador do D4 v4 (@9835cf8);
//   rota   = rota HTTP do D4 v4 (rota/estudio-joana.ts) COM a conferência do cadastro assinado (rota/conferir-cadastro.ts, B-1),
//            atrás do anfitrião do D8 (anfitriao-rota.mjs @3589450: Origin, Bearer, 413/415);
//   banco  = o banco estudio_joana/4 do D4 num Postgres 16 DESCARTÁVEL (testes/base.sh do D4: cadastro fictício assinado por passkey de TESTE);
//   Joana  = as FERRAMENTAS MCP do D4 v4 (mcp/joana-estudio.ts: estudio_caixa, estudio_responder), chamadas como funções.
// O texto da resposta é FIXO e diz que foi gravado pelo teste: nada aqui gera ou imita a Joana. Supabase interceptado; Motor só contado.
// Rodar: bash testes/joana/rodar-v4.sh   (monta os worktrees do D4 9835cf8 e do D8 3589450 e o Postgres; nada sai da máquina)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { execFileSync } from "node:child_process";

const RAIZ = new URL("../../", import.meta.url).pathname;
const D8WT = process.env.D8_WT, D4WT = process.env.D4_WT, D8C = "3589450", D4C = "9835cf8", D8ENC = "c4fa4e3";   // D8ENC: encaixe com a C-7 de anexos (PR 19, 21/12 23:08Z); o anfitrião do laboratório segue no worktree 3589450
const pular = !D8WT || !D4WT || !process.env.D4_PSQL ? "rode por testes/joana/rodar-v4.sh (D4_WT, D8_WT e D4_PSQL)" : false;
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

let srv, base, nav, L, troca = {}, ligado = false;
const ORIGEM = "http://estudio.laboratorio.invalid";
export const DOS_DONOS = [[D8ENC, "estudio-integrado/canal-d4/encaixe-sol/sol-canal-joana.js"], [D4C, "joana-estudio-d4/nucleo/cliente-estudio.mjs"], [D4C, "joana-estudio-d4/adaptador/canal-joana-d4.mjs"]];
// J-00 na versão candidata (consolidação D1, 22/12): os 3 arquivos são o blob do dono MAIS exatamente a proposta registrada em
// protocolo/joana-consolidada/origem-dos-arquivos/<arquivo>.patch (C-8/C-10 no D4 v5.5 C-3c 1b25853; C-11 no encaixe c4fa4e3) — nenhuma outra linha.
const ORIGEM_CANDIDATA = [["c4fa4e3", "estudio-integrado/canal-d4/encaixe-sol/sol-canal-joana.js"], ["1b25853", "joana-estudio-d4/nucleo/cliente-estudio.mjs"], ["1b25853", "joana-estudio-d4/adaptador/canal-joana-d4.mjs"]];
test("J-00 os 3 arquivos do D8 e do D4 no ramo são os dos donos + só a proposta registrada (nenhuma linha do D7 neles)", () => {
  const tmp = execFileSync("mktemp", ["-d"]).toString().trim();
  for (const [c, f] of ORIGEM_CANDIDATA) {
    const alvo = join(tmp, f); execFileSync("mkdir", ["-p", join(alvo, "..")]); execFileSync("sh", ["-c", `git -C "${RAIZ}" show ${c}:${f} > "${alvo}"`]);
    const patch = join(RAIZ, "protocolo/joana-consolidada/origem-dos-arquivos", f.split("/").pop() + ".patch");
    if (readFileSync(patch, "utf8").trim()) execFileSync("git", ["-C", tmp, "apply", "--unidiff-zero", patch]);
    assert.equal(execFileSync("git", ["hash-object", join(RAIZ, f)]).toString().trim(), execFileSync("git", ["hash-object", alvo]).toString().trim(), f);
  }
});
const chamadas = { motor: [], joana: 0 };
let ANA, BRUNO, CARLA, b, joana = {};
let comoPublicado = false;
const PESSOAS_TESTE = "ana.ficticia,bruno.ficticio,giane.ficticia";   // no lab, o papel do "renato.couto" do data-pessoas
const sessoesMap = new Map();
before(async () => {
  if (pular) return;
  const apoio = await import(join(D4WT, "joana-estudio-d4/testes/apoio/banco.mjs"));
  ({ ANA, BRUNO, CARLA } = apoio); b = apoio.banco();
  const { rotaEstudioJoana } = await import(join(D4WT, "joana-estudio-d4/rota/estudio-joana.ts"));
  const { criarConferenciaCadastro } = await import(join(D4WT, "joana-estudio-d4/rota/conferir-cadastro.ts"));
  const { ferramentasJoanaEstudio } = await import(join(D4WT, "joana-estudio-d4/mcp/joana-estudio.ts"));
  const { criarAnfitriao, armazemMemoria } = await import(join(D8WT, "estudio-integrado/canal-d4/anfitriao-rota.mjs"));
  const cadastro = criarConferenciaCadastro(b.rpcAsync, apoio.CHAVE_TESTE);   // no lab a "chave fixada" é a passkey FICTÍCIA de teste
  const rota = (m, u, t, usr, rpc, arm) => rotaEstudioJoana(m, u, t, usr, rpc, arm, cadastro);
  const sessoes = { async conferir(t) { return sessoesMap.get(t) || null; } };
  const atender = criarAnfitriao({ rota, sessoes, rpc: b.rpcAsync, armazem: armazemMemoria(), origens: [ORIGEM] });
  const zf = new Proxy(function () {}, { get: () => () => zf, apply: () => zf });
  ferramentasJoanaEstudio((nome, _d, _s, fn) => (joana[nome] = fn), zf, b.rpcAsync, {});
  L = { atender, entrar: (id, nome) => { const t = "lab-" + Math.random().toString(36).slice(2) + Date.now().toString(36) + "xxxxxxxx"; sessoesMap.set(t, { id, nome, ativo: true }); return t; } };
  srv = createServer((q, r) => {
    const cam = decodeURIComponent(new URL(q.url, "http://x").pathname);
    let corpo = cam in troca ? troca[cam] : null;
    if (corpo === null) { const f = join(RAIZ, cam); if (!f.startsWith(RAIZ) || !existsSync(f)) { r.writeHead(404); return r.end(); } corpo = readFileSync(f); }
    // index.html publicado: ligado só para renato.couto. No lab: ligado → pessoas fictícias no lugar do Renato; desligado → sem data-ligado; comoPublicado → sem troca
    const TAG = 'data-pessoas="renato.couto" data-ligado="1"></script>';
    if (cam === "/index.html" && !comoPublicado) corpo = corpo.toString().replace(TAG, ligado ? `data-pessoas="${PESSOAS_TESTE}" data-ligado="1"></script>` : 'data-pessoas="renato.couto"></script>');
    r.writeHead(200, { "Content-Type": TIPOS[extname(cam)] || "application/octet-stream", "Cache-Control": "no-store" }); r.end(corpo);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${srv.address().port}`;
  const { chromium } = await import(PW); nav = await chromium.launch({ executablePath: CHROME });
});
after(async () => { await nav?.close(); srv?.close(); });

async function pagina(u = "ana") {
  const ctx = await nav.newContext({ viewport: { width: 1400, height: 860 }, serviceWorkers: "block" });
  const p = await ctx.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await ctx.route((x) => !x.href.startsWith(base), async (rt) => {
    const q = rt.request(), url = new URL(q.url());
    if (!url.hostname.endsWith(".supabase.co")) return rt.abort();
    const m = /^\/functions\/v1\/estudio-joana(\/estudio\/v1\/.*)$/.exec(url.pathname);
    if (m) { chamadas.joana++;
      const x = await L.atender({ metodo: q.method(), url: m[1] + url.search, cabecalhos: { ...q.headers(), origin: ORIGEM }, corpo: q.postData() });
      return rt.fulfill({ status: x.status, headers: { ...x.cabecalhos, "access-control-allow-origin": "*" }, body: JSON.stringify(x.corpo) }); }
    if (url.pathname === "/functions/v1/estudio-motor") {
      const b = (() => { try { return JSON.parse(q.postData() || "{}"); } catch (_) { return {}; } })();
      if (b.acao !== "abrir") chamadas.motor.push(b);
      return rt.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b.acao === "abrir" ? { pedido: null, mensagens: [], versoes: [] } : { pedido: { etapa: 2 } }) });
    }
    if (url.pathname.startsWith("/rest/v1/projetos")) return rt.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([{ id: "teste", nome: "Projeto interno de teste (fictício)", codigo: "TST", sigla: "TS", cor: "#334155", ativo: true, ordem: 1 }]) });
    return rt.fulfill({ status: 200, contentType: "application/json", body: url.pathname.startsWith("/rest/") ? "[]" : "{}" });
  });
  const id = { ana: ANA, bruno: BRUNO, carla: CARLA, giane: "00000000-0000-4000-a000-0000000099e1" }[u];
  const usuario = { ana: "ana.ficticia", bruno: "bruno.ficticio", carla: "carla.ficticia", giane: "giane.ficticia" }[u];
  const token = L.entrar(id, u + " (fictício)");
  // sessão como a do login real (usuário em user_metadata), só na 1ª carga da aba: o Sair a apaga de verdade
  await ctx.addInitScript((s) => { if (!sessionStorage.getItem("__sessao_teste")) { sessionStorage.setItem("sol_sessao", s); sessionStorage.setItem("__sessao_teste", "1"); } },
    JSON.stringify({ access_token: token, user: { id, email: usuario + "@teste.invalid", user_metadata: { usuario, nome: u } } }));
  await p.goto(`${base}/index.html`);
  await p.waitForFunction(() => typeof E !== "undefined" && E.projeto && document.getElementById("txt"), null, { timeout: 20000 });
  if (ligado) await p.waitForFunction(() => window.SolCanalJoana && SolCanalJoana.decidir({ ia: "auto", projeto: "teste", token: "x" }), null, { timeout: 20000 });
  return { p, ctx, erros };
}
// v17: com a Central Hoje do D5 a Joana é o destino padrão; o Motor só vale por escolha explícita da pessoa (botão "Motor pago")
const escrever = async (p, t, ia = "joana") => {
  const comHoje = await p.evaluate(() => !!window.EstudioDia && EstudioDia.estado().ligado);
  if (ia === "motor" && comHoje) { await p.waitForSelector('#edDestino [data-d="motor"]'); await p.click('#edDestino [data-d="motor"]'); }
  else await p.evaluate((ia) => { E.ia = ia; }, ia);
  await p.fill("#txt", t); await p.click("#btEnv"); };
const nPedidos = async () => Number(b.run("select count(*) from estudio_joana.pedidos", false));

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
  const caixa = JSON.stringify(await joana.estudio_caixa({ desde: 0 }));
  assert.ok(caixa.includes(protocolo), "o pedido não apareceu na caixa da Joana");
  const r = await joana.estudio_responder({ protocolo, texto: RESPOSTA });
  assert.ok(r && !r.isError, "estudio_responder recusou: " + JSON.stringify(r));
});

test("J-04 VOLTA: a resposta aparece na conversa como bolha «Joana · Coordenação» com o símbolo (protocolo guardado na bolha, fora do cabeçalho); não vai ao Motor nem à caixa de texto", { skip: pular }, async () => {
  ligado = true; chamadas.motor = [];
  const { p, ctx, erros } = await pagina();
  await p.evaluate(() => EstudioJoana.buscar());
  await p.waitForSelector(".m.joana", { timeout: 15000 });
  // Joana rápida: com a conversa do D5, a resposta é desenhada de forma progressiva (só o texto que já chegou); espera o texto inteiro
  await p.waitForFunction((t) => (document.querySelector(".m.joana .corpo") || {}).textContent === t, RESPOSTA, { timeout: 5000 });
  const b = await p.evaluate(() => { const d = document.querySelector(".m.joana"); return { q: d.querySelector(".q").innerText.trim(), corpo: d.querySelector(".corpo").textContent, origem: d.dataset.origem, prot: d.dataset.protocolo }; });
  assert.equal(b.q, "Joana · Coordenação"); assert.match(b.prot, /^DEM-\d{8}-[0-9A-Z]{8}$/); assert.equal(b.corpo, RESPOSTA); assert.equal(b.origem, "joana");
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

test("J-06 outra pessoa do projeto (Bruno, cadastrado) não vê a conversa de quem pediu (rota do D4: só o solicitante)", { skip: pular }, async () => {
  ligado = true; const { p, ctx } = await pagina("bruno");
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
  // a conversa do D5 também desenha bolhas da Joana (.m.joana) pela rota: espera a memória da aba, não só a bolha
  await p.evaluate(() => EstudioJoana.buscar()); await p.waitForSelector(".m.joana");
  await p.waitForFunction(() => { EstudioJoana.buscar(); return sessionStorage.getItem("sol_joana_vistos_v1") !== null; }, null, { timeout: 10000, polling: 300 });
  // lido no mesmo instante do Sair (antes da recarga: o ?token= do teste logaria de novo e a conversa voltaria, como deve)
  const r = await p.evaluate(() => { localStorage.setItem("sol_joana:teste", "1"); sair("Sessão encerrada (teste).");
    return { ls: Object.keys(localStorage).filter((k) => k.startsWith("sol_joana:")), ss: sessionStorage.getItem("sol_joana_vistos_v1") }; });
  assert.deepEqual(r, { ls: [], ss: null });
  await ctx.close();
});

test("J-09 v4 (B-1): pessoa SEM cadastro assinado não conversa — nada é gravado e o texto volta para a caixa", { skip: pular }, async () => {
  ligado = true; chamadas.motor = []; const antes = await nPedidos();
  const { p, ctx } = await pagina("giane");
  await escrever(p, "Pedido de quem não está no cadastro."); await p.waitForTimeout(1200);
  assert.equal(await nPedidos(), antes, "gravou sem cadastro"); assert.equal(chamadas.motor.length, 0);
  assert.match(await p.textContent("#aviso"), /Não enviado/); assert.match(await p.inputValue("#txt"), /não está no cadastro/);
  await ctx.close();
});

test("J-10 anexo pela conversa: os bytes chegam com o mesmo SHA-256 e a Joana vê o anexo no pedido (estudio_pedido)", { skip: pular }, async () => {
  ligado = true; const { p, ctx, erros } = await pagina();
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGP8z8Dwn4GBgYGJgYGBAQAh9gIDXb5NAQAAAABJRU5ErkJggg==", "base64");
  const sha = (await import("node:crypto")).createHash("sha256").update(png).digest("hex");
  await p.setInputFiles("#fArquivo", { name: "tela.png", mimeType: "image/png", buffer: png });
  await escrever(p, "Segue a tela com o problema.");
  await p.waitForFunction(() => (document.getElementById("fio").textContent.match(/protocolo DEM-/g) || []).length >= 1, null, { timeout: 15000 });
  const prot = (await p.textContent("#fio")).match(/DEM-\d{8}-[0-9A-Z]{8}/g).pop();
  const conv = JSON.stringify(await joana.estudio_pedido({ protocolo: prot }));
  assert.ok(conv.includes(sha), "o anexo não chegou com o mesmo SHA-256 à conversa que a Joana lê");
  assert.deepEqual(erros, []); await ctx.close();
});

test("J-11 teste só com quem está em data-pessoas: Carla (cadastrada no D4, fora da lista) usa a SOL como na v14 — Automático vai ao Motor, Joana desligada, nada no canal", { skip: pular }, async () => {
  ligado = true; chamadas.motor = []; const antes = await nPedidos(), j0 = chamadas.joana;
  const { p, ctx, erros } = await pagina("carla");
  assert.equal(await p.evaluate(() => IAS.find((i) => i.id === "joana").ok), false);
  await escrever(p, "Pedido normal de quem não está no teste da Joana.", "auto"); await p.waitForTimeout(900);
  assert.equal(chamadas.motor.length, 1, "Automático tem de ir ao Motor como na v14");
  assert.equal(await nPedidos(), antes); assert.equal(chamadas.joana, j0, "chamou o canal da Joana");
  assert.deepEqual(erros, []); await ctx.close();
});

test("J-13 CV-1 (D8 3589450): pedido aceito pela Joana (DEM) confirma o rascunho do D6 como o aceite do Motor; o que não estava na caixa fica guardado", { skip: pular }, async () => {
  ligado = true; chamadas.motor = [];
  const { p, ctx, erros } = await pagina();
  const k = await p.evaluate(() => { const V = window.SOL_VISUAL, k = EstudioRascunho.chave(V.pessoa.id, V.projeto);
    localStorage.setItem(k, JSON.stringify({ itens: [{ id: "a", origem: "d6", texto: "Ajuste vindo do D6.", anexos: [], noCompositor: true }, { id: "b", origem: "d6", texto: "Outro rascunho guardado.", anexos: [], noCompositor: false }] }));
    return k; });
  await escrever(p, "Ajuste vindo do D6.");
  await p.waitForFunction(() => /protocolo DEM-\d{8}-[0-9A-Z]{8}/.test(document.getElementById("fio").textContent), null, { timeout: 15000 });
  await p.waitForTimeout(300);
  const r = await p.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), k);
  assert.ok(r, "o rascunho que não estava na caixa sumiu");
  assert.deepEqual(r.itens.map((i) => i.id), ["b"], "o rascunho enviado à Joana continuou pendente (voltaria à caixa e seria enviado de novo)");
  assert.equal(chamadas.motor.length, 0, "nada ao Motor");
  assert.deepEqual(erros, []); await ctx.close();
});

test("J-15 v17 (Central Hoje do D5) lê a rota real do D4 v4: o pedido aparece com o protocolo DEM e o estado nunca é 'automático' sem evidência", { skip: pular }, async () => {
  ligado = true; chamadas.motor = [];
  const { p, ctx, erros } = await pagina();
  assert.equal(await p.evaluate(() => EstudioDia.estado().destino), "joana", "Joana não é o destino padrão para quem está no teste");
  await escrever(p, "Pedido para conferir a Central Hoje.");
  await p.waitForFunction(() => /protocolo DEM-\d{8}-[0-9A-Z]{8}/.test(document.getElementById("fio").textContent), null, { timeout: 15000 });
  const prot = (await p.textContent("#fio")).match(/DEM-\d{8}-[0-9A-Z]{8}/g).pop();
  const r = await p.evaluate(async () => { await new Promise((ok) => setTimeout(ok, 26000)); const d = await EstudioDia.atualizar(); return d && d.canal; });
  assert.ok(r, "a Central não leu o canal");
  assert.notEqual(r.estado, "indisponivel", "rota do D4 v4 não respondeu: " + r.motivo);
  assert.notEqual(r.estado, "automatico", "marcou automático sem assinatura, agenda e funcionamento");
  assert.ok(r.pedidos.some((x) => x.protocolo === prot), "o pedido " + prot + " não apareceu na Central");
  assert.equal(chamadas.motor.length, 0, "nada ao Motor");
  assert.deepEqual(erros, []); await ctx.close();
});

test("J-12 como vai ao ar: encaixe LIGADO (data-ligado=\"1\") e só para renato.couto", () => {
  const html = readFileSync(join(RAIZ, "index.html"), "utf8");
  const tags = html.split("\n").filter((l) => l.includes("sol-canal-joana.js"));
  assert.equal(tags.length, 1); const tag = tags[0].split("</script>")[0];
  assert.match(tag, /data-pessoas="renato\.couto"/); assert.match(tag, /data-ligado="1"/);
});

test("J-14 index.html como publicado: quem não é renato.couto (Ana, cadastrada no D4) usa a SOL como na v15 — Joana desligada, Automático vai ao Motor, nada no canal", { skip: pular }, async () => {
  comoPublicado = true; ligado = true; chamadas.motor = []; const antes = await nPedidos();
  try {
    const { p, ctx, erros } = await pagina("ana");
    assert.equal(await p.evaluate(() => IAS.find((i) => i.id === "joana").ok), false, "Joana apareceu para quem não é o Renato");
    assert.equal(await p.evaluate(() => window.solJoanaAqui ? window.solJoanaAqui() : false), false);
    await escrever(p, "Pedido de quem não participa do 1º teste.", "auto"); await p.waitForTimeout(900);
    assert.equal(chamadas.motor.length, 1); assert.equal(await nPedidos(), antes);
    assert.deepEqual(erros, []); await ctx.close();
  } finally { comoPublicado = false; }
});

/* ---------- Joana rápida (D7, 21/12 19:16Z): Realtime do D1 (joana_memoria.rascunhos) + conversa do D5 + medição na tela ----------
   O Realtime é trocado por um canal de teste com a MESMA forma do supabase-js (channel().on("postgres_changes", …).subscribe()):
   o teste entrega as linhas que a função do D1 gravaria. A resposta definitiva é a do D4 (estudio_responder), como em produção. */
const RT_FALSO = () => {
  window.__rt = { canais: [] };
  window.supabase = { createClient: () => ({ realtime: { setAuth: async () => {} }, removeChannel: () => {},
    channel: (nome) => { const c = { nome, on(t, cfg, cb) { c.cfg = cfg; c.cb = cb; return c; }, subscribe(cb) { window.__rt.canais.push(c); setTimeout(() => cb && cb("SUBSCRIBED"), 0); return c; } }; return c; } }) };
};
async function enviarEAcompanhar(p, texto) {
  await p.evaluate(RT_FALSO);
  // os cartões de pedidos anteriores do projeto também mostram protocolos: o deste envio é o do NOVO "Registrado …" (pode ser o mesmo protocolo)
  const regs = () => p.evaluate(() => [...document.querySelectorAll("#fio .m")].map((m) => (m.textContent.match(/Registrado para a Joana com o protocolo (DEM-\d{8}-[0-9A-Z]{8})/) || [])[1]).filter(Boolean));
  const antes = (await regs()).length;
  await p.evaluate(() => { E.ia = "joana"; }); await p.fill("#txt", texto); await p.click("#btEnv");
  await p.waitForFunction((n) => [...document.querySelectorAll("#fio .m")].filter((m) => /Registrado para a Joana com o protocolo DEM-/.test(m.textContent)).length > n, antes, { timeout: 15000 });
  const prot = (await regs()).pop();
  await p.waitForFunction((pr) => window.__rt.canais.some((c) => c.cfg && c.cfg.filter === "protocolo=eq." + pr), prot, { timeout: 10000 });
  const seq = await p.evaluate(async (pr) => { const x = await fetch(FUNC.replace(/\/$/, "") + "/estudio-joana/estudio/v1/pedidos/" + pr + "?desde=0", { headers: { apikey: CONFIG.anon, Authorization: "Bearer " + sessao.access_token } });
    const ev = (await x.json()).eventos || []; return ev.filter((e) => e.tipo === "pedido" || e.tipo === "mensagem_solicitante").pop().seq; }, prot);
  const linha = (r) => p.evaluate(([pr, r]) => { const c = window.__rt.canais.find((x) => x.cfg.filter === "protocolo=eq." + pr); c.cb({ new: { protocolo: pr, atualizado_em: new Date().toISOString(), ...r } }); }, [prot, r]);
  const estado = () => p.evaluate((pr) => (document.querySelector(`.ec-cartao[data-protocolo="${pr}"] .ec-rot`) || {}).dataset?.estado || null, prot);
  return { prot, seq, linha, estado };
}

test("JR-01 o SDK do Realtime é o mesmo do conta.js (versão travada e integridade) e a tabela é a do contrato do D1", () => {
  const conta = readFileSync(join(RAIZ, "conta.js"), "utf8"), jr = readFileSync(join(RAIZ, "paineis/estudio-joana-rapida.js"), "utf8");
  for (const k of ["https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js", "sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV"]) { assert.ok(conta.includes(k)); assert.ok(jr.includes(k)); }
  assert.match(jr, /schema: "joana_memoria", table: "rascunhos"/);
  const d1 = execFileSync("git", ["-C", RAIZ, "show", "5b5eea1:protocolo/joana-integral/tela/rascunho-ao-vivo.js"]).toString();
  assert.match(d1, /schema: "joana_memoria", table: "rascunhos", filter: "protocolo=eq\." \+ protocolo/, "o contrato do D1 mudou");
});

test("JR-02 trechos pelo Realtime aparecem progressivamente; a linha FINAL não é resposta; a resposta definitiva (D4) fecha e a medição fica na tela", { skip: pular }, async () => {
  ligado = true; chamadas.motor = [];
  const { p, ctx, erros } = await pagina();
  const { prot, seq, linha, estado } = await enviarEAcompanhar(p, "Pergunta simples para a Joana rápida.");
  await p.waitForFunction((pr) => document.querySelector(`.ec-cartao[data-protocolo="${pr}"]`), prot);
  assert.equal(await estado(), "enviada", "sem linha do D1, só o envio");
  await linha({ seq_origem: seq, texto: "", final: false });
  await p.waitForFunction(() => document.querySelector('.ec-rot[data-estado="analisando"]'));
  await linha({ seq_origem: seq, texto: "Olá", final: false });
  await p.waitForFunction(() => { const b = document.querySelector(".ec-bolha.ec-escrevendo .corpo"); return b && b.textContent === "Olá"; });
  assert.equal(await estado(), "escrevendo");
  await linha({ seq_origem: seq, texto: "Olá, Renato. Estou montando a resposta", final: false });
  await p.waitForFunction(() => /montando a resposta$/.test(document.querySelector(".ec-bolha .corpo").textContent));
  // a linha final do rascunho NÃO é a resposta: sem resposta_joana na cadeia do D4, nada fica "concluída"
  await linha({ seq_origem: seq, texto: "Olá, Renato. Estou montando a resposta completa.", final: true });
  await p.waitForTimeout(1200);
  assert.notEqual(await estado(), "concluida", "rascunho final tratado como resposta");
  assert.equal(await p.evaluate(() => EstudioJoanaRapida.medidas().length), 0, "medição antes da resposta definitiva");
  const r = await joana.estudio_responder({ protocolo: prot, texto: RESPOSTA }); assert.ok(r && !r.erro, JSON.stringify(r));
  await p.waitForFunction(() => document.querySelector('.ec-rot[data-estado="concluida"]'), null, { timeout: 15000 });
  await p.waitForFunction(() => document.querySelector(".ejr-medida"), null, { timeout: 5000 });
  const m = await p.evaluate(() => EstudioJoanaRapida.medidas()[0]);
  assert.equal(m.protocolo, prot); assert.ok(m.registro_ms > 0 && m.primeiro_trecho_ms > m.registro_ms && m.resposta_visivel_ms > m.primeiro_trecho_ms, JSON.stringify(m));
  assert.equal(m.via, "realtime");
  assert.equal(await p.textContent(".ec-bolha .corpo"), RESPOSTA, "o texto final é o da cadeia do D4, inteiro");
  assert.match(await p.textContent(".ejr-medida"), /^Neste aparelho: toque em Enviar → resposta completa na tela em \d+,\d s \(1º trecho em \d+,\d s\)\.$/);
  // a resposta aparece uma vez só (o módulo do D7 não desenha outra bolha)
  await p.evaluate(() => EstudioJoana.buscar()); await p.waitForTimeout(400);
  assert.equal(await p.evaluate((pr) => [...document.querySelectorAll("#fio .m")].filter((x) => x.textContent.includes("Texto fixo gravado pelo teste") && String(x.dataset.joanaId || "").startsWith(pr)).length, prot), 1);
  assert.equal(chamadas.motor.length, 0, "nada ao Motor");
  assert.deepEqual(erros, []); await ctx.close();
});

test("JR-03 sem linha do D1 (Joana integral desligada) nada é inventado; linha com erro vira falha; Sair apaga as medições", { skip: pular }, async () => {
  ligado = true;
  const { p, ctx, erros } = await pagina();
  const { prot, seq, linha, estado } = await enviarEAcompanhar(p, "Pergunta sem resposta automática.");
  await p.waitForTimeout(1500);
  const bolhas = () => p.locator(`.ec-bolha[data-joana-id^="${prot}#"]`).count();   // respostas de pedidos anteriores do projeto podem estar na tela
  assert.equal(await estado(), "enviada"); assert.equal(await bolhas(), 0); assert.equal(await p.locator(".ejr-medida").count(), 0);
  await linha({ seq_origem: seq, texto: "", final: false, erro: "limite diário atingido" });
  await p.waitForFunction(() => document.querySelector('.ec-rot[data-estado="falha"]'));
  assert.match(await p.textContent(".ec-cartao .ec-falha"), /não conseguiu responder agora: limite diário atingido/);
  // linha de outra mensagem (seq anterior) não mexe no estado desta
  await linha({ seq_origem: seq - 1, texto: "texto de outro pedido", final: false });
  await p.waitForTimeout(300); assert.equal(await bolhas(), 0); assert.equal(await estado(), "falha");
  await p.evaluate(() => sessionStorage.setItem("sol_medicao_joana_v1", "[{\"protocolo\":\"x\"}]"));
  await p.evaluate(() => { EstudioJoanaRapida.limpar(); });
  assert.equal(await p.evaluate(() => sessionStorage.getItem("sol_medicao_joana_v1")), null);
  assert.match(readFileSync(join(RAIZ, "index.html"), "utf8"), /EstudioJoanaRapida\.limpar\(\)/, "o Sair chama a limpeza");
  assert.deepEqual(erros, []); await ctx.close();
});

// 21/12 20:21Z, teste real DEM-20261221-FPQS6ZSW: nova mensagem num protocolo JÁ aberto, Realtime sem linha (canal frio).
// Antes: o cartão do D5 ficava na mensagem anterior e a resposta só aparecia na leitura de 20 s. Agora: leitura de 1 s por envio.
test("JR-04 nova mensagem no MESMO protocolo, sem linha do Realtime: resposta completa na tela em poucos segundos; cartão, bolha e medição ligados ao protocolo E à sequência", { skip: pular }, async () => {
  ligado = true; chamadas.motor = [];
  const { p, ctx, erros } = await pagina();
  const seqs = async (pr) => p.evaluate(async (pr) => { const x = await fetch(FUNC.replace(/\/$/, "") + "/estudio-joana/estudio/v1/pedidos/" + pr + "?desde=0", { headers: { apikey: CONFIG.anon, Authorization: "Bearer " + sessao.access_token } }); return ((await x.json()).eventos || []).map((e) => ({ seq: e.seq, tipo: e.tipo, texto: e.texto })); }, pr);
  const medidas = [];
  for (const [i, pergunta] of ["Joana, quanto é 17 + 26? Primeira desta página.", "Joana, e 30 + 12? Segunda, mesmo protocolo."].entries()) {
    const { prot, seq } = await enviarEAcompanhar(p, pergunta);
    const ev = await seqs(prot); assert.equal(ev.filter((e) => e.seq === seq)[0].texto, pergunta, "seq da mensagem deste envio");
    await p.waitForTimeout(500);
    const texto = `Renato, resposta ${i + 1} (teste JR-04, gravada pelo estudio_responder do D4).`;
    const t0 = Date.now(); const r = await joana.estudio_responder({ protocolo: prot, texto }); assert.ok(r && !r.erro, JSON.stringify(r));
    await p.waitForFunction(([pr, txt]) => [...document.querySelectorAll(".ec-bolha .corpo")].some((c) => c.textContent === txt), [prot, texto], { timeout: 8000 });
    const ms = Date.now() - t0;
    assert.ok(ms < 5000, `resposta levou ${ms} ms para aparecer inteira (antes: até 20 s)`);
    assert.equal(await p.evaluate((pr) => (document.querySelector(`.ec-cartao[data-protocolo="${pr}"] .ec-rot`) || {}).dataset?.estado, prot), "concluida");
    // o cartão fica DEPOIS do registro deste envio (não preso à mensagem anterior)
    assert.ok(await p.evaluate((pr) => { const regs = [...document.querySelectorAll("#fio .m")].filter((m) => m.textContent.includes("Registrado para a Joana com o protocolo " + pr)); const c = document.querySelector(`.ec-cartao[data-protocolo="${pr}"]`); return !!(regs.length && c && (regs.pop().compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING)); }, prot));
    await p.waitForFunction((n) => EstudioJoanaRapida.medidas().length >= n, i + 1, { timeout: 5000 });
    const m = (await p.evaluate(() => EstudioJoanaRapida.medidas())).pop();
    const ev2 = await seqs(prot), resp = ev2.filter((e) => e.tipo === "resposta_joana" && e.texto === texto)[0];
    assert.equal(m.protocolo, prot); assert.equal(m.seq_mensagem, seq); assert.equal(m.seq_resposta, resp.seq, JSON.stringify(m));
    assert.ok(m.resposta_visivel_ms < 15000 && m.dentro_da_meta === true, JSON.stringify(m));
    medidas.push(m);
  }
  // cada envio tem a sua medição; a primeira resposta continua na tela, intacta
  assert.notEqual(medidas[0].id, medidas[1].id); assert.ok(medidas[1].seq_mensagem > medidas[0].seq_resposta);
  assert.equal(await p.evaluate(() => [...document.querySelectorAll(".ec-bolha .corpo")].filter((c) => /resposta 1 \(teste JR-04/.test(c.textContent)).length), 1);
  assert.equal(await p.evaluate(() => document.querySelectorAll(".ejr-medida").length), 2);
  assert.equal(chamadas.motor.length, 0, "nada ao Motor");
  assert.deepEqual(erros, []); await ctx.close();
});

// 21/12 20:51Z (Joana: "corrigir a comunicação com anexos", parte do D7 = continuidade no mesmo protocolo)
test("JR-05 continuidade COM anexo no mesmo protocolo: a imagem chega com o mesmo SHA-256 na MESMA DEM, o cartão acompanha a nova mensagem e a resposta aparece dentro da meta", { skip: pular }, async () => {
  ligado = true; chamadas.motor = [];
  const { p, ctx, erros } = await pagina();
  const primeiro = await enviarEAcompanhar(p, "Joana, primeira mensagem antes do anexo.");
  await joana.estudio_responder({ protocolo: primeiro.prot, texto: "Renato, recebi a primeira (JR-05)." });
  await p.waitForFunction(() => [...document.querySelectorAll(".ec-bolha .corpo")].some((c) => c.textContent === "Renato, recebi a primeira (JR-05)."), null, { timeout: 8000 });
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGP8z8Dwn4GBgYGJgYGBAQAh9gIDXb5NAQAAAABJRU5ErkJggg==", "base64");
  const sha = (await import("node:crypto")).createHash("sha256").update(png).digest("hex");
  await p.setInputFiles("#fArquivo", { name: "tela-jr05.png", mimeType: "image/png", buffer: png });
  const segundo = await enviarEAcompanhar(p, "Joana, segue a tela com o problema (JR-05).");
  assert.equal(segundo.prot, primeiro.prot, "a continuidade fica na MESMA DEM");
  assert.ok(segundo.seq > primeiro.seq);
  const conv = JSON.stringify(await joana.estudio_pedido({ protocolo: segundo.prot }));
  assert.ok(conv.includes(sha), "o anexo não chegou com o mesmo SHA-256 à conversa que a Joana lê");
  const texto = "Renato, vi a tela anexada (JR-05).";
  const t0 = Date.now(); await joana.estudio_responder({ protocolo: segundo.prot, texto });
  await p.waitForFunction((txt) => [...document.querySelectorAll(".ec-bolha .corpo")].some((c) => c.textContent === txt), texto, { timeout: 8000 });
  assert.ok(Date.now() - t0 < 5000, "resposta da continuidade demorou " + (Date.now() - t0) + " ms");
  assert.equal(await p.evaluate(() => [...document.querySelectorAll(".ec-bolha .corpo")].filter((c) => c.textContent === "Renato, recebi a primeira (JR-05).").length), 1, "a resposta anterior ficou intacta");
  await p.waitForFunction(() => EstudioJoanaRapida.medidas().length >= 2, null, { timeout: 5000 });
  const m = (await p.evaluate(() => EstudioJoanaRapida.medidas())).pop();
  assert.equal(m.protocolo, segundo.prot); assert.equal(m.seq_mensagem, segundo.seq); assert.ok(m.seq_resposta > segundo.seq && m.dentro_da_meta, JSON.stringify(m));
  assert.equal(chamadas.motor.length, 0); assert.deepEqual(erros, []); await ctx.close();
});

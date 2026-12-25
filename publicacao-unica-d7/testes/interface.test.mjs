// D7 · publicação única: o Estúdio deste ramo comparado com o do main, no Chromium, com login e servidor simulados. Nada sai da máquina.
import { test, before, after } from "node:test"; import assert from "node:assert/strict"; import http from "node:http"; import { execFileSync } from "node:child_process"; import { mkdtempSync, readFileSync, existsSync, statSync, mkdirSync } from "node:fs"; import { join, extname } from "node:path"; import { tmpdir } from "node:os"; import { createRequire } from "node:module";
const require = createRequire(import.meta.url), AQUI = new URL("../..", import.meta.url).pathname, { chromium } = require(process.env.PLAYWRIGHT || "/opt/node-tools/node_modules/playwright");
const MAIN = "88d94fd80e6bc3f77476f22abab99ce20c9978b2", ORIGEM = { painel: "0002299", alertas: "33580e0", coordenacao: "668f42d", maestro: "f26620b" }, git = (...a) => execFileSync("git", ["-C", AQUI, ...a], { encoding: "utf8", maxBuffer: 1e9 });
const ANTES = mkdtempSync(join(tmpdir(), "main-")); execFileSync("bash", ["-c", 'git -C "$0" archive "$1" | tar -x -C "$2"', AQUI, MAIN, ANTES]);
const FIC = require(join(AQUI, "aprovacao-visual/acompanhamento/teste/exemplo-ficticio.js")), FOTOS = process.env.FOTOS; if (FOTOS) mkdirSync(FOTOS, { recursive: true });
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".json": "application/json", ".webmanifest": "application/manifest+json" };
const SESSAO = { access_token: "h." + Buffer.from('{"sub":"u-1"}').toString("base64") + ".x", user: { id: "u-1", email: "renato.couto@teste.invalid", user_metadata: { usuario: "renato.couto", nome: "Renato Couto" } } };
let nav; const servidores = []; before(async () => { nav = await chromium.launch(); }); after(async () => { await nav.close(); servidores.forEach((s) => { s.closeAllConnections(); s.close(); }); });
async function servir(raiz, mudar) { const s = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]), f = join(raiz, u); if (u.includes("..") || !existsSync(f) || !statSync(f).isFile()) return r.writeHead(404).end();
    let b = readFileSync(f); if (u === "/index.html" && mudar) { const t = b.toString(), n = mudar(t); assert.notEqual(n, t, "a troca do teste não pegou"); b = n; } r.writeHead(200, { "Content-Type": MIME[extname(f)] ?? "application/octet-stream" }).end(b); });
  await new Promise((ok) => s.listen(0, "127.0.0.1", ok)); servidores.push(s); return "http://127.0.0.1:" + s.address().port; }
/** abre o Estúdio, a Central "Hoje" e o Acompanhamento, e devolve tudo o que foi pedido e mostrado */
async function abrir(raiz, { mudar, nome } = {}) {
  const base = await servir(raiz, mudar), c = await nav.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, deviceScaleFactor: 1, reducedMotion: "reduce" }), locais = new Set(), rede = new Set(), porEtapa = {}, falhas = []; let etapa = "abertura";
  c.on("request", (q) => { const u = new URL(q.url()); if (u.origin === base) locais.add(u.pathname); else if (/^https?:$/.test(u.protocol)) { const x = q.method() + " " + u.host + u.pathname; rede.add(x); (porEtapa[etapa] ??= []).push(x); } });
  await c.route((u) => !u.href.startsWith(base), (r) => { const u = r.request().url();
    if (u.startsWith("https://api.github.com/")) { const R = FIC.repositorio; if (u.includes("/git/matching-refs/")) return r.fulfill({ json: R.filter((x) => x.ramo.startsWith("claude/d")).map((x) => ({ ref: "refs/heads/" + x.ramo, object: { sha: x.sha } })) });
      if (u.includes("branch_creation")) return r.fulfill({ json: R.map((x) => ({ ref: "refs/heads/" + x.ramo, after: x.sha, timestamp: x.em })) }); if (u.includes("activity_type=push")) return r.fulfill({ json: R.map((x) => ({ ref: "refs/heads/" + x.ramo, after: x.sha, timestamp: x.em })) }); return r.fulfill({ status: 404, json: {} }); }
    if (!u.includes("supabase.co")) return r.abort();
    if (u.includes("/painel/central?")) return r.fulfill({ json: FIC.central }); if (u.includes("/painel/resumo")) return r.fulfill({ json: FIC.resumo }); if (u.includes("/painel/operacional")) return r.fulfill({ status: 404, json: { erro: "rota desconhecida" } });
    if (u.includes("/rest/v1/projetos")) return r.fulfill({ json: [{ id: "teste", nome: "Projeto de teste", codigo: "TST", sigla: "TS", cor: "#334155", ativo: true, ordem: 1 }] });
    if (u.includes("/rpc/avisos_imediatos")) return r.fulfill({ json: { formato: "AVISO-IMEDIATO/1", lido_em: "2027-01-10T15:00:00Z", mais: false, avisos: [] } });
    if (u.includes("aprovacoes_classe")) return r.fulfill({ json: FIC.classes }); if (u.includes("/rest/v1/demandas")) return r.fulfill({ json: FIC.demandas });
    return r.fulfill({ json: u.includes("/rest/") ? [] : u.includes("estudio-motor") ? { pedido: null, mensagens: [], versoes: [] } : {} }); });
  await c.addInitScript((s) => { if (window.top === window && !sessionStorage.getItem("__t")) { sessionStorage.setItem("__t", "1"); sessionStorage.setItem("sol_sessao", s); localStorage.setItem("sol_projeto", '"teste"'); } }, JSON.stringify(SESSAO));
  const p = await c.newPage(); p.on("pageerror", (e) => falhas.push(e.message)); await p.clock.setFixedTime(new Date("2027-01-10T15:00:00Z"));
  await p.goto(base + "/index.html"); await p.waitForFunction(() => window.EstudioDia?.estado().ultimo && document.querySelector('#menuGestao [data-v="acompanhamento"]'), null, { timeout: 20000 }); await p.waitForTimeout(1500);
  const vista = async (n) => { const o = { texto: await p.evaluate(() => document.body.innerText), foto: await p.screenshot() }; if (FOTOS && nome) await p.screenshot({ path: join(FOTOS, nome + "-" + n + ".png") }); return o; };
  const conversa = await vista("conversa"); etapa = "hoje"; await p.evaluate(() => EstudioDia.abrir()); await p.waitForTimeout(700); const hoje = await vista("hoje"); await p.keyboard.press("Escape");
  etapa = "acompanhamento"; await p.evaluate(() => ir("acompanhamento")); await p.waitForTimeout(2500); const quadro = p.frames().find((f) => f.url().includes("/acompanhamento/index.html")), acomp = { texto: await quadro.evaluate(() => document.body.innerText), foto: (await vista("acompanhamento")).foto };
  const estado = await p.evaluate(async () => ({ porta: !!window.COORDENACAO_PORTA, operacional: AcompanhamentoNoEstudio.operacional?.leitura ?? null, vigia: window.EstudioAvisosVigia ? !!EstudioAvisosVigia.estado()?.visivel : null, bloco: document.querySelectorAll('[data-secao="vigia"], .avv-faixa, .co-cartao, #coFolha[open]').length, sw: (await navigator.serviceWorker.getRegistrations()).map((r) => new URL(r.scope).pathname).sort() }));
  await c.close(); return { locais, rede, porEtapa, falhas, conversa, hoje, acomp, estado };
}
const mais = (a, b) => [...b].filter((x) => !a.has(x)).sort();
let A, B;

test("PU-01 origem: cada arquivo novo é idêntico ao commit de quem o fez; do index.html só entram 7 linhas, com as portas em 0; a homologacao.html ganha a entrada do Maestro e o retorno do login", () => {
  const linhas = git("diff", "--no-renames", "--name-status", MAIN, "HEAD", "--", ".", ":!publicacao-unica-d7").trim().split("\n").map((l) => l.split("\t")); let n = 0;
  for (const [, f] of linhas) { if (["index.html", "homologacao.html"].includes(f)) continue; const de = f.startsWith("aprovacao-visual/acompanhamento/") ? "painel" : f.startsWith("alertas-vigia-d8/tela/") ? "alertas" : /^(coordenacao-estudio\/|estudio-integrado\/coordenacao\/porta-coordenacao\.js$)/.test(f) ? "coordenacao" : /^(assinatura-maestro|alteracoes-maestro|decisao-segura-d4\/cliente|rota-aprovacao-d4\/cliente)\//.test(f) ? "maestro" : assert.fail("arquivo fora da publicação: " + f);
    assert.equal(git("rev-parse", "HEAD:" + f), git("rev-parse", ORIGEM[de] + ":" + f), f); n++; }
  for (const f of git("ls-tree", "-r", "--name-only", "HEAD", "decisao-segura-d4", "rota-aprovacao-d4").trim().split("\n")) assert.equal(git("rev-parse", "HEAD:" + f), git("rev-parse", "8c5430d:" + f), f + ": cópia exata do D4");
  const d = git("diff", MAIN, "HEAD", "--", "index.html").split("\n"), novas = d.filter((l) => /^\+[^+]/.test(l)); assert.equal(novas.length, 7); assert.equal(d.filter((l) => /^-[^-]/.test(l)).length, 0);
  const idx = git("show", "HEAD:index.html"); assert.match(idx, /avisos-vigia\.js" data-ligado="0"/); assert.match(idx, /porta-coordenacao\.js" data-ligado="0"/); assert.doesNotMatch(idx, /data-operacional/); assert.match(idx, /estudio-aviso\.js" data-ligado="1"/, "o aviso PIL-03 continua ligado");
  const hom = git("diff", MAIN, "HEAD", "--", "homologacao.html").split("\n").filter((l) => /^[+-][^+-]/.test(l)); assert.deepEqual(hom.map((l) => /entrada\.js" data-ligado="1"/.test(l) ? "entrada" : l.replace(', "assinatura-maestro/central.html"', "").replace("-", "+")), ["entrada", '+const VOLTAR_OK = ["atividade.html", "credencial.html"];', '+const VOLTAR_OK = ["atividade.html", "credencial.html"];']);
  console.log("# PU-01 arquivos conferidos: " + n);
});
test("PU-02 tudo desligado: sem erro, sem chamada nova ao servidor e com a mesma tela na conversa e na Central Hoje", async () => {
  A = await abrir(ANTES, { nome: "main" }); B = await abrir(AQUI, { nome: "publicacao" }); assert.deepEqual(B.falhas, A.falhas); assert.deepEqual(B.falhas, []);
  assert.deepEqual(B.estado, { porta: false, operacional: null, vigia: false, bloco: 0, sw: A.estado.sw });
  const semGit = (r) => new Set([...r].filter((x) => !x.includes("api.github.com"))); assert.deepEqual(mais(semGit(A.rede), semGit(B.rede)), []); assert.deepEqual(mais(semGit(B.rede), semGit(A.rede)), []);
  // o próprio main varia de uma abertura para outra (a ordem de carga da letra muda 1 px na barra, e o painel "Hoje" é medido por ela): compara com até 4 aberturas do main
  const igual = (a, b, t) => b[t].texto === a[t].texto && b[t].foto.equals(a[t].foto), mains = [A], falta = new Set(["conversa", "hoje"]); let voltas = 0;
  for (let b = B; ; b = await abrir(AQUI)) { for (const t of [...falta]) if (mains.some((a) => igual(a, b, t))) falta.delete(t); if (!falta.size || ++voltas === 4) break; mains.push(await abrir(ANTES)); }
  assert.deepEqual([...falta], [], "tela sem par no main"); console.log("# PU-02 imagens idênticas às do main; aberturas do main usadas: " + mains.length);
  console.log("# PU-02 arquivos a mais na abertura: " + JSON.stringify(mais(A.locais, B.locais))); assert.deepEqual(mais(B.locais, A.locais), []);
});
test("PU-03 painel desligado: a rota operacional não é chamada; o que muda no Acompanhamento que já está no ar fica registrado", () => {
  assert.ok(![...B.rede].some((x) => x.includes("/painel/operacional"))); const gh = (o) => o.porEtapa.acompanhamento.filter((x) => x.includes("api.github.com")), ta = A.acomp.texto.split("\n"), tb = B.acomp.texto.split("\n");
  console.log("# PU-03 " + JSON.stringify({ github_main: gh(A), github_publicacao: gh(B), linhas_que_saem: ta.filter((l) => !tb.includes(l)), linhas_que_entram: tb.filter((l) => !ta.includes(l)), imagem_igual: B.acomp.foto.equals(A.acomp.foto) }));
});
test("PU-04 contraprova: com cada peça ligada só no teste, a chamada que PU-02 e PU-03 procuram aparece", async () => {
  const liga = (de, para) => ({ mudar: (t) => t.replace(de, para) });
  const v = await abrir(AQUI, liga('avisos-vigia.js" data-ligado="0"', 'avisos-vigia.js" data-ligado="1"')); assert.ok([...v.rede].some((x) => x.includes("/rpc/avisos_vigia")));
  const o = await abrir(AQUI, liga('data-intervalo="300"', 'data-intervalo="300" data-operacional="/pts/v1/painel/operacional"')); assert.ok([...o.rede].some((x) => x.includes("/painel/operacional"))); assert.deepEqual(o.falhas, [], "sem a rota no servidor, o painel cai nas leituras de hoje sem erro");
  const c = await abrir(AQUI, liga('porta-coordenacao.js" data-ligado="0"', 'porta-coordenacao.js" data-ligado="1"')); assert.equal(c.estado.porta, true);
});
test("PU-05 volta: desfazer o conjunto, ou qualquer uma das quatro peças sozinha, deixa o site como deveria", () => {
  const w = mkdtempSync(join(tmpdir(), "volta-")), g = (...a) => execFileSync("git", ["-C", w, "-c", "user.name=lab", "-c", "user.email=lab@teste.invalid", ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  git("worktree", "add", "-q", "--detach", w, "HEAD");
  try { const achar = (n) => git("log", "--format=%H", "--first-parent", "--fixed-strings", "--grep=publicação única " + n, MAIN + "..HEAD").trim(), [p0, p1, p2, p3, p4] = ["1/3", "1/4 (troca)", "2/3", "3/3", "4/4"].map(achar), site = [".", ":!publicacao-unica-d7"], cabeca = git("rev-parse", "HEAD").trim();
    const desfaz = (x) => { g("revert", "--no-edit", ...(x === p1 ? ["-m", "1"] : []), x); if (x === p1) g("revert", "--no-edit", "-m", "1", p0); }, dif = () => g("diff", "--name-only", MAIN, "HEAD", "--", ...site).trim().split("\n").filter(Boolean);
    for (const [x, re, linhas] of [[p1, /^aprovacao-visual\/acompanhamento\//, 7], [p2, /^alertas-vigia-d8\//, 4], [p3, /^(coordenacao-estudio|estudio-integrado)\//, 4], [p4, /^(assinatura-maestro|alteracoes-maestro|decisao-segura-d4|rota-aprovacao-d4|homologacao)/, 6]]) { g("reset", "-q", "--hard", cabeca); desfaz(x); assert.ok(!dif().some((f) => re.test(f))); assert.equal(g("diff", MAIN, "HEAD", "--", "index.html").split("\n").filter((l) => /^\+[^+]/.test(l)).length, linhas); }
    g("reset", "-q", "--hard", cabeca); for (const x of [p4, p3, p2, p1]) desfaz(x); assert.deepEqual(dif(), []);
  } finally { git("worktree", "remove", "--force", w); }
});

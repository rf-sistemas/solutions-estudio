// D7 · entrega.ts: repositório, ramo e commit certos, e segregação dos projetos. node --test testes/entregas/servidor.test.mjs
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path"; import { createHash } from "node:crypto"; import { execFileSync } from "node:child_process";
import { abrir, arquivo, lerEntrega, listar, previasDe, REPOS_DO_PROJETO } from "../../supabase/functions/estudio-painel/entrega.ts";
import { cenario, dep, linha, ordem, BASE, COMMIT, EST, MR, ORDEM, RAIZ, RAMO, REAIS, TST } from "./laboratorio.mjs";
const git = (...a) => execFileSync("git", ["-C", RAIZ, ...a], { maxBuffer: 1e8 }).toString().trim();
const recusa = (status, re) => (e) => { assert.equal(e.status, status, e.message); assert.match(e.message, re); return true; };

test("S01 a entrega da referência abre no solutions-estudio, no ramo e no commit registrados, sem tocar no solutions-tests", async () => {
  const d = dep(cenario()), r = await abrir(d, "teste", ORDEM);
  assert.deepEqual([r.entrega.repo, r.entrega.ramo, r.entrega.commit, r.entrega.tarefa], [EST, RAMO, COMMIT, "TSK-20261226-VM2QF1"]); assert.equal(r.situacao_ramo, "no_ramo");
  assert.equal(r.arquivos.length, 13); assert.deepEqual(r.previas, ["previa-ordem/index.html"]); assert.equal(d.lidos.some((l) => l.includes(TST)), false); });
test("S02 prévia, código e imagem saem byte a byte do commit", async () => {
  const d = dep(cenario()), orig = (f) => execFileSync("git", ["-C", RAIZ, "show", `${COMMIT}:${f}`], { maxBuffer: 1e8 }), h = (b) => createHash("sha256").update(b).digest("hex");
  assert.equal(h((await arquivo(d, "teste", ORDEM, "previa-ordem/index.html")).conteudo), h(orig("previa-ordem/index.html")));
  assert.equal(h((await arquivo(d, "teste", ORDEM, "previa-ordem/testes/previa.test.mjs")).conteudo), h(orig("previa-ordem/testes/previa.test.mjs")));
  const i = await arquivo(d, "teste", ORDEM, "previa-ordem/saidas/tablet-execucao.png"); assert.equal(i.mime, "image/png"); assert.equal(h(Buffer.from(i.base64, "base64")), h(orig("previa-ordem/saidas/tablet-execucao.png"))); });
test("S03 lista só o que é do projeto, da mais nova para a mais antiga", async () => {
  const l = async (p) => (await listar(dep(cenario()), p)).map((x) => x.ordem);
  assert.deepEqual(await l("teste"), [ORDEM, "ORD-20261226-SEMHTML1", "ORD-20261226-ANTIGA01", "ORD-20261226-FORAREM1"]); assert.deepEqual(await l("sol"), ["ORD-20261226-SOLSOL01"]); });
test("S04 projeto de cliente ou desconhecido: nada é listado e nem a Central nem o GitHub são lidos", async () => {
  for (const p of ["mr", "xx", "constructor", "__proto__", ""]) { const d = dep(cenario()); assert.deepEqual(await listar(d, p), []); await assert.rejects(abrir(d, p, "ORD-20261226-CLIENTE1"), recusa(404, /não tem entrega/)); assert.deepEqual(d.lidos, []); } });
test("S05 ordem de outro projeto, de repositório de cliente ou de repositório não aceito é recusada sem ir ao GitHub", async () => {
  for (const [p, o] of [["sol", ORDEM], ["teste", "ORD-20261226-SOLSOL01"], ["teste", "ORD-20261226-CLIENTE1"], ["teste", "ORD-20261226-CLIENTE2"], ["teste", "ORD-20261226-IAPNOTES"]]) {
    const d = dep(cenario()); await assert.rejects(abrir(d, p, o), recusa(404, /não tem entrega/), p + " " + o); assert.equal(d.lidos.some((l) => l.startsWith("gh")), false); } });
test("S06 duas linhas ENTREGA diferentes, sem linha, ordem aberta ou revisão: não é entrega", async () => {
  for (const o of ["DUASLINH", "SEMLINHA", "ABERTA01", "REVISAR1"]) await assert.rejects(abrir(dep(cenario()), "teste", "ORD-20261226-" + o), recusa(404, /não tem entrega/), o);
  assert.equal(lerEntrega(linha(EST, "a/../b", COMMIT)), null); assert.equal(lerEntrega(linha(EST, "x", "6cfc80b")), null); assert.equal(lerEntrega("veja " + linha(EST, "x", COMMIT)), null);
  assert.equal(lerEntrega(linha(EST, "x", COMMIT) + "\n" + linha(EST, "x", COMMIT)).commit, COMMIT); });
test("S07 vale a última conclusão da ordem", async () => {
  const c = cenario(); c.ordens[0] = ordem(ORDEM, "TSK-20261226-VM2QF1", [linha(EST, "entrega/velho", BASE), linha(EST, RAMO, COMMIT)]); assert.equal((await abrir(dep(c), "teste", ORDEM)).entrega.commit, COMMIT); });
test("S08 só abre arquivo da lista da entrega", async () => {
  for (const f of ["index.html", "supabase/ORDEM.md", "../index.html", "previa-ordem/../index.html", "", "/previa-ordem/index.html"]) {
    const d = dep(cenario()); await assert.rejects(arquivo(d, "teste", ORDEM, f), recusa(404, /não faz parte/), f); assert.equal(d.lidos.some((l) => l.includes("/contents/")), false); } });
test("S09 ramo: avançou e apagado avisam; commit fora do ramo é recusado", async () => {
  const c = cenario(); c.ramos = { [RAMO]: null }; assert.equal((await abrir(dep(c), "teste", ORDEM)).situacao_ramo, "ramo_apagado");
  const v = cenario(), fim = "f96bfe20c6a4642576a8884f79c1f6bb128a7658", O = "ORD-20261225-A6992TN3"; v.ramos = { "entrega/a": fim }; v.ordens[0] = ordem(O, "TSK-20261226-VM2QF1", linha(EST, "entrega/a", git("rev-parse", fim + "^")), { criada_em: "2026-12-25T18:52:25Z" });
  assert.equal((await abrir(dep(v), "teste", O)).situacao_ramo, "ramo_avancou");
  await assert.rejects(abrir(dep(cenario()), "teste", "ORD-20261226-FORAREM1"), recusa(409, /não está no ramo/)); });
test("S10 entrega já incorporada ao main continua mostrando os mesmos arquivos", async () => {
  const c = cenario(); c.ramos = { main: COMMIT }; const r = await abrir(dep(c), "teste", ORDEM); assert.equal(r.base, BASE); assert.equal(r.arquivos.length, 13); });
test("S11 entrega sem HTML não inventa prévia; páginas de teste não viram prévia", async () => {
  assert.deepEqual((await abrir(dep(cenario()), "teste", "ORD-20261226-SEMHTML1")).previas, []);
  const a = (caminho, situacao = "added") => ({ caminho, situacao, mais: 0, menos: 0 });
  assert.deepEqual(previasDe([a("x/testes/t.html"), a("x/tela.html"), a("x/previa-a.html"), a("b/c/index.html"), a("b/index.html"), a("apagada.html", "removed")]), ["b/index.html", "b/c/index.html", "x/previa-a.html", "x/tela.html"]); });
test("S12 erro do GitHub aparece como erro, com repositório e commit, nunca como entrega vazia", async () => {
  for (const s of [401, 403, 404, 500]) { const d = dep(cenario()); d.gh = async () => new Response("{}", { status: s }); await assert.rejects(abrir(d, "teste", ORDEM), recusa(502, new RegExp(`GitHub ${s}: não li rf-sistemas/solutions-estudio@6cfc80b`))); } });
test("S13 a tabela de repositórios é a mesma da Central (d4_repos_do_projeto, do D4)", () => {
  const sql = execFileSync("git", ["-C", RAIZ, "show", "b299beb9568e099219589e60bd6d9720b45c3433:autonomia-d4/sql/d4_central_seguro.sql"]).toString();
  const f = /d4_repos_do_projeto\(p_projeto text\)[\s\S]*?end/.exec(sql)[0], t = Object.fromEntries([...f.matchAll(/when '(\w+)' then array\[([^\]]+)\]/g)].map((m) => [m[1], [...m[2].matchAll(/'([^']+)'/g)].map((x) => x[1])]));
  assert.deepEqual(REPOS_DO_PROJETO, t); assert.equal(JSON.stringify(REPOS_DO_PROJETO).includes(MR), false); });
test("S14 a função só lê: nenhuma escrita nova e as ações antigas continuam", () => {
  const e = fs.readFileSync(path.join(RAIZ, "supabase/functions/estudio-painel/entrega.ts"), "utf8"), i = fs.readFileSync(path.join(RAIZ, "supabase/functions/estudio-painel/index.ts"), "utf8");
  assert.equal(/method:|insert|upsert|update\(|delete\(/i.test(e), false); assert.deepEqual([...e.matchAll(/op: "(\w+)"/g)].map((m) => m[1]).sort(), ["painel", "painel_resumo", "painel_tarefa"]);
  for (const a of ["projeto_salvar", "anexo_enviar", "anexo_link", "codigo", "classificar"]) assert.ok(i.includes(`b.acao === "${a}"`), a); });

// ---- R-1 do D5: ramos empilhados ----
const real = (o) => { const [cod, criada, commit] = REAIS.find((x) => x[0].endsWith(o)), c = cenario(); c.ramos = { "entrega/real": commit }; c.ordens = [ordem(cod, "TSK-20261226-VM2QF1", linha(EST, "entrega/real", commit), { criada_em: criada })]; return { cod, commit, c }; };
const EMPILHADAS = { TT7KRC11: 14, "62JH7Y5P": 44, A8VZH7ZB: 23, "2FA4K3P5": 14, PWAXJT89: 13 };
test("S15 as 5 entregas da R-1 mostram só o trabalho da própria ordem (antes: 338 a 403 arquivos)", async () => {
  for (const [o, n] of Object.entries(EMPILHADAS)) { const { cod, commit, c } = real(o), r = await abrir(dep(c), "teste", cod); assert.ok(git("diff", "--name-only", git("merge-base", BASE, commit), commit).split("\n").length >= 338, o);
    assert.equal(r.arquivos.length, n, o); assert.equal(r.base, git("rev-parse", commit + "^")); assert.deepEqual([r.previas, r.cortada, r.de_fora], [[], false, 0], o); } });
test("S16 em todas as entregas reais, cada arquivo listado foi tocado por um commit que cita a ordem, e nenhum desses fica de fora", async () => {
  assert.equal(REAIS.length, 47); await Promise.all(REAIS.map(async ([cod, , commit]) => { const { c } = real(cod.slice(-8)), r = await abrir(dep(c), "teste", cod);
    const dela = git("log", "--first-parent", "-n", "30", "--format=%H", "--fixed-strings", "--grep=" + cod.slice(-8), commit).split("\n"), tocados = new Set(dela.flatMap((x) => git("diff", "--name-only", "--no-renames", x + "^", x).split("\n"))), mudou = new Set(git("diff", "--name-only", "--no-renames", r.base, commit).split("\n"));
    assert.equal(r.sem_citacao, false, cod); assert.deepEqual(r.arquivos.map((a) => a.caminho).sort(), [...tocados].filter((f) => mudou.has(f)).sort(), cod); })); });
test("S17 commit do D8 trazido para o ramo do D1 não entra, e a resposta diz qual é", async () => {
  for (const [o, fora] of [["0HD425HF", "617c97d"], ["64CSUH6Z", "385d98d"], ["XA77SL1B", "1656f1a"]]) { const { cod, c } = real(o), r = await abrir(dep(c), "teste", cod); assert.deepEqual(r.commits_de_fora.map((x) => x.slice(0, 7)), [fora]); assert.ok(r.de_fora > 0, o); } });
test("S18 arquivo de ordem de baixo não abre pela entrega de cima", async () => {
  const { cod, commit, c } = real("2FA4K3P5"), d = dep(c), dela = new Set((await abrir(d, "teste", cod)).arquivos.map((a) => a.caminho)), alheio = git("diff", "--name-only", git("merge-base", BASE, commit), commit).split("\n").find((f) => !dela.has(f));
  await assert.rejects(arquivo(d, "teste", cod, alheio), recusa(404, /não faz parte/)); });
// históricos fictícios: [sha, pais, minuto, mensagem]; arquivos por commit em `toca`
function ficticio(hist, toca, muda) { const id = (n) => String(n).repeat(40).slice(0, 40), c = cenario(); c.ordens = [ordem(ORDEM, "TSK-20261226-VM2QF1", linha(EST, "entrega/f", id(hist[0][0])), { criada_em: "2026-12-26T10:00:00Z" })]; const d = dep(c), arq = (l) => l.map((filename) => ({ filename, status: "added" }));
  d.gh = async (u) => u.includes("/commits?") ? Response.json(hist.map(([s, ps, min, message]) => ({ sha: id(s), parents: ps.map((x) => ({ sha: id(x) })), commit: { message, committer: { date: `2026-12-26T${min}:00Z` } } }))) : u.includes("/compare/") ? Response.json({ status: "identical", files: arq(muda) }) : Response.json({ files: arq(toca[u.at(-1)] || []) }); return d; }
test("S19 junção de ramos não traz os arquivos do outro ramo", async () => {
  const r = await abrir(ficticio([[1, [2], "10:30", ORDEM], [2, [3, 9], "10:20", "Merge main " + ORDEM], [9, [8], "10:15", "alheio"], [3, [4], "10:10", ORDEM], [4, [5], "09:00", "base"]], { 1: ["a.html"], 3: ["b.js"], 2: ["alheio.html"] }, ["a.html", "alheio.html", "b.js"]), "teste", ORDEM);
  assert.deepEqual(r.arquivos.map((a) => a.caminho), ["a.html", "b.js"]); assert.deepEqual(r.previas, ["a.html"]); assert.equal(r.de_fora, 1); });
test("S20 sem como separar, recusa em vez de mostrar trabalho alheio; sem citação, avisa", async () => {
  await assert.rejects(abrir(ficticio([[1, [2], "09:30", ORDEM], [2, [], "09:00", "x"]], {}, ["a"]), "teste", ORDEM), recusa(409, /anterior à ordem/));
  await assert.rejects(abrir(ficticio([[1, [2], "10:30", ORDEM]], {}, ["a"]), "teste", ORDEM), recusa(409, /não há como separar/));
  const c = cenario(); delete c.ordens[0].criada_em; await assert.rejects(abrir(dep(c), "teste", ORDEM), recusa(409, /hora de emissão/));
  const r = await abrir(ficticio([[1, [2], "10:30", "sem código"], [2, [], "09:00", "x"]], {}, ["a"]), "teste", ORDEM); assert.equal(r.sem_citacao, true); assert.equal(r.arquivos.length, 1); });

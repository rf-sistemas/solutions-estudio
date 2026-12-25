// ORD-20261225-JYER2SLD. Rodar por rodar.sh. Tela real num navegador + pts_central_janela real num banco descartável.
// Simulado: login, passkey (assinatura fictícia; a conferência da assinatura não é exercida aqui) e os segredos do /fire. Nada sai da máquina.
import { test, before, after } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import vm from "node:vm"; import path from "node:path";
import { execFileSync } from "node:child_process"; import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"), K = await import(path.join(process.env.RAIZ, "custodia/ordens-core.mjs"));
const D1 = "dev1-claude", D3 = "desenvolvedor-3", TSK = "TSK-20261223-PYGHAP", ATUAL = fs.readFileSync(process.env.HTML, "utf8"), ANTES = fs.readFileSync(process.env.ANTES, "utf8");
const psql = (db, sql) => execFileSync("psql", ["-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", "-d", db], { input: "set client_min_messages = error;\n" + sql, encoding: "utf8" }).trim();
const lit = (o) => "'" + JSON.stringify(o).replace(/'/g, "''") + "'::jsonb";
let nb = 0, nav;
before(async () => { nav = await chromium.launch(); }); after(async () => { await nav?.close(); });
// política do D3 = a que d3_despertar_ligar.sql (76db4fc) deixou, com o teto 24 que a tela mostrou
const POL_D3 = { teto_24h: 24, max_janela: 2, custo_brl_acionamento: 0, orcamento_brl_24h: 0, bloqueado: false, motivo: "despertar do D3 com guarda d3_despertar (piloto)" };
const semear = (d3 = {}, { usados = 11, limite = 6, agente = D3 } = {}) => `
  update pts_hml.canais set tipo = 'claude_code_api', ativo = false, limite_dia = 12, intervalo_min = 10 where agente in ('${D1}','desenvolvedor-2');
  update pts_hml.canais set tipo = 'claude_code_api', ativo = false, limite_dia = 6, intervalo_min = 30 where agente = '${D3}';
  update pts_hml.canais set limite_dia = ${limite} where agente = '${agente}';
  update pts_hml.config set valor = jsonb_set(valor, '{${D3}}', ${lit({ ...POL_D3, ...d3 })}) where chave = 'central_politica';
  set session_replication_role = replica;
  with o as (insert into pts_hml.ordens (ordem_id, codigo, para, tarefa, tipo, texto, origem, humano, selo, ord, assinatura, emissor_ord, classe, expira_em)
    select 'ORD-20261224-' || lpad(g::text, 8, '0'), 'C-' || g, '${agente}', 'TSK-20261213-DEV102', 'auditar', 'x', 'painel', 'renato.couto', '-', '{}', '{}', 'renato.couto', 'hml_baixo_risco', now() + interval '6 hours' from generate_series(1, ${usados}) g returning id)
  insert into pts_hml.acionamentos_central (ordem, agente, resultado, em) select id, '${agente}', 'aceito', now() - interval '5 hours' from o;
  set session_replication_role = origin;`;
function banco(...a) { const db = `lj_${process.pid}_${++nb}`; execFileSync("psql", ["-X", "-q", "-d", "postgres", "-c", `create database ${db} template molde`]); psql(db, semear(...a)); return db; }
const situacao = (db) => JSON.parse(psql(db, "select public.pts_central_janela('situacao','{}')"));
const canais = (db) => JSON.parse(psql(db, "select jsonb_agg(to_jsonb(c)) from pts_hml.canais c"));
const abrirSql = (ord, j) => `select public.pts_central_janela('abrir', ${lit({ ord, assinatura: {}, humano: "renato.couto", versao: j.versao, agentes: j.agentes, teto24: j.teto24, escopo: j.escopo, fim: j.fim })})`;
let no = 0;
const pedir = (db, ag, q, teto, desfazer = true) => { const ord = { ordem_id: "ORD-20261225-" + String(++no).padStart(8, "0") };
  return JSON.parse(psql(db, `begin; ${abrirSql(ord, { versao: "JANELA/2", agentes: { [ag]: q }, teto24: { [ag]: teto }, escopo: [TSK], fim: new Date(Date.now() + 2 * 3600e3).toISOString() })}; ${desfazer ? "rollback" : "commit"};`)); };
const conta = vm.runInNewContext("(" + (ATUAL.match(/function limiteJanela\([\s\S]*?\n}/) || ["null"])[0] + ")");
const limiteTela = (db, ag) => { const s = situacao(db); return conta(s.saldos[ag], canais(db).find((c) => c.agente === ag), s.limites); };
async function tela(db, html = ATUAL, tam = { width: 1280, height: 900 }) {
  const ctx = await nav.newContext({ viewport: tam, deviceScaleFactor: process.env.FOTOS ? 2 : 1 }), p = await ctx.newPage(), enviados = [], erros = []; p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => erros.push(String(e)));
  await ctx.addInitScript(() => { sessionStorage.setItem("sol_sessao", JSON.stringify({ access_token: "ficticio" }));
    const b = () => new Uint8Array([1, 2, 3]).buffer; navigator.credentials.get = async () => ({ rawId: b(), response: { authenticatorData: b(), clientDataJSON: b(), signature: b() } }); });
  await ctx.route("**/*", async (r) => { const u = new URL(r.request().url()), json = (o, status = 200) => r.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify(o) });
    if (u.pathname.endsWith("/atividade.html")) return r.fulfill({ contentType: "text/html", body: html });
    if (r.request().method() === "OPTIONS") return json({});
    if (u.pathname.endsWith("/painel/central")) return json({ ordens: [], alertas: [], canais: canais(db), janela: situacao(db) });
    if (u.pathname.endsWith("/custodia/situacao")) return json({ fixada: { credencial: "AQID" } });
    if (u.pathname.endsWith("/painel/central/janela")) { const { ordem } = r.request().postDataJSON(); enviados.push(ordem); const j = K.lerJanela(ordem); if (!j.ok) return json({ erro: j.motivo }, 422);
      const x = JSON.parse(psql(db, abrirSql(ordem, j))); return json(x, x.status); }
    if (u.hostname.endsWith("supabase.co")) return json({ erro: "fora do teste" }, 404);
    return r.abort(); });
  await p.goto("https://rf-sistemas.github.io/solutions-estudio/atividade.html"); await p.waitForFunction(() => !document.getElementById("janela").textContent.includes("Carregando"));
  const linha = (a) => p.locator("label.ag", { has: p.locator(`input[data-a="${a}"]`) });
  return { p, enviados, erros, linha, fechar: () => ctx.close(), foto: async (n) => process.env.FOTOS && p.locator(".card", { has: p.locator("#janela") }).screenshot({ path: `${process.env.FOTOS}/${n}.png` }),
    aviso: async () => { await p.waitForFunction(() => document.getElementById("aviso").style.display === "block"); return p.locator("#aviso").innerText(); },
    pedir: async (a, q) => { await p.locator(`input[data-a="${a}"]`).check(); await p.locator(`input[data-q="${a}"]`).fill(String(q)); await p.locator("#jEscopo").fill(TSK); await p.locator("#jAbrir").click(); } };
}
test("LJ-01 reproduz o relato na tela antiga: saldo 13 na tabela, 2 no formulário, aviso ao pedir 6", async () => {
  const t = await tela(banco(), ANTES); assert.match(await t.linha(D3).innerText(), /saldo 2/); assert.match(await t.p.locator("table.saldo").innerText(), /D3\s+11\s+24\s+13/);
  await t.foto("antes"); await t.pedir(D3, 6); assert.equal(await t.aviso(), "D3: quantidade de 1 a 2 (saldo real)."); assert.equal(t.enviados.length, 0); await t.fechar(); });
test("LJ-02 a causa é max_janela = 2 (política): só ela vale 2; o servidor também recusa 3 e 6 por ela e aceita 2", () => {
  const db = banco(), s = situacao(db).saldos[D3]; assert.deepEqual([s.max_janela, s.saldo_24h, s.saldo_orcamento, canais(db).find((c) => c.agente === D3).limite_dia, s.usados_24h, s.teto_24h], [2, 13, 13, 6, 11, 24]);
  for (const q of [3, 6]) { const r = pedir(db, D3, q, 24); assert.equal(r.status, 422); assert.match(r.erro, /fora de 1\.\.2 \(máximo por janela da política\)/); } assert.equal(pedir(db, D3, 2, 24).status, 201); });
test("LJ-03 tela nova: diz até 2 e por quê, sem chamar de saldo; pedir 6 segue barrado e pedir 2 abre", async () => {
  const db = banco(), t = await tela(db); assert.match(await t.linha(D3).innerText(), /até 2 nesta janela \(máximo por janela da política\)/); assert.equal(await t.p.locator(`input[data-q="${D3}"]`).getAttribute("max"), "2");
  await t.foto("depois"); await t.pedir(D3, 6); assert.equal(await t.aviso(), "D3: quantidade de 1 a 2 nesta janela. O que limita: máximo por janela da política. Saldo das 24 h: 13."); assert.equal(t.enviados.length, 0);
  await t.pedir(D3, 2); await t.p.waitForFunction(() => document.getElementById("janela").textContent.includes("Janela aberta")); assert.equal(t.enviados.length, 1);
  assert.match(t.enviados[0].texto, /^JANELA\/2 desenvolvedor-3=2 \| teto24 desenvolvedor-3=24 \| escopo TSK-20261223-PYGHAP \| só homologação$/); assert.deepEqual(t.erros, []); await t.fechar(); });
test("LJ-04 com saldo 13 e limite 6 (se o titular mudar a política), a tela e o servidor aceitam 6 e recusam 7", async () => {
  const db = banco({ max_janela: 6 }), t = await tela(db); assert.match(await t.linha(D3).innerText(), /até 6 nesta janela/); await t.foto("se-politica-6"); await t.pedir(D3, 7); assert.match(await t.aviso(), /de 1 a 6 nesta janela/); assert.equal(t.enviados.length, 0);
  assert.equal(pedir(db, D3, 7, 24).status, 422); await t.pedir(D3, 6); await t.p.waitForFunction(() => document.getElementById("janela").textContent.includes("0/6")); await t.fechar(); });
test("LJ-05 janela de 2 já assinada: a tela mostra 0/2 sem formulário, e mudar a política não muda a janela aberta", async () => {
  const db = banco(); assert.equal(pedir(db, D3, 2, 24, false).status, 201); psql(db, `update pts_hml.config set valor = jsonb_set(valor, '{${D3},max_janela}', '6') where chave = 'central_politica'`);
  const t = await tela(db), x = await t.p.locator("#janela").innerText(); assert.match(x, /Janela aberta/); assert.match(x, /D3 0\/2/); assert.equal(await t.p.locator("#jAbrir").count(), 0);
  const s = situacao(db); assert.deepEqual(s.aberta.agentes, { [D3]: 2 }); assert.equal(s.saldos[D3].saldo, 2); assert.equal(pedir(db, D3, 6, 24).status, 409); await t.fechar(); });
test("LJ-06 zero, bloqueio e sem política: campo desligado com o motivo, e o servidor recusa 1", async () => {
  for (const [db, re] of [[banco({}, { usados: 24 }), /teto das 24 h atingido · libera/], [banco({ bloqueado: true, motivo: "decisão do Renato" }), /decisão do Renato/], [banco({ teto_24h: 100 }), /sem política válida/],
    [banco({ custo_brl_acionamento: 5, orcamento_brl_24h: 55 }), /orçamento esgotado/], [banco({}, { limite: 0 }), /zerado: limite do canal/]]) {
    const t = await tela(db); assert.match(await t.linha(D3).innerText(), re); assert.equal(await t.p.locator(`input[data-a="${D3}"]`).isDisabled(), true); assert.equal(await t.p.locator(`input[data-q="${D3}"]`).isDisabled(), true);
    assert.ok(pedir(db, D3, 1, 24).status >= 400); await t.fechar(); } });
test("LJ-07 orçamento: custo 5, orçamento 65 e 11 usados deixam 2, e a causa mostrada é o orçamento", () => {
  const db = banco({ max_janela: 6, custo_brl_acionamento: 5, orcamento_brl_24h: 65 }), l = limiteTela(db, D3); assert.equal(l.max, 2); assert.equal(l.causa, "orçamento das 24 h"); assert.match(pedir(db, D3, 3, 24).erro, /orçamento insuficiente/); });
test("LJ-08 limite do canal: a tela antiga oferecia 12 que o servidor recusa; a nova oferece 6", async () => {
  const db = banco({ max_janela: 12 }), a = await tela(db, ANTES); assert.match(await a.linha(D3).innerText(), /saldo 12/); await a.fechar(); assert.match(pedir(db, D3, 12, 24).erro, /limite_dia do canal/);
  const l = limiteTela(db, D3); assert.equal(l.max, 6); assert.equal(l.causa, "limite do canal"); });
test("LJ-09 tela = servidor na grade: o máximo é aceito e o máximo + 1 é recusado, em 72 combinações", () => {
  const db = banco(), grade = [], json = (sql) => psql(db, sql).split("\n").filter((l) => l.startsWith("{")).map((l) => JSON.parse(l));
  for (const max_janela of [1, 2, 6, 12]) for (const teto_24h of [12, 13, 24]) for (const limite of [2, 6, 12]) for (const [c, o] of [[0, 0], [2, 26]]) grade.push({ max_janela, teto_24h, limite, c, o });
  const por = (g) => `begin; update pts_hml.config set valor = jsonb_set(valor, '{${D3}}', ${lit({ ...POL_D3, max_janela: g.max_janela, teto_24h: g.teto_24h, custo_brl_acionamento: g.c, orcamento_brl_24h: g.o })}) where chave = 'central_politica'; update pts_hml.canais set limite_dia = ${g.limite} where agente = '${D3}';`;
  const lidos = json(grade.map((g) => por(g) + `select jsonb_build_object('j', public.pts_central_janela('situacao','{}'), 'c', (select to_jsonb(c) from pts_hml.canais c where agente = '${D3}')); rollback;`).join("\n")); assert.equal(lidos.length, 72);
  const fim = new Date(Date.now() + 2 * 3600e3).toISOString(), max = lidos.map((x) => conta(x.j.saldos[D3], x.c, x.j.limites).max);
  const tenta = (g, q) => por(g) + abrirSql({ ordem_id: "ORD-20261225-" + String(++no).padStart(8, "0") }, { versao: "JANELA/2", agentes: { [D3]: q }, teto24: { [D3]: g.teto_24h }, escopo: [TSK], fim }) + "; rollback;";
  const resp = json(grade.flatMap((g, k) => [tenta(g, max[k]), tenta(g, max[k] + 1)]).join("\n")); assert.equal(resp.length, 144);
  grade.forEach((g, k) => { const d = JSON.stringify({ ...g, max: max[k] }); assert.ok(max[k] >= 1, d); assert.equal(resp[2 * k].status, 201, d); assert.ok(resp[2 * k + 1].status >= 400, d); }); });
test("LJ-10 D1 sem regressão: mesmo máximo da tela antiga em cada uso, texto assinado igual e abre", async () => {
  for (const usados of [0, 7, 11]) { const db = banco({}, { usados, agente: D1, limite: 12 }), a = await tela(db, ANTES), n = await tela(db);
    assert.equal(await n.p.locator(`input[data-q="${D1}"]`).getAttribute("max"), await a.p.locator(`input[data-q="${D1}"]`).getAttribute("max")); assert.equal(await n.p.locator(`input[data-q="${D1}"]`).getAttribute("max"), String(12 - usados));
    for (const t of [a, n]) { await t.p.locator("#jSoD1").click(); await t.p.locator("#jEscopo").fill(TSK); } assert.equal(await n.p.locator("#jTexto").innerText(), await a.p.locator("#jTexto").innerText());
    await n.p.locator("#jAbrir").click(); await n.p.waitForFunction(() => document.getElementById("janela").textContent.includes("Janela aberta")); await a.fechar(); await n.fechar(); } });
test("LJ-11 celular: o texto novo cabe no cartão", async () => { const t = await tela(banco(), ATUAL, { width: 360, height: 800 }); await t.foto("celular");
  assert.ok(await t.p.evaluate(() => document.getElementById("janela").scrollWidth <= document.getElementById("janela").clientWidth + 1)); await t.fechar(); });

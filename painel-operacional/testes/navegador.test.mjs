// O painel do D6 (c7aa5bd, sem alteração) no Chromium, dentro do Estúdio dele, com o atributo ligado e as rotas da Central atendidas pela Edge REAL + banco REAL.
// Continuam simulados: login, demais leituras do Estúdio (resumo, classes, demandas) e GitHub, com o exemplo fictício do próprio D6.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join } from "node:path";
const nodeFetch = globalThis.fetch, { X, PSQL, RITMO, D6, EDGE_DIR } = process.env, [cmd, ...arg] = PSQL.split(" "), require = createRequire(import.meta.url);
const { novo, abrir, emitir, passar, prep, D3, TSK } = await import(X + "/apoio.mjs"); const lab = globalThis.fetch; globalThis.fetch = (u, o) => (String(u?.url ?? u).startsWith("http://127.0.0.1:") ? nodeFetch(u, o) : lab(u, o));
const { supabase, subir, fechar, TOKENS } = await import("./edge.mjs"), FIC = require(D6 + "/aprovacao-visual/acompanhamento/teste/exemplo-ficticio.js");
const { chromium } = await import(process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync));
const psql = (b, q) => execFileSync(cmd, [...arg, "-d", b.db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"], { input: q, encoding: "utf8" }).trim();
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".png": "image/png", ".css": "text/css", ".json": "application/json" };
let S, E, srv, base, nav;
before(async () => {
  S = await supabase("postgres"); E = await subir(EDGE_DIR, S);
  const idx = readFileSync(D6 + "/index.html", "utf8"), linha = idx.split("\n").find((l) => l.includes("acompanhamento-no-estudio.js")); assert.ok(linha);
  const html = idx.replace(linha, linha.replace(/ data-(intervalo|operacional)="[^"]*"/g, "").replace("<script ", '<script data-intervalo="0" data-operacional="/pts/v1/painel/operacional" '));
  srv = createServer((q, r) => { const c = decodeURIComponent(new URL(q.url, "http://x").pathname), f = join(D6, c); if (c !== "/index.html" && !existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": TIPOS[extname(f)] || "application/octet-stream" }); r.end(c === "/index.html" ? html : readFileSync(f)); });
  await new Promise((k) => srv.listen(0, "127.0.0.1", k)); base = "http://127.0.0.1:" + srv.address().port; nav = await chromium.launch();
});
after(async () => { await nav?.close(); srv?.close(); fechar(); });
async function abrirPainel() {
  const c = await nav.newContext({ viewport: { width: 1138, height: 712 } }), pedidos = [], erros = [];
  await c.route((u) => !u.href.startsWith(base), async (r) => { const u = r.request().url(), m = u.match(/\/functions\/v1\/pts-hml(\/pts\/v1\/painel\/(?:operacional|central)\b.*)$/);
    if (m) { const x = await E.pedir(m[1], { token: (r.request().headers().authorization || "").replace("Bearer ", "") }); pedidos.push([m[1], x.st]); return r.fulfill({ status: x.st, contentType: "application/json", body: x.t }); }
    if (u.includes("/painel/resumo")) return r.fulfill({ json: FIC.resumo }); if (u.includes("/rest/v1/")) return r.fulfill({ json: [] }); if (/supabase\.co/.test(u)) return r.fulfill({ json: {} }); return r.abort(); });
  await c.addInitScript((s) => { if (window.top === window) sessionStorage.setItem("sol_sessao", JSON.stringify(s)); }, { access_token: TOKENS.operador, user: { email: "operador@teste.invalid", user_metadata: { usuario: "operador", nome: "Operador" } } });
  const p = await c.newPage(); p.on("pageerror", (e) => erros.push(e.message)); await p.goto(base + "/index.html"); await p.waitForFunction(() => typeof VISTAS !== "undefined" && VISTAS.acompanhamento, null, { timeout: 15000 }); await p.waitForTimeout(500); pedidos.length = 0;
  await p.evaluate(() => ir("acompanhamento")); const f = await (await p.waitForSelector('iframe[src*="acompanhamento/index.html"]')).contentFrame(); await f.waitForSelector("#exec .ex");
  await f.waitForFunction(() => /estado_operacional \(D1\)/.test(document.getElementById("fontes").textContent), null, { timeout: 15000 });
  return { c, p, f, pedidos, erros };
}
const cenario = async (molde) => { prep(); const b = await novo({ molde, janela: null }); psql(b, readFileSync(RITMO + "/ligar.sql", "utf8")); await abrir(b, { [D3]: 6 }, [TSK]); S.db = b.db; return b; };
const op = (v) => v.pedidos.filter(([u]) => u.includes("/operacional"));
test("NV-01 painel do D6 com a rota real: fonte ok, D3 trabalhando pela Central, e o 'Atualizar agora' manda o cursor de volta", async () => {
  const b = await cenario("ritmo"), r = await emitir(b, { texto: "[finalidade: navegador-1] audite" }); psql(b, `select pts_hml._fase(${r.id}, '${D3}', 'recebida', '', null, 'd3-hml'); select pts_hml._fase(${r.id}, '${D3}', 'execucao', '', null, 'd3-hml')`);
  const v = await abrirPainel(); assert.match(await v.f.textContent("#fontes"), /ok\s*estado_operacional \(D1\)/); assert.match(await v.f.textContent('#exec [data-dev="D3"]'), /Trabalhando/); assert.deepEqual(op(v).map((x) => x[1]), [200]);
  psql(b, `select pts_hml._fase(${r.id}, '${D3}', 'impedimento', 'falta acesso', null, 'd3-hml')`); passar(b, 40); await v.f.click("#btAtualizar"); await v.f.waitForFunction(() => !/Trabalhando/.test(document.querySelector('#exec [data-dev="D3"]').textContent), null, { timeout: 15000 });
  await v.p.waitForTimeout(400); assert.ok(op(v).every((x) => x[1] === 200)); assert.ok(op(v).some(([u]) => /cursor=JO2/.test(u)), JSON.stringify(op(v))); assert.deepEqual(v.erros, []); await v.c.close(); console.log("# NV-01 " + JSON.stringify({ leituras_operacionais: op(v).length }));
});
test("NV-02 função não instalada: o painel diz 501, segue com as leituras de hoje e não insiste", async () => {
  await cenario("sem_funcao"); const v = await abrirPainel(); assert.match(await v.f.textContent("#fontes"), /estado_operacional \(D1\)[\s\S]*501[\s\S]*leituras completas/); assert.equal(await v.f.locator("#exec .ex").count(), 8); assert.deepEqual(op(v).map((x) => x[1]), [501]); assert.deepEqual(v.erros, []); await v.c.close();
});
test("NV-03 ordem acionada sem recebimento: a tela prevê com os limites da Central; muda a configuração, muda a previsão; sem os limites, não anuncia acionamento", async () => {
  const b = await cenario("ritmo"); await emitir(b, { texto: "[finalidade: navegador-3] audite" }); passar(b, 8); psql(b, "set session_replication_role = replica; update pts_hml.ordem_atividade set em = em - interval '8 min'");
  const ler = async () => { const v = await abrirPainel(), t = await v.f.innerHTML('#exec [data-dev="D3"]'); assert.deepEqual(v.erros, []); await v.c.close(); return t; };
  const min = (t) => { const m = /até (\d\d):(\d\d), a Central aciona a mesma ordem de novo/.exec(t); assert.ok(m, t); return +m[1] * 60 + +m[2]; };
  const a = min(await ler()); psql(b, `update pts_hml.config set valor = '{"desenvolvedor-3": {"prazo_sessao_min": 60}}' where chave = 'central_prazo_agente'`); const c = min(await ler()); assert.equal((c - a + 1440) % 1440, 15);
  psql(b, "update pts_hml.config set valor = '\"x\"' where chave = 'central_validade_min_min'"); const t = await ler(); assert.match(t, /novo acionamento não confirmado: a Central não informou a validade mínima/); assert.doesNotMatch(t, /aciona a mesma ordem de novo/); console.log("# NV-03 " + JSON.stringify({ previsao_mudou_min: 15 }));
});

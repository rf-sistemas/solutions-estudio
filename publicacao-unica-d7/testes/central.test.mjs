// D7 · a rota do painel (D1 1e59dea) sobre a Central v2.14-d3. Edge inteira em Deno e a Central real da bancada do D1; login e PostgREST simulados. Nada alcança o HML.
import { test, before, after } from "node:test"; import assert from "node:assert/strict"; import { execFileSync } from "node:child_process"; import { readFileSync } from "node:fs"; import { createHash } from "node:crypto";
const nodeFetch = globalThis.fetch, { X, PSQL, RITMO, MONTADAS, D1_TESTES } = process.env, [cmd, ...arg] = PSQL.split(" "), F = "/supabase/functions/pts-hml";
const { novo, abrir, emitir, prep, D3, TSK } = await import(X + "/apoio.mjs");
const lab = globalThis.fetch; globalThis.fetch = (u, o) => (String(u?.url ?? u).startsWith("http://127.0.0.1:") ? nodeFetch(u, o) : lab(u, o));
const { supabase, subir, fechar, TOKENS } = await import(D1_TESTES + "/edge.mjs");
const psql = (db, q) => execFileSync(cmd, [...arg, "-d", db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"], { input: q, encoding: "utf8", maxBuffer: 64e6 }).trim();
const R = "/pts/v1/painel/operacional", PUB = "/pts/v1/d3/publico", CHAVE = "/pts/v1/painel/central/d3-chave", TOKEN_D3 = "token-do-d3-so-do-laboratorio", ler = (v) => readFileSync(MONTADAS + "/" + v + F + "/index.ts", "utf8");
let S, E = {};
const banco = async (molde = "ritmo") => { prep(); const b = await novo({ molde, janela: null }); psql(b.db, readFileSync(RITMO + "/ligar.sql", "utf8")); assert.equal((await abrir(b, { [D3]: 6 }, [TSK])).status, 201);
  psql(b.db, `update pts_hml.emissores set token_sha256 = '${createHash("sha256").update(TOKEN_D3).digest("hex")}' where id = 'd3-hml'`); S.db = b.db; S.chamadas.length = 0; S.forcar = {}; return b; };
before(async () => { S = await supabase("postgres"); for (const v of ["base", "rota", "ambas", "d1"]) E[v] = await subir(MONTADAS + "/" + v + F, S); }); after(fechar);

test("CP-01 a soma só acrescenta: sem as linhas do D1 e do D7, o arquivo é a v2.14-d3 byte a byte", () => {
  const base = ler("base"), so = (t) => t.replace(/const VERSAO = "[^"]+"/, 'const VERSAO = "pts-hml v2.14-d3"'), semD1 = (t) => t.split("\n").filter((l) => !/rotaOperacional|v2\.13\.2 \(/.test(l)).join("\n");
  assert.equal(semD1(so(ler("rota"))), base); assert.equal(ler("rota").split("\n").length - base.split("\n").length, 3);
  const semD7 = semD1(so(ler("ambas"))).replace(/import \{ ROTA as ROTA_EXECUCAO.*\n/, "").replace(/ {4}if \(req\.method === "POST" && \(m0 = rota\.match\(ROTA_EXECUCAO\)[\s\S]*?\n {4}\}\n/, ""); assert.equal(semD7, base);
});
test("CP-02 a rota do painel responde sobre a v2.14-d3: documento e limites para o operador; 401 e 403 sem tocar no banco; 501 sem a função", async () => {
  const b = await banco(); await emitir(b, { texto: "[finalidade: composicao] audite" });
  for (const v of ["rota", "ambas"]) { const r = await E[v].pedir(R + "?tarefas=" + TSK); assert.equal(r.st, 200, v + r.t); assert.equal(r.j.v, "JOANA-OPERACIONAL/2"); assert.equal(r.j.limites?.v, "CENTRAL-LIMITES/1"); assert.ok(r.j.ordens_abertas.length >= 1);
    S.chamadas.length = 0; assert.equal((await E[v].pedir(R, { token: null })).st, 401); assert.equal((await E[v].pedir(R, { token: TOKENS.outro })).st, 403); assert.ok(!S.chamadas.some((c) => c.fn === "painel_operacional")); }
  assert.equal((await E.base.pedir(R)).st, 404, "na v2.14-d3 de hoje a rota não existe"); await banco("sem_funcao"); assert.equal((await E.rota.pedir(R)).st, 501);
});
test("CP-03 o canal direto do D3 continua na soma e SOME na v2.13.2 entregue (contraprova: por isso ela não pode ir ao HML)", async () => {
  await banco(); const visto = {};
  for (const v of ["base", "rota", "ambas", "d1"]) { S.chamadas.length = 0; const p = await E[v].pedir(PUB, { token: TOKEN_D3 }), canal = S.chamadas.some((c) => c.fn === "pts_d3"), k = await E[v].pedir(CHAVE, { metodo: "POST", corpo: '{"lote":[]}' });
    visto[v] = { publico: p.st, canal, chave: k.st, corpo: p.t, erro: k.t }; }
  console.log("# CP-03 " + JSON.stringify(Object.fromEntries(Object.entries(visto).map(([v, x]) => [v, { "GET d3/publico": x.publico, "POST d3-chave": x.chave, chama_pts_d3: x.canal }]))));
  for (const v of ["base", "rota", "ambas"]) { assert.equal(visto[v].publico, 200, visto[v].corpo); assert.equal(visto[v].canal, true); assert.notEqual(visto[v].chave, 404); assert.deepEqual([visto[v].corpo, visto[v].erro], [visto.base.corpo, visto.base.erro]); }
  assert.equal(visto.d1.canal, false); assert.equal(visto.d1.publico, 404); assert.equal(visto.d1.chave, 404);
});
test("CP-04 as rotas que já existem respondem igual na v2.14-d3 e nas duas somas, com e sem login e com o token do D3", async () => {
  const b = await banco(), o = await emitir(b, { texto: "[finalidade: iguais] audite" }); let n = 0;
  const limpo = (x) => x.t.replace(/pts-hml v2\.14-d3[^"]*/g, "VERSAO").replace(/\d{4}-\d\d-\d\dT[\d:.]+(\+00:00|Z)/g, "HORA");
  const pedidos = [["/saude"], ["/pts/v1/painel/central?dias=7"], ["/pts/v1/painel/resumo"], ["/pts/v1/painel/tarefas/" + TSK], ["/pts/v1/painel/central/fases/" + o.codigo], ["/pts/v1/painel/nada"], ["/pts/v1/ordens"], ["/pts/v1/tarefas/" + TSK], [PUB], ["/pts/v1/d3/fora"],
    ["/pts/v1/custodia/situacao"], ["/pts/v1/painel/central/janela", "POST", "x"], ["/pts/v1/eventos", "POST", "{}"], ["/pts/v1/ordens/ORD-20261201-00000000/fase", "POST", "{}"]];
  for (const [rota, metodo, corpo] of pedidos) for (const token of [TOKENS.operador, null, TOKEN_D3]) { const x = await E.base.pedir(rota, { token, metodo, corpo }); for (const v of ["rota", "ambas"]) { const y = await E[v].pedir(rota, { token, metodo, corpo }); assert.deepEqual([y.st, limpo(y)], [x.st, limpo(x)], v + " " + rota); n++; } }
  console.log("# CP-04 respostas iguais: " + n);
});

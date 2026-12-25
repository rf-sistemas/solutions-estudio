// Partes do mcp-estudio v27 e v28 que não dependem da rede: balde por hora, ferramenta estado_operacional e o delta v26 → v27.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const R = new URL("../..", import.meta.url).pathname;
const L = await import(R + "operacional-joana/mcp/limite.ts"), O = await import(R + "operacional-joana/mcp/operacional.ts");
const chamada = (name, id = 1) => ({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: {} } });

const J = (x) => (typeof x === "string" ? x : JSON.stringify(x)), T0 = Date.parse("2026-12-25T02:00:00Z"), min = (m) => new Date(T0 - m * 60e3).toISOString();
const PROP = L.lerOrcamento('{"geral":60,"consolidada":120,"conexao_por_minuto":120,"escritas":60,"reserva_ordens":20,"reenvio_min":10}');   // números só de laboratório
// mcp_log em memória com os filtros do supabase-js que o módulo usa; qualquer outro filtro derruba o teste
export const banco = (linhas = []) => ({ linhas, from(t) { assert.equal(t, "mcp_log"); let F = [], op = {}, ord = 0, R = null, lim = 1e9; const q = { select: (_, o = {}) => (op = o, q), eq: (k, v) => (F.push((l) => l[k] === v), q), gte: (k, v) => (F.push((l) => l[k] >= v), q), in: (k, v) => (F.push((l) => v.includes(l[k])), q),
    not: (k, o, v) => { assert.equal(o, "in"); assert.match(v, /^\([a-z_,]+\)$/); const L = v.slice(1, -1).split(","); F.push((l) => !L.includes(l[k])); return q; }, order: (_, o) => (ord = o.ascending ? 1 : -1, q), range: (a, z) => (R = [a, z], q), limit: (n) => (lim = n, q),
    insert: async (l) => { [l].flat().forEach((x) => linhas.push({ quando: new Date(T0).toISOString(), ...x })); return {}; }, then: (ok) => { let D = linhas.filter((l) => F.every((f) => f(l))); if (op.head) return ok({ count: D.length }); if (ord) D = D.toSorted((a, z) => ord * (a.quando < z.quando ? -1 : a.quando > z.quando ? 1 : 0)); return ok({ data: R ? D.slice(R[0], R[1] + 1) : D.slice(0, lim) }); } }; return q; } });
const uso = (f, n, m = 30) => Array.from({ length: n }, (_, i) => ({ user_id: "u", ferramenta: f, ok: true, args: {}, quando: min(m - i / 1000) }));
const pede = (linhas, x, o = L.PADRAO) => L.orcar(banco(linhas), "u", null, J(x), o, T0);

test("MC-01 sem configuração vale o de sempre: 60/h geral e 120/h da consolidada, um não gasta o outro; protocolo não pesa, mas para com o geral cheio; outro login não conta", async () => {
  assert.deepEqual(L.PADRAO, { geral: 60, consolidada: 120, proposta: null }); const C = chamada("estado_operacional"), G = chamada("ordem_emitir"), I = { jsonrpc: "2.0", id: 1, method: "initialize" };
  for (const [l, x, passa] of [[uso("demandas", 59), G, 1], [uso("demandas", 60), G, 0], [uso("demandas", 60), C, 1], [uso("estado_operacional", 119), C, 1], [uso("estado_operacional", 120), C, 0], [uso("estado_operacional", 120), G, 1], [uso("demandas", 59), I, 1], [uso("demandas", 60), I, 0],
    [uso("demandas", 60), "não é json", 0], [uso("demandas", 60, 61), G, 1], [uso("demandas", 60).map((y) => ({ ...y, user_id: "v" })), G, 1], [uso("_conexao", 60), G, 1]]) assert.equal((await pede(l, x)) === null, !!passa, J(x).slice(0, 60) + l.length + l[0]?.ferramenta);
  const b = banco(uso("demandas", 1)); await L.orcar(b, "u", null, J(I), L.PADRAO, T0); assert.equal(b.linhas.length, 1, "sem configuração nada é gravado a mais");
});
test("MC-02 lote: cada chamada pesa no balde dela, tudo ou nada, sem corte em 20", async () => {
  const lote = (f, n) => Array.from({ length: n }, (_, i) => chamada(f, i)); assert.equal(await pede(uso("demandas", 50), lote("pts_tarefa", 10)), null); const r = await pede(uso("demandas", 51), lote("pts_tarefa", 10)); assert.equal(r.corpo.pedido, 10); assert.equal(r.corpo.executado, false);
  assert.ok(await pede([], lote("pts_tarefa", 61))); assert.equal((await pede([], lote("pts_tarefa", 61))).corpo.libera_em, null); assert.equal(L.nomesChamados(J(lote("x", 25))).length, 25);
  const m = [...lote("estado_operacional", 2), chamada("ordem_emitir", 9)]; assert.equal(await pede([...uso("estado_operacional", 118), ...uso("demandas", 59)], m), null); assert.ok(await pede(uso("estado_operacional", 119), m)); assert.ok(await pede(uso("demandas", 60), m));
});
test("MC-06 429 diz quando libera: a hora em que o pedido INTEIRO cabe; na hora dita passa e um segundo antes não", async () => {
  const l = Array.from({ length: 60 }, (_, i) => ({ user_id: "u", ferramenta: "demandas", quando: min(59 - i * 0.9) })); for (const n of [1, 5]) { const x = Array.from({ length: n }, (_, i) => chamada("pts_tarefa", i)), r = await pede(l, x), t = Date.parse(r.corpo.libera_em);
    assert.equal(t, Date.parse(l[n - 1].quando) + 3600e3); assert.equal(Number(r.cabecalhos["Retry-After"]), r.corpo.aguardar_s); assert.match(r.corpo.error_description, /Nada foi executado.*a partir de \d\d:\d\d \(Bahia\)/); assert.equal(r.corpo.error, "rate_limited");
    assert.equal(await L.orcar(banco(l), "u", null, J(x), L.PADRAO, t + 1), null); assert.ok(await L.orcar(banco(l), "u", null, J(x), L.PADRAO, t - 1000)); }
  assert.match((await pede(l, chamada("x"))).corpo.error_description, /a partir de 23:01 \(Bahia\)/);
});
test("MC-07 proposta (laboratório): conexão fica fora do orçamento e só tem trava por minuto; as outras escritas param antes da reserva; ordem usa a reserva; ordem não passa do teto", async () => {
  const I = { jsonrpc: "2.0", id: 1, method: "tools/list" }, O1 = chamada("ordem_emitir"), N = chamada("pts_comentar"), R = chamada("pts_tarefa"), ok = async (l, x) => (await pede(l, x, PROP)) === null;
  assert.ok(await ok(uso("demandas", 60), I)); assert.ok(await ok(uso("demandas", 60), O1)); assert.ok(!(await ok(uso("demandas", 60), R))); assert.ok(await ok(uso("_conexao", 600), I), "conexões da última hora não contam"); assert.ok(await ok(uso("_conexao", 119, 0.5), I)); assert.ok(!(await ok(uso("_conexao", 120, 0.5), I))); assert.ok(await ok(uso("_conexao", 120, 0.5), O1));
  assert.ok(await ok(uso("pts_comentar", 39), N)); assert.ok(!(await ok(uso("pts_comentar", 40), N))); assert.ok(await ok(uso("pts_comentar", 40), O1)); assert.ok(!(await ok([...uso("pts_comentar", 40), ...uso("ordem_emitir", 20)], O1))); assert.ok(!(await ok(uso("ordem_emitir", 60), N))); for (const f of ["estudio_recebimento", "estudio_tratar"]) assert.ok(!(await ok(uso("pts_comentar", 40), chamada(f))), f + " é escrita comum");
  const b = banco([]); await L.orcar(b, "u", "c", J(I), PROP, T0); assert.deepEqual(b.linhas.map((x) => [x.ferramenta, x.user_id]), [["_conexao", "u"]]); await L.orcar(b, "u", "c", J(O1), PROP, T0); assert.equal(b.linhas.length, 1);
});
test("MC-11 trava da conexão: pesa cada mensagem que não é ferramenta, também no lote misto e no corpo ilegível; libera em até 1 minuto; recusada não grava", async () => {
  const I = { jsonrpc: "2.0", id: 1, method: "ping" }, P = (n) => Array.from({ length: n }, () => I), C = async (l, x) => { const b = banco(l), n = l.length, r = await L.orcar(b, "u", null, J(x), PROP, T0); return [r, b.linhas.length - n]; };
  assert.deepEqual(await C([], P(120)), [null, 120]); let [r, n] = await C([], P(121)); assert.equal(n, 0); assert.equal(r.corpo.libera_em, null); assert.deepEqual(await C([], [...P(3), chamada("ordem_emitir")]), [null, 3]); [r, n] = await C(uso("_conexao", 120, 0.5), [...P(1), chamada("ordem_emitir")]); assert.ok(r); assert.equal(n, 0);
  assert.deepEqual(await C(uso("demandas", 60), "não é json"), [null, 1]); assert.deepEqual(await C([], []), [null, 1]); [r] = await C(uso("_conexao", 120, 0.5), "não é json"); assert.match(r.corpo.error_description, /120 conexões por minuto/); assert.ok(r.corpo.aguardar_s <= 60); assert.equal(r.corpo.executado, false);
  assert.equal(await L.orcar(banco(uso("_conexao", 120, 0.5)), "u", null, J(I), PROP, Date.parse(r.corpo.libera_em) + 1), null, "na hora dita passa");
});
test("MC-12 conexões simultâneas do mesmo login não furam a trava; outro login não sente; terminada a conferência nada fica preso", async () => {
  const I = J({ jsonrpc: "2.0", id: 1, method: "initialize" }), b = banco([]), V = (u, n) => Promise.all(Array.from({ length: n }, () => L.orcar(b, u, null, I, PROP, T0))), r = await V("u", 250); assert.equal(r.filter((x) => x === null).length, 120); assert.equal(b.linhas.length, 120);
  assert.equal((await V("v", 5)).filter(Boolean).length, 0); b.linhas.length = 0; assert.equal((await V("u", 120)).filter(Boolean).length, 0);
});
test("MC-08 configuração incompleta, a mais, fora da faixa ou ilegível = o de sempre, nunca sem limite", () => {
  const base = { geral: 60, consolidada: 120, conexao_por_minuto: 120, escritas: 60, reserva_ordens: 20, reenvio_min: 10 }; assert.equal(L.lerOrcamento(J(base)).proposta.conexao_por_minuto, 120);
  for (const x of [undefined, "", "{", "[]", "7", J({ ...base, geral: 0 }), J({ ...base, geral: 1e9 }), J({ ...base, geral: "60" }), J({ ...base, geral: 1.5 }), J({ ...base, x: 1 }), J({ geral: 60 }), J({ ...base, reserva_ordens: 60 }), J({ ...base, reenvio_min: 61 }), J({ ...base, conexao_por_minuto: 119 }), J({ ...base, conexao_por_minuto: undefined, conexao: 120 })]) assert.equal(L.lerOrcamento(x), L.PADRAO, x);
});
test("MC-09 reenvio da mesma nota: só na proposta, só igual, só há poucos minutos e só se a primeira deu certo", async () => {
  const a = { tarefa: "T", texto: "n", para: null }, l = (x = {}) => [{ user_id: "u", ferramenta: "pts_comentar", ok: true, args: { para: null, texto: "n", tarefa: "T" }, quando: min(3), ...x }], f = (li, args = a, o = PROP, n = "pts_comentar") => L.jaFeita(banco(li), "u", n, args, o, T0);
  assert.equal((await f(l())).ja_registrado, true); for (const y of [f(l({ ok: false })), f(l({ quando: min(11) })), f(l({ user_id: "v" })), f(l(), { ...a, texto: "m" }), f(l(), a, L.PADRAO), f([{ ...l()[0], ferramenta: "ordem_emitir" }], a, PROP, "ordem_emitir")]) assert.equal(await y, null);
});
test("MC-10 listas de escrita conferem com o que o servidor registra como escrita (index v28 e módulos fixados)", () => {
  const g = (c, p) => execFileSync("git", ["-C", R, "show", `${c}:${p}`], { encoding: "utf8", maxBuffer: 9e6 }), A = "916b55facd3a19de0a9e8828d993780d8db20876", B = "824ca80ae7a6edfecc4d3edd79648b77dbb149cc", E = new Set();
  for (const s of [fs.readFileSync(R + "protocolo/joana-integral/v18/mcp-estudio-v28/index.ts", "utf8"), g(A, "autonomia-d4/mcp/central-fila.ts"), g("9c1c9fed12ad5cd3da9e955df64e080589a458a0", "joana-estudio-d4/mcp/joana-estudio.ts"), g(B, "protocolo/joana-integral/v18/mcp-estudio-v26/busca-memoria.ts"), g(B, "protocolo/joana-integral/v17/mcp-estudio-v22/joana-continuidade.ts")]) {
    const p = [...s.matchAll(/\breg\("(\w+)"/g)]; p.forEach((m, i) => { if (/,\s*true\);/.test(s.slice(m.index, p[i + 1]?.index))) E.add(m[1]); }); }
  assert.deepEqual([...E].sort(), [...L.ORDENS, ...L.OUTRAS_ESCRITAS].sort());
});
test("MC-03 ferramenta: nome, parâmetros, chama só public.joana_operacional com p, e a resposta passa pela projeção", async () => {
  const ch = new Proxy(function () {}, { get: (_, k) => (k === "then" ? undefined : () => ch), apply: () => ch }), regs = [], rpcs = [], C = "JO2~12~34~~~~~0~~~~0";
  O.registrarOperacional((n, d, s, f) => regs.push({ n, d, s, f }), ch, async (fn, a) => (rpcs.push([fn, a]), { v: "JOANA-OPERACIONAL/2", cursor: C, extra: "x", como_usar: "sujo" }), (v) => (v === "sujo" ? "limpo" : v));
  assert.equal(regs.length, 1); assert.equal(regs[0].n, "estado_operacional"); assert.deepEqual(Object.keys(regs[0].s).sort(), ["abertas_apos", "cursor", "desde", "tarefas"]);
  assert.deepEqual(await regs[0].f({}), { v: "JOANA-OPERACIONAL/2", cursor: C, como_usar: "limpo" }); await regs[0].f({ tarefas: ["TSK-20261223-PYGHAP"], cursor: C, abertas_apos: "0-9" });
  assert.deepEqual(rpcs, [["joana_operacional", { p: { tarefas: [] } }], ["joana_operacional", { p: { tarefas: ["TSK-20261223-PYGHAP"], cursor: C, abertas_apos: "0-9" } }]]); assert.match(O.DESCRICAO_OPERACIONAL, /ha_mais/);
});
test("MC-04 delta v26 → v27: só cabeçalho, VERSAO, imports fixados em 824ca80, 2 imports novos, 1 registro, o orçamento e o reenvio; o resto é a v26 no ar", () => {
  const v26 = execFileSync("git", ["-C", R, "show", "824ca80ae7a6edfecc4d3edd79648b77dbb149cc:protocolo/joana-integral/v18/mcp-estudio-v26/index.ts"], { encoding: "utf8" }).split("\n");
  const v27 = fs.readFileSync(R + "protocolo/joana-integral/v18/mcp-estudio-v27/index.ts", "utf8").split("\n"), A = new Set(v26), B = new Set(v27);
  const saiu = v26.filter((x) => !B.has(x)), entrou = v27.filter((x) => !A.has(x));
  const S = [/^import .* from "(\.\.\/\.\.\/v17|\.\/busca-memoria)/, /^const VERSAO = /, /^  if \(req\.method === "POST"\) \{$/, /^    const desde = new Date/, /^    const n = await admin\.from\("mcp_log"\)/, /^    if \(\(n\.count \|\| 0\) >= LIMITE_HORA\)/, /^        const r = await fn\(args \|\| \{\}\);$/];
  const E = [/^\/\/ (mcp-estudio v27|da Central, public\.joana_operacional|Os módulos da v26 são importados FIXADOS)/, /^import .* from "https:\/\/raw\.githubusercontent\.com\/rf-sistemas\/solutions-estudio\/824ca80ae7a6edfecc4d3edd79648b77dbb149cc\/protocolo\/joana-integral\/v1[78]\//,
    /^import \{ (registrarOperacional|lerOrcamento, orcar, jaFeita) \} from "\.\.\/\.\.\/\.\.\/\.\.\/operacional-joana\/mcp\//, /^const VERSAO = "mcp-estudio v27/, /^  if \(req\.method === "POST"\) \{   \/\/ v27/, /^const ORCAMENTO = lerOrcamento\(/, /^        const r = await jaFeita\(/, /^    const cheio = await orcar\(/, /^    if \(cheio\) return json\(/, /^  registrarOperacional\(/];
  for (const x of saiu) assert.ok(S.some((r) => r.test(x)), "saiu da v26: " + x.slice(0, 160)); for (const x of entrou) assert.ok(E.some((r) => r.test(x)), "entrou na v27: " + x.slice(0, 160));
  assert.equal(saiu.length, 10); assert.equal(entrou.length, 16); assert.equal(v27.length - v26.length, 6);
  console.log("MC-04 " + JSON.stringify({ linhas_v26: v26.length, saiu: saiu.length, entrou: entrou.length }));
});
test("MC-05 tipos: deno check dos dois módulos novos", () => {
  try { execFileSync("deno", ["check", R + "operacional-joana/mcp/limite.ts", R + "operacional-joana/mcp/operacional.ts"], { encoding: "utf8", stdio: "pipe" }); }
  catch (e) { assert.fail(String(e.stderr || e).slice(0, 800)); }
});

// CENTRAL-LIMITES/1 na rota (ORD-20261225-95RXBQEK): Edge REAL + Central REAL da bancada + painel do D6 (c7aa5bd, sem alteração). LC_MOLDE = ritmo ou conjunto.
// O que a rota informa é comparado com o que a Central FAZ (central_ciclo, acionar_checar e guarda do D3 rodando), não com números escritos aqui.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const nodeFetch = globalThis.fetch, { X, PSQL, RITMO, D6, EDGE_DIR, SQL_RO, LC_MOLDE = "ritmo" } = process.env, [cmd, ...arg] = PSQL.split(" "), require = createRequire(import.meta.url);
const P6 = D6 + "/aprovacao-visual/acompanhamento", C6 = require(P6 + "/acompanhamento-core.js"), O = require(P6 + "/operacional/estado-operacional.js"), F = require(P6 + "/operacional/exemplo-espera.js");
const { novo, abrir, emitir, ciclo, passar, prep, est, fases, saidas, D3, TSK } = await import(X + "/apoio.mjs"), D1 = "dev1-claude";
const lab = globalThis.fetch; globalThis.fetch = (u, o) => (String(u?.url ?? u).startsWith("http://127.0.0.1:") ? nodeFetch(u, o) : lab(u, o));
const { supabase, subir, fechar } = await import("./edge.mjs");
const psql = (b, q) => execFileSync(cmd, [...arg, "-d", b.db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"], { input: q, encoding: "utf8", maxBuffer: 64e6 }).trim();
const R = "/pts/v1/painel/operacional", diz = (n, o) => console.log(`# ${n} [${LC_MOLDE}] ` + JSON.stringify(o));
let S, E; before(async () => { S = await supabase("postgres"); E = await subir(EDGE_DIR, S); }); after(fechar);
const pronto = async (molde = LC_MOLDE) => { prep(); const b = await novo({ molde, janela: null }); psql(b, readFileSync(RITMO + "/ligar.sql", "utf8")); const r = await abrir(b, { [D3]: 6, [D1]: 6 }, [TSK]); assert.equal(r.status, 201, JSON.stringify(r)); S.db = b.db; S.chamadas.length = 0; S.forcar = {}; return b; };
const ler = async () => { const r = await E.pedir(R); assert.equal(r.st, 200, r.t); return r.j; }, limites = async () => (await ler()).limites;
const de = (l, a) => l.agentes.find((x) => x.agente === a), cfg = (b, k, v) => psql(b, `update pts_hml.config set valor = $j$${JSON.stringify(v)}$j$::jsonb where chave = '${k}'`), trio = (l, a) => { const x = de(l, a); return [x.prazo_sessao_min, x.retomadas_max, x.validade_min_min]; };
const pedir = (b, para, validade, n) => emitir(b, { para, tipo: para === D3 ? "auditar" : "informar", texto: `[finalidade: lc-${n}] x`, validade });
const dados = (b) => psql(b, `select md5(string_agg(t, '|' order by t)) from (${["ordens", "ordem_atividade", "eventos", "tarefas", "acionamentos_central", "janelas", "decisoes", "alertas", "config", "canais", "caixa"].map((t) => `select '${t}' || x::text t from pts_hml.${t} x`).join(" union all ")} union all select 'cron' || x::text from cron.job x union all select 'net' || last_value::text || is_called::text from net.req_seq) z`);
const catalogo = (b) => psql(b, "select md5(string_agg(p.oid::regprocedure::text || md5(p.prosrc) || coalesce(p.proacl::text, ''), '|' order by p.oid::regprocedure::text)) || (select md5(string_agg(c::text, '|' order by chave)) from pts_hml.config c) || (select md5(string_agg(j::text, '|' order by jobname)) from cron.job j) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('pts_hml', 'public')");
// o painel do D6 com uma ordem acionada há 8 min e sem recebimento, usando os limites que a rota devolveu
const painel = (l) => { const x = F.cenario(8, { fases: ["emitida", "acionada"], limites: l && { ...l, lido_em: F.iso(8), agentes: l.agentes.map((a) => (a.agente === D3 ? { ...a, agente: F.AG } : a)).filter((a, i, t) => a.agente !== F.AG || t.findIndex((y) => y.agente === F.AG) === i) } });
  return C6.montar({ agora: x.agora, central: O.juntar(x.central, x.doc, null).central, resumo: F.F.resumo(), operacional: x.doc }).desenvolvedores[0].monitor.motivo.texto; };

test("LC-01 contrato: a rota entrega os campos do contrato e só eles, do D1 e do D3, numa leitura só, e o painel do D6 prevê com eles", async () => {
  const b = await pronto(), l = await limites(); assert.deepEqual(S.chamadas.map((c) => c.fn + (c.a.op ? ":" + c.a.op : "")), ["pts_api:inicio", "pts_api:humano_por_email", "painel_operacional", "pts_api:log"]);
  assert.deepEqual(Object.keys(l).sort(), ["agentes", "ciclo", "lido_em", "v"]); assert.deepEqual(Object.keys(l.ciclo).sort(), ["acionamento_apos_s", "periodo_s"]); for (const a of l.agentes) assert.deepEqual(Object.keys(a).sort(), ["agente", "prazo_sessao_min", "retomadas_max", "validade_min_min"]);
  assert.equal(l.v, "CENTRAL-LIMITES/1"); assert.ok(Math.abs(Date.now() - Date.parse(l.lido_em)) < 60e3); assert.deepEqual(l.agentes.map((a) => a.agente), psql(b, "select agente from pts_hml.canais order by 1").split("\n"));
  const h = F.limitesHml(0); assert.deepEqual(l.ciclo, h.ciclo, "igual ao que o D6 leu no HML em 25/12"); for (const a of h.agentes) if (de(l, a.agente)) assert.deepEqual(de(l, a.agente), a);
  assert.deepEqual([trio(l, D1), trio(l, D3)], [[20, 1, 25], [45, 1, 60]]); assert.match(painel(l), /a Central aciona a mesma ordem de novo/); diz("LC-01", { ciclo: l.ciclo, D1: trio(l, D1), D3: trio(l, D3) });
});
test("LC-02 leitura dinâmica: cada configuração, agenda, guarda ou função mudada aparece na leitura seguinte, sem reinstalar nem reimplantar", async () => {
  const b = await pronto(); cfg(b, "central_prazo_sessao_min", 33); let l = await limites(); assert.deepEqual([trio(l, D1)[0], trio(l, D3)[0]], [33, 45]);
  cfg(b, "central_prazo_agente", { [D1]: { prazo_sessao_min: 12 } }); l = await limites(); assert.deepEqual([trio(l, D1)[0], trio(l, D3)[0]], [12, 33]);
  cfg(b, "central_validade_min_min", 30); l = await limites(); assert.deepEqual([trio(l, D1)[2], trio(l, D3)[2]], [30, 60]); cfg(b, "central_validade_min_min", 90); assert.equal(trio(await limites(), D3)[2], 90, "vale a maior trava");
  cfg(b, "central_validade_min_min", 25); psql(b, `update pts_hml.config set valor = valor || '{"validade_min": 75}' where chave = 'd3_despertar'`); l = await limites(); assert.deepEqual([trio(l, D1)[2], trio(l, D3)[2]], [25, 75]);
  psql(b, "alter table pts_hml.acionamentos_central disable trigger d3_despertar_guarda"); assert.equal(trio(await limites(), D3)[2], 25, "sem a guarda, só a cancela");
  psql(b, "update cron.job set schedule = '*/5 * * * *' where jobname = 'pts-hml-central'; update cron.job set schedule = '3-59/5 * * * *' where jobname = 'pts-hml-central-funcao'; update pts_hml.config set valor = '{\"folga_acionamento_s\": 11}' where chave = 'central_limites'"); assert.deepEqual((await limites()).ciclo, { periodo_s: 300, acionamento_apos_s: 191 });
  psql(b, "do $x$ begin execute replace(pg_get_functiondef('pts_hml.central_ciclo()'::regprocedure), 'reacionamentos < 1', 'reacionamentos < 2'); end $x$"); assert.equal(trio(await limites(), D1)[1], 2);
  psql(b, "delete from pts_hml.config where chave in ('central_prazo_sessao_min', 'central_validade_min_min', 'central_prazo_agente')"); l = await limites(); assert.deepEqual(trio(l, D1), [20, 2, 25], "chave ausente: o padrão que está escrito na função da Central");
  psql(b, "do $x$ begin execute replace(pg_get_functiondef('pts_hml.central_ciclo()'::regprocedure), '::text::int, 20)', '::text::int, 27)'); end $x$"); assert.equal(trio(await limites(), D1)[0], 27);
});
test("LC-03 ausente ou inválido: null só no que não dá para ler, nunca número suposto; o painel do D6 não anuncia acionamento", async () => {
  const v = {}, ANUNCIA = /aciona a mesma ordem de novo|vai acionar|aguardando a Central acionar|recuperação automática/;
  const casos = [ // nome, SQL, [D1], [D3], ciclo legível
    ["prazo em texto", `update pts_hml.config set valor = '"20"' where chave = 'central_prazo_sessao_min'`, [null, 1, 25], [null, 1, 60], true], ["prazo zero", `update pts_hml.config set valor = '0' where chave = 'central_prazo_sessao_min'`, [null, 1, 25], [null, 1, 60], true],
    ["prazo do D3 inválido", `update pts_hml.config set valor = '{"${D3}": {"prazo_sessao_min": "muito"}}' where chave = 'central_prazo_agente'`, [20, 1, 25], [null, 1, 60], true], ["validade quebrada", `update pts_hml.config set valor = '25.5' where chave = 'central_validade_min_min'`, [20, 1, null], [20 + 25, 1, null], true],
    ["validade da guarda inválida", `update pts_hml.config set valor = valor || '{"validade_min": "x"}' where chave = 'd3_despertar'`, [20, 1, 25], [45, 1, null], true], ["sem a folga", "delete from pts_hml.config where chave = 'central_limites'", [20, 1, 25], [45, 1, 60], [120, null]],
    ["ciclo sem agenda", "delete from cron.job where jobname = 'pts-hml-central'", [20, 1, 25], [45, 1, 60], [null, null]], ["duas agendas do ciclo", "select cron.schedule('outra', '* * * * *', 'select pts_hml.central_ciclo()')", [20, 1, 25], [45, 1, 60], [null, null]],
    ["agenda desligada", "alter table cron.job add active boolean default true; update cron.job set active = false where jobname = 'pts-hml-central-funcao'", [20, 1, 25], [45, 1, 60], [120, null]], ["agenda fora do comum", "update cron.job set schedule = '7 3 * * *' where jobname = 'pts-hml-central'", [20, 1, 25], [45, 1, 60], [null, null]],
    ["retomada irreconhecível", "do $x$ begin execute replace(pg_get_functiondef('pts_hml.central_ciclo()'::regprocedure), 'r.reacionamentos < 1', 'not r.reacionar and r.reacionamentos = 0'); end $x$", [20, null, 25], [45, null, 60], true],
    ["cancela sem a trava", "do $x$ begin execute replace(pg_get_functiondef('public.pts_central(text,jsonb)'::regprocedure), 'o.expira_em < now() + make_interval', 'o.expira_em <= now() + make_interval'); end $x$", [20, 1, null], [45, 1, null], true]];
  for (const [n, sql, d1, d3, ci] of casos) { const b = await pronto(); psql(b, sql); const l = await limites(); assert.deepEqual([trio(l, D1), trio(l, D3)], [d1, d3], n); if (ci !== true) assert.deepEqual([l.ciclo.periodo_s, l.ciclo.acionamento_apos_s], ci, n);
    if (d3.includes(null) || ci !== true) { assert.doesNotMatch(painel(l), ANUNCIA, n); assert.match(painel(l), /a Central não informou/, n); } v[n] = 1; }
  diz("LC-03", { casos: Object.keys(v).length });
});
test("LC-04 projeção fechada na Edge: campo a mais, texto, número fora da faixa e outro formato não passam; limites ruim não derruba o resto", async () => {
  await pronto(); const bom = await ler(), forcar = (limites) => { S.forcar.painel_operacional = { st: 200, corpo: { ...bom, limites } }; };
  forcar({ ...bom.limites, segredo: "Abacaxi", ciclo: { periodo_s: "120", acionamento_apos_s: 65, url: "https://interno.x" }, agentes: [{ agente: D1, prazo_sessao_min: 20.5, retomadas_max: 10, validade_min_min: -1, token: "Abacaxi" }, { agente: "a b", prazo_sessao_min: 1 }, { agente: D3, prazo_sessao_min: "45", retomadas_max: 1, validade_min_min: 60 }, null] });
  let r = await E.pedir(R); assert.equal(r.st, 200); assert.ok(!/Abacaxi|interno/.test(r.t)); assert.deepEqual(r.j.limites, { v: "CENTRAL-LIMITES/1", lido_em: bom.limites.lido_em, ciclo: { periodo_s: null, acionamento_apos_s: 65 }, agentes: [{ agente: D1, prazo_sessao_min: null, retomadas_max: null, validade_min_min: null }, { agente: D3, prazo_sessao_min: null, retomadas_max: 1, validade_min_min: 60 }] });
  for (const ruim of [undefined, null, "x", [], { ...bom.limites, v: "CENTRAL-LIMITES/2" }, { ...bom.limites, lido_em: "agora" }, { ...bom.limites, agentes: {} }]) { forcar(ruim); r = await E.pedir(R); assert.equal(r.st, 200); assert.equal(r.j.limites, null); assert.equal(O.valido(r.j), true); assert.deepEqual(r.j.agentes, bom.agentes); }
  assert.match(painel(null), /a Central não informou/);
});
for (const [nome, ag] of [["D1", D1], ["D3", D3]]) test(`LC-05 ${nome}: o informado é o que a Central faz — retomada no prazo e não antes, número de retomadas, e validade mínima no acionamento`, async () => {
  const b = await pronto(), [prazo, ret, val] = trio(await limites(), ag), n0 = saidas(); let r = await pedir(b, ag, 300, "a"); assert.equal(r.ac?.acionado, true, JSON.stringify(r)); assert.equal(saidas(), n0 + 1);
  for (let i = 0; i < ret; i++) { passar(b, prazo - 1); await ciclo(b); assert.equal(est(b, r.codigo), "acionada", "um minuto antes do prazo nada muda"); passar(b, 2); await ciclo(b); assert.match(fases(b, r.codigo), new RegExp("(retomada,acionamento.*){" + (i + 1) + "}$")); }
  passar(b, prazo - 1); await ciclo(b); assert.equal(est(b, r.codigo), "acionada"); passar(b, 2); await ciclo(b); assert.equal(est(b, r.codigo), "impedida"); assert.equal(saidas(), n0 + 1 + ret, "nem uma tentativa além do informado");
  for (const [min, vai] of [[val - 1, false], [val + 1, true]]) { const c = await pronto(), x = await pedir(c, ag, min, "v"); assert.equal(!!x.ac?.acionado, vai, `${min} min: ` + JSON.stringify(x)); }
  diz("LC-05 " + nome, { prazo, retomadas: ret, validade: val });
});
test("LC-06 L-2, diagnóstico (nada muda aqui): D3 com 25 a 59 min de validade na retomada não é acionado e o impedimento só vem pela parada do D3; com menos de 25, vem na hora", async () => {
  const v = {}; for (const [n, resta] of [["40 min", 40], ["20 min", 20]]) { const b = await pronto(); cfg(b, "central_validade_min_min", 5); psql(b, `update pts_hml.config set valor = valor || '{"validade_min": 5}' where chave = 'd3_despertar'`);   // só para nascer com pouca validade e assinatura íntegra
    const r = await pedir(b, D3, resta, "l2"); assert.equal(r.ac?.acionado, true, JSON.stringify(r)); cfg(b, "central_validade_min_min", 25); psql(b, `update pts_hml.config set valor = valor || '{"validade_min": 60}' where chave = 'd3_despertar'`); passar(b, 46); const n0 = saidas(), res = await ciclo(b); assert.equal(saidas(), n0);
    const motivo = res[0]?.motivo ?? ""; let min = 0; while (est(b, r.codigo) !== "impedida" && min < 90) { passar(b, 1); psql(b, "select pts_hml.central_ciclo(); select pts_hml.d3_parada_ciclo()"); min++; } v[n] = { recusa: motivo.slice(0, 90), impedimento_min_depois: min, detalhe: psql(b, `select left(a.detalhe, 70) from pts_hml.ordem_atividade a join pts_hml.ordens o on o.id = a.ordem where o.ordem_id = '${r.codigo}' and a.fase = 'impedimento'`).replace(r.codigo, "ORD-…") }; }
  const c = await pronto(), y = await pedir(c, D3, 40, "l2n"); assert.notEqual(y.ac?.acionado, true); for (let i = 0; i < 9; i++) { passar(c, 10); psql(c, "select pts_hml.central_ciclo(); select pts_hml.d3_parada_ciclo()"); }   // ordem nova: nem impedimento nem alerta em 90 min
  v["ordem nova, 40 min"] = { estado: est(c, y.codigo), fases: fases(c, y.codigo), alertas: Number(psql(c, "select count(*) from pts_hml.alertas a join pts_hml.ordens o on o.id = a.ordem where o.ordem_id = '" + y.codigo + "'")) }; assert.deepEqual(v["ordem nova, 40 min"], { estado: "pendente", fases: "emitida", alertas: 0 });
  diz("LC-06", v); assert.equal(v["20 min"].impedimento_min_depois, 0); assert.ok(v["40 min"].impedimento_min_depois >= 44 && v["40 min"].impedimento_min_depois <= 46, JSON.stringify(v)); assert.match(v["40 min"].recusa, /despertar do D3 recusado: validade insuficiente/);
});
test("LC-07 só leitura: 5 leituras não mudam dado, agenda, configuração nem chamadas de rede; e a função roda em transação somente leitura", async () => {
  const b = await pronto(); await pedir(b, D3, 300, "s"); const d0 = dados(b), n0 = saidas(); for (let i = 0; i < 5; i++) await ler(); assert.equal(dados(b), d0); assert.equal(saidas(), n0);
  assert.match(psql(b, "begin transaction read only; set local role service_role; select public.painel_operacional('{}')->'limites'->>'v'; commit"), /CENTRAL-LIMITES\/1/);
  for (const p of ["anon", "authenticated"]) assert.throws(() => psql(b, `set role ${p}; select public.painel_operacional('{}')`), /permission denied/); assert.throws(() => psql(b, "set role service_role; select pts_hml._central_limites()"), /permission denied/);
});
test("LC-08 o resto do documento é o de joana_operacional, sem diferença; volta limpa, 501 depois dela e reinstala", async () => {
  const b = await pronto(), [a, c] = psql(b, "begin isolation level repeatable read; select public.joana_operacional('{}'); select public.painel_operacional('{}') - 'limites'; commit").split("\n"); assert.deepEqual(JSON.parse(c), JSON.parse(a));
  const arq = (f) => psql(b, readFileSync(`${SQL_RO}/${f}.sql`, "utf8")), com = catalogo(b); assert.throws(() => arq("limites"), /PARAR: já instalado/); arq("limites_volta"); const sem = catalogo(b);
  if (LC_MOLDE === "ritmo") { const o = await novo({ molde: "sem_limites", janela: null }); psql(o, readFileSync(RITMO + "/ligar.sql", "utf8")); assert.equal(sem, catalogo(o), "igual a um banco que nunca teve os limites"); }
  assert.notEqual(sem, com); assert.equal((await E.pedir(R)).st, 501); assert.equal((await E.pedir("/pts/v1/painel/central?dias=7")).st, 200); arq("limites"); assert.equal(catalogo(b), com); assert.equal((await limites()).v, "CENTRAL-LIMITES/1");
  const t = arq("conferir").split("\n"); assert.ok(t.length >= 7 && !t.some((x) => x.endsWith("|f")), t.join("\n"));
});

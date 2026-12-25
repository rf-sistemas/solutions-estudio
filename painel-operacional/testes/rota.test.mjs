// A rota na Edge REAL, com a Central REAL da bancada. O consumidor é o módulo do D6 (c7aa5bd), sem alteração. Simulados: login, PostgREST, /fire e tempo.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const nodeFetch = globalThis.fetch;   // a bancada do D1 troca o fetch por um que proíbe a rede
const { X, PSQL, RITMO, D6, EDGE_DIR, V13_DIR } = process.env, [cmd, ...arg] = PSQL.split(" "), require = createRequire(import.meta.url);
const P6 = D6 + "/aprovacao-visual/acompanhamento", C = require(P6 + "/acompanhamento-core.js"), O = require(P6 + "/operacional/estado-operacional.js");
const { novo, abrir, emitir, passar, prep, D3, TSK } = await import(X + "/apoio.mjs");
const fetchLab = globalThis.fetch; globalThis.fetch = (u, o) => (String(u?.url ?? u).startsWith("http://127.0.0.1:") ? nodeFetch(u, o) : fetchLab(u, o));
const { supabase, subir, fechar, TOKENS, SERVICO } = await import("./edge.mjs");
const psql = (b, q) => execFileSync(cmd, [...arg, "-d", b.db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"], { input: q, encoding: "utf8", maxBuffer: 64e6 }).trim();
const direto = (b, q) => psql(b, "set session_replication_role = replica; " + q);   // só preparo do cenário
const R = "/pts/v1/painel/operacional", CENTRAL = "/pts/v1/painel/central?dias=7", CUR = "JO2~12~34~~~~~0~~~~0", T5 = ["AAAAAA", "BBBBBB", "CCCCCC", "DDDDDD", "EEEEEE"].map((x) => "TSK-20261225-" + x);
const q = (p) => R + "?" + Object.entries(p).filter(([, v]) => v).map(([k, v]) => k + "=" + encodeURIComponent(v)).join("&");
const nossas = (S) => S.chamadas.filter((c) => c.fn === "painel_operacional");
let S, E;
const pronto = async (molde = "ritmo") => { prep(); const b = await novo({ molde, janela: null }); psql(b, readFileSync(RITMO + "/ligar.sql", "utf8"));
  const r = await abrir(b, { [D3]: 6 }, [TSK]); assert.equal(r.status, 201, JSON.stringify(r)); S.db = b.db; S.chamadas.length = 0; S.logins = 0; S.forcar = {}; return b; };
const dados = (b) => psql(b, `select md5(string_agg(t, '|' order by t)) from (${["ordens", "ordem_atividade", "eventos", "tarefas", "acionamentos_central", "janelas", "decisoes", "alertas", "config", "canais", "caixa"].map((t) => `select '${t}' || x::text t from pts_hml.${t} x`).join(" union all ")}) z`);
before(async () => { S = await supabase("postgres"); E = await subir(EDGE_DIR, S); }); after(fechar);
const diz = (n, o) => console.log("# " + n + " " + JSON.stringify(o));

test("RO-01 operador autorizado: 200 com o documento da função, uma leitura só, pela service_role, sem cache; o painel do D6 aceita", async () => {
  const b = await pronto(); await emitir(b, { texto: "[finalidade: rota-1] audite" }); S.chamadas.length = 0; S.logins = 0;
  const r = await E.pedir(q({ tarefas: TSK })), d = JSON.parse(psql(b, `select public.painel_operacional('{"tarefas":["${TSK}"]}')`)); assert.equal(r.st, 200, r.t);
  assert.deepEqual(S.chamadas.map((c) => c.fn + (c.a.op ? ":" + c.a.op : "")), ["pts_api:inicio", "pts_api:humano_por_email", "painel_operacional", "pts_api:log"]); assert.equal(S.logins, 1);
  assert.deepEqual(nossas(S)[0], { fn: "painel_operacional", a: { p: { tarefas: [TSK] } }, papel: "service_role" });
  assert.equal(O.valido(r.j), true); assert.deepEqual(Object.keys(r.j).sort(), Object.keys(d).sort());
  for (const k of ["ordens_abertas", "ordens_abertas_resumo", "tarefas", "decisoes_pendentes", "janela"]) assert.deepEqual(r.j[k], d[k], k); assert.deepEqual(r.j.agentes.map((a) => [a.agente, a.pode_emitir_agora, a.motivo]), d.agentes.map((a) => [a.agente, a.pode_emitir_agora, a.motivo]));
  assert.equal(r.h.get("cache-control"), "no-store"); assert.equal(r.h.get("access-control-allow-origin"), "https://rf-sistemas.github.io");
  assert.equal((await E.pedir(R, { origem: "https://outro.invalid" })).h.get("access-control-allow-origin"), null);
});
test("RO-02 acesso negado: a mesma resposta de /pts/v1/painel/central em cada caso, conferida antes dos parâmetros, sem tocar na função", async () => {
  await pronto(); const v = {};
  for (const [nome, token, st] of [["sem login", null, 401], ["login inválido", "x.y.z", 401], ["chave anônima", "anon", 401], ["chave de serviço no lugar do login", SERVICO, 401], ["outro login", TOKENS.outro, 403]]) {
    const a = await E.pedir(R + "?cursor=lixo", { token }), c = await E.pedir(CENTRAL, { token }); assert.equal(a.st, st, nome); assert.deepEqual([a.st, a.j], [c.st, c.j], nome); v[nome] = a.st; }
  assert.equal(nossas(S).length, 0); for (const metodo of ["POST", "PUT", "DELETE"]) assert.equal((await E.pedir(R, { metodo, corpo: "{}" })).st, 404, metodo); assert.equal(nossas(S).length, 0);
  psql({ db: S.db }, "update public.operadores set ativo = false"); assert.equal((await E.pedir(R)).st, 403, "operador desativado"); assert.equal(nossas(S).length, 0); psql({ db: S.db }, "update public.operadores set ativo = true"); assert.equal((await E.pedir(R)).st, 200); S.chamadas.length = 0;
  psql({ db: S.db }, "update pts_hml.config set valor = '0' where chave = 'taxa_min_anonimo'"); assert.equal((await E.pedir(R)).st, 429); assert.equal(nossas(S).length, 0); diz("RO-02", v);
});
test("RO-03 parâmetros: só cursor e até 5 tarefas válidas; o resto é 400 sem ir ao banco; cursor bem escrito mas impossível é 400 da Central", async () => {
  await pronto(); const ruins = ["cursor=", "cursor=x", "cursor=" + CUR + "'", "cursor=" + CUR + "&cursor=" + CUR, "tarefas=", "tarefas=TSK-1", "tarefas=" + T5.join(",") + "," + TSK, "tarefas=" + TSK + ",", "tarefas=" + TSK + "&tarefas=" + TSK, "tarefas=" + TSK.toLowerCase(), "tarefas=" + TSK + "%27", "desde=2026-12-25T00:00:00Z", "abertas_apos=0-1", "op=x"];
  for (const p of ruins) { const r = await E.pedir(R + "?" + p); assert.equal(r.st, 400, p); assert.deepEqual(Object.keys(r.j), ["erro"]); } assert.equal(nossas(S).length, 0);
  const x = await E.pedir(q({ cursor: "JO2~9~1~5~6~1~~0~~~~0" })); assert.equal(x.st, 400); assert.equal(nossas(S).length, 1); assert.ok(!/partes que não combinam/.test(x.t));
  assert.equal((await E.pedir(q({ tarefas: T5.join(",") }))).st, 200); assert.deepEqual(nossas(S).at(-1).a.p.tarefas, T5); await E.pedir(q({ tarefas: [TSK, TSK].join(",") })); assert.deepEqual(nossas(S).at(-1).a.p.tarefas, [TSK]);
  diz("RO-03", { recusados: ruins.length });
});
const completa = (b) => JSON.parse(psql(b, `select jsonb_build_object('alertas', '[]'::jsonb, 'canais', (select jsonb_agg(jsonb_build_object('agente', agente, 'tipo', tipo, 'ativo', ativo)) from pts_hml.canais),
  'ordens', coalesce((select jsonb_agg(jsonb_build_object('codigo', o.ordem_id, 'para', o.para, 'tipo', o.tipo, 'estado', o.estado, 'tarefa', o.tarefa, 'criada_em', o.criada_em, 'texto', '',
    'atividade', (select coalesce(jsonb_agg(jsonb_build_object('fase', a.fase, 'em', date_trunc('second', a.em), 'por', a.por, 'detalhe', a.detalhe) order by a.id), '[]') from pts_hml.ordem_atividade a where a.ordem = o.id))) from pts_hml.ordens o where o.tipo <> 'controle'), '[]'))`));
const d3 = (central, op, agora = op.lido_em) => C.montar({ agora, central, operacional: op, resumo: { agentes: [], tarefas: [], decisoes: [] } }).desenvolvedores.find((d) => d.apelido === "D3");
const ordem = (n, estado, idade) => `insert into pts_hml.ordens (codigo, ordem_id, para, tarefa, tipo, texto, origem, humano, selo, estado, criada_em, expira_em) values ('L${n}', 'ORD-20261201-${String(n).padStart(8, "0")}', '${D3}', '${TSK}', 'auditar', '[finalidade: lote-${n}] x', 'joana_mcp', 'joana', 's', '${estado}', now() - interval '${idade}', now() - interval '1 hour');`;
test("RO-04 páginas e dados antigos pela rota: 155 fases, 60 abertas com até 100 h e uma resposta perdida; o painel do D6 termina igual ao banco", async () => {
  const b = await pronto(); let s = ""; for (let n = 1; n <= 60; n++) s += ordem(n, "impedida", (100 - n) + " hours"); for (let n = 61; n <= 91; n++) s += ordem(n, "em_execucao", "3 hours"); direto(b, s);
  const ler = async (p) => { const r = await E.pedir(q(p)); assert.equal(r.st, 200, r.t); return r.j; };
  let central = completa(b), op = await ler({}), ant = op, cursor = op.cursor; central = O.juntar(central, op, null).central; assert.equal(op.ordens_abertas_resumo.total, 91); assert.equal(op.ordens_abertas_resumo.ha_mais, true);
  s = "begin;"; for (let n = 61; n <= 91; n++) { for (const f of ["recebida", "sessao_iniciada", "execucao", "impedimento", "conclusao"]) s += `insert into pts_hml.ordem_atividade (ordem, agente, fase, por) select id, para, '${f}', 'd3-hml' from pts_hml.ordens where codigo = 'L${n}';`; s += `update pts_hml.ordens set estado = 'concluida' where codigo = 'L${n}';`; } direto(b, s + "commit;");
  const perdida = await ler({ cursor }); let paginas = 0; const rever = [], ids = [];
  do { op = await ler({ cursor, tarefas: O.tarefasImpedidas(central).join(",") }); if (!paginas) assert.deepEqual(op.novidades, perdida.novidades, "o cursor antigo repete a mesma página"); ids.push(...op.novidades.fases.map((f) => f.id));
    const j = O.juntar(central, op, ant, cursor); rever.push(...j.rever); central = j.central; cursor = op.cursor; ant = op; paginas++; } while (op.ha_mais && paginas < 20);
  assert.ok(paginas > 1 && paginas <= 4, paginas + " páginas"); assert.deepEqual(rever, []); assert.ok(new Set(ids).size >= 155);
  const resumo = (c) => c.ordens.map((o) => o.codigo + " " + o.estado + " " + o.atividade.map((a) => a.fase).sort().join(",")).sort(); assert.deepEqual(resumo(central), resumo(completa(b))); assert.equal(d3(central, op).ordens.impedidas, 60);
  diz("RO-04", { paginas, fases: new Set(ids).size, abertas_antigas: 60 });
});
test("RO-05 situação no painel do D6: impedida e vencida trava só a finalidade; documento com mais de 15 min não confirma disponibilidade; cursor de outro banco avisa e recomeça", async () => {
  const b = await pronto(), r = await emitir(b, { texto: "[finalidade: auditoria-a] audite" }); psql(b, `select pts_hml._fase(${r.id}, '${D3}', 'impedimento', 'falta acesso', null, 'd3-hml')`); direto(b, `update pts_hml.ordens set expira_em = now() - interval '1 minute' where id = ${r.id}`); passar(b, 40);
  const base = completa(b), op = (await E.pedir(q({ tarefas: O.tarefasImpedidas(base).join(",") }))).j, central = O.juntar(base, op, null).central, d = d3(central, op), f = d.impedimentos[0].fatos;
  assert.equal(d.monitor.situacao.chave, "disponivel"); assert.deepEqual([f.validade.chave, f.impedimento.chave, f.acionamento.chave, f.acionamento.outraFinalidade], ["vencida", "aberto", "ocupada", true]);
  assert.notEqual(d3(central, op, new Date(Date.parse(op.lido_em) + 20 * 60e3).toISOString()).monitor.situacao.chave, "disponivel", "leitura antiga");
  const fut = await E.pedir(q({ cursor: "JO2~999999999~34~~~~~0~~~~0" })); assert.equal(fut.st, 200); assert.ok(fut.j.continuidade.avisos.some((a) => a.tipo === "cursor_futuro")); assert.ok(O.juntar(base, fut.j, op, "x").rever.some((m) => /recomeçou/.test(m)));
});
test("RO-06 nada exposto: texto da ordem, segredo, e-mail e endereço não saem; mesmo que o banco devolva a mais, a rota corta; o registro de chamadas não guarda cursor nem erro do banco", async () => {
  const b = await pronto(), r = await emitir(b, { texto: "[finalidade: rota-6] TEXTO-RESERVADO-DA-ORDEM" }), SUJO = "senha: Abacaxi99 fulano@empresa-x.com.br https://interno.exemplo.com/a ghp_AbCdEf123456";
  direto(b, `insert into pts_hml.ordem_atividade (ordem, agente, fase, detalhe, por) values (${r.id}, '${D3}', 'execucao', '${SUJO}', 'd3-hml'); update pts_hml.canais set vault_token = 'TOKEN-DO-CANAL'`);
  const RE = /Abacaxi|empresa-x|interno\.exemplo|ghp_|TEXTO-RESERVADO|TOKEN-DO-CANAL|chave-de-servico|"assinatura"|"envelope"|"vault/; let x = await E.pedir(q({ tarefas: TSK })); assert.equal(x.st, 200); assert.ok(!RE.test(x.t)); assert.match(x.t, /\[removido\]/);
  S.forcar.painel_operacional = { st: 200, corpo: { ...x.j, texto_ordem: "TEXTO-RESERVADO", vault_token: "TOKEN-DO-CANAL", decisoes_pendentes: [{ id: 1, detalhe: SUJO }] } }; x = await E.pedir(q({ cursor: CUR })); assert.equal(x.st, 200); assert.ok(!RE.test(x.t), "a 2ª camada corta");
  S.forcar.painel_operacional = { st: 200, corpo: { v: "OUTRO/1", segredo: "Abacaxi" } }; x = await E.pedir(R); assert.equal(x.st, 502); assert.ok(!RE.test(x.t));
  const log = psql(b, "select string_agg(l::text, ' ') from pts_hml.api_log l where rota like '%operacional%'"); assert.ok(log.includes(R)); assert.ok(!/JO2~|Abacaxi/.test(log));
});
test("RO-07 erro seguro: função ausente ou sem permissão = 501 e o resto do painel segue; banco fora = 503; erro inesperado = 500; nenhum texto do banco sai", async () => {
  const b = await pronto("sem_funcao"); let r = await E.pedir(R); assert.deepEqual([r.st, r.j], [501, { erro: "leitura operacional não instalada neste ambiente" }]); assert.equal((await E.pedir(CENTRAL)).st, 200); assert.ok(!/joana|schema|function/i.test(r.t)); assert.equal(r.h.get("cache-control"), "no-store");
  assert.equal(psql(b, "select erro from pts_hml.api_log where rota like '%operacional' order by id desc limit 1"), "operacional: PGRST202");
  const c = await pronto(); psql(c, "revoke execute on function public.painel_operacional(jsonb) from service_role"); assert.equal((await E.pedir(R)).st, 501);
  const v = {}; for (const [n, f, st] of [["tempo esgotado", { st: 500, corpo: { code: "57014", message: "SEGREDO canceling statement" } }, 503], ["sem conexão", { st: 503, corpo: { code: "PGRST001", message: "SEGREDO" } }, 503], ["conexão caiu", "queda", 503], ["regra", { corpo: { code: "P0001", message: "SEGREDO pts_hml.x" } }, 500], ["defeito", { st: 500, corpo: { code: "XX000", message: "SEGREDO" } }, 500]]) {
    S.forcar.painel_operacional = f; r = await E.pedir(R); assert.equal(r.st, st, n + " " + r.t); assert.ok(!/SEGREDO|pts_hml/.test(r.t)); v[n] = r.st; if (st === 503) assert.ok(r.h.get("retry-after")); }
  assert.ok(!/SEGREDO/.test(psql(c, "select string_agg(l::text, ' ') from pts_hml.api_log l"))); diz("RO-07", v);
});
test("RO-08 sem escrita: 10 leituras não mudam ordens, fases, eventos, tarefas, janelas, decisões, alertas, configuração nem canais", async () => {
  const b = await pronto(); await emitir(b, { texto: "[finalidade: rota-8] audite" }); const d0 = dados(b); let c = null; for (let i = 0; i < 10; i++) { const r = await E.pedir(q({ cursor: c, tarefas: TSK })); assert.equal(r.st, 200); c = r.j.cursor; } assert.equal(dados(b), d0);
});
test("RO-09 sem regressão e volta limpa: sem as linhas da rota o arquivo é a v2.13 byte a byte, e as rotas existentes respondem o mesmo nas duas", async () => {
  const novoTxt = readFileSync(EDGE_DIR + "/index.ts", "utf8"), v13 = readFileSync(V13_DIR + "/index.ts", "utf8"), PINO = "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/0011b750426117e8fdf6094fd6c98f7a53f64ac9/supabase/functions/pts-hml/";
  const tirar = novoTxt.split("\n").filter((l) => !/rotaOperacional|v2\.13\.2 \(/.test(l)); assert.equal(novoTxt.split("\n").length - tirar.length, 3); assert.equal(tirar.join("\n").replaceAll('"' + PINO, '"./').replace('"pts-hml v2.13.2"', '"pts-hml v2.13"'), v13);
  const b = await pronto(), r = await emitir(b, { texto: "[finalidade: rota-9] audite" }), A = await subir(V13_DIR, S); let n = 0;
  const pedidos = [["/saude"], [CENTRAL], ["/pts/v1/painel/resumo"], ["/pts/v1/painel/tarefas/" + TSK], ["/pts/v1/painel/central/fases/" + r.codigo], ["/pts/v1/painel/arquivo?ref=x"], ["/pts/v1/painel/nada"], ["/pts/v1/painel/central/janela", "POST", "x"], ["/pts/v1/painel/ordens", "POST", "{}"], ["/pts/v1/painel/ordens/x/retomar", "POST", "{}"], ["/pts/v1/painel/mensagens", "POST", "{}"], ["/pts/v1/decisoes/1", "POST", "{}"], ["/pts/v1/tarefas"], ["/pts/v1/tarefas", "POST", "{}"], ["/pts/v1/caixa"]];
  const limpo = (x) => x.t.replaceAll("v2.13.2", "v2.13").replace(/\d{4}-\d\d-\d\dT[\d:.]+(\+00:00|Z)/g, "HORA");
  for (const [rota, metodo, corpo] of pedidos) for (const token of [TOKENS.operador, null]) { const x = await A.pedir(rota, { token, metodo, corpo }), y = await E.pedir(rota, { token, metodo, corpo }); assert.deepEqual([y.st, limpo(y)], [x.st, limpo(x)], rota); n++; }
  assert.equal((await A.pedir(R)).st, 404, "na v2.13 a rota não existe: é o que a volta devolve, e o D6 cai nas leituras de hoje"); diz("RO-09", { respostas_iguais: n });
});

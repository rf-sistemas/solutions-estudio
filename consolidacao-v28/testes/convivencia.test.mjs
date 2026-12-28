// Os três pacotes no mesmo banco, com a função v21 pública + âncoras da v28 + encaixe do D2 + encaixe da missão. Mensagens fictícias; a 589 real não é usada.
import { test } from "node:test"; import assert from "node:assert/strict"; import { execFileSync } from "node:child_process";
const O = await import(process.env.CR + "/joana-orcamento/testes/apoio.mjs"), { L, sql, js, escrever, modelo, atender, dep, banco, gastar, passar, recuperar, chamados, entregar, sit, avisos, chatgpt, DIA } = O;
const [cmd, ...arg] = process.env.PSQL.split(" "), eq = assert.deepEqual;
const arq = (b, f) => { try { return execFileSync(cmd, [...arg, "-d", b.db, "-qtA", "-v", "ON_ERROR_STOP=1", "-f", `${process.env.LD}/cv/${f}.sql`], { encoding: "utf8", stdio: "pipe" }); } catch (e) { return "ERRO " + String(e.stderr); } }, ok = (r) => assert.ok(!r.startsWith("ERRO"), r);
/** funções, permissões, colunas, restrições, gatilhos e configuração dos quatro esquemas; a ordem física das colunas não conta */
const N = "('public', 'joana_memoria', 'estudio_joana', 'pts_hml')";
const foto = (b) => js(b, `select jsonb_build_object(
  'funcoes', (select jsonb_object_agg(p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid) || coalesce(p.proacl::text, ''))) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where p.prokind = 'f' and n.nspname in ${N}),
  'colunas', (select md5(string_agg(concat_ws('|', table_schema, table_name, column_name, data_type, column_default, is_nullable), ',' order by table_schema, table_name, column_name)) from information_schema.columns where table_schema in ${N}),
  'regras', (select md5(string_agg(conrelid::regclass || conname || pg_get_constraintdef(oid), ',' order by conrelid::regclass::text, conname)) from pg_constraint where connamespace::regnamespace::text in ${N} and conrelid <> 0),
  'gatilhos', (select md5(string_agg(tgrelid::regclass || pg_get_triggerdef(oid), ',' order by tgrelid::regclass::text, tgname)) from pg_trigger where not tgisinternal),
  'config', (select md5(string_agg(chave || valor, ',' order by chave)) from joana_memoria.config), 'config_pts', (select md5(string_agg(chave || valor, ',' order by chave)) from pts_hml.config))`);
const tsk = (b) => Number(sql(b, "select count(*) from pts_hml.tarefas")), novo = async (molde) => { const b = await banco(molde, { encaminhar: true }); b.t0 = tsk(b); return b; }, MIS = "Sua missão é entregar as partes em laboratório.";
/** missões, etapas, tarefas novas (a bancada já nasce com algumas), ordens e intenções */
const conta = (b) => js(b, `select jsonb_build_array((select count(*) from joana_memoria.missoes), (select count(*) from joana_memoria.missao_etapas), (select count(*) from pts_hml.tarefas) - ${b.t0}, (select count(*) from pts_hml.ordens), (select count(*) from joana_memoria.intencoes))`);
const esperar = async (b, p, t) => { const s = escrever(b, p, t); eq((await entregar(b, modelo("x"))).map((r) => r.motivo), ["aguardando_orcamento"]); return s; };
/** o que a função faz quando recebe a chamada de uma missão: reserva pela trava e, só se puder, registra pela porta */
const atenderMissao = async (b, c) => { const r = await L.rpcDe(b)("joana_integral_trava", { op: "reservar", p: { ...c, segredo: O.SEG } }); if (!r.pode) return r;
  return L.rpcDe(b)("joana_missao", { op: "registrar", p: { protocolo: c.protocolo, seq: c.seq, objetivo: "Entregar as partes em laboratório.", etapas: [{ titulo: "Parte um", objetivo: "Entregar a parte um em laboratório, com teste." }, { titulo: "Parte dois", objetivo: "Entregar a parte dois em laboratório, com teste." }] } }); };

test("CV-01 as seis ordens de instalação dão o mesmo banco, e as voltas (em qualquer ordem que os pacotes aceitem) devolvem a base", async () => {
  const P = ["material", "missao", "orcamento"], ordens = P.flatMap((a) => P.filter((x) => x !== a).map((x) => [a, x, P.find((y) => y !== a && y !== x)])); let ref;
  for (const o of ordens) { const b = await novo("cv_base"), f0 = foto(b); for (const p of o) ok(arq(b, p)); const f1 = foto(b); ref ??= f1; eq(f1, ref, o.join(" > ")); assert.notDeepEqual(f1.funcoes, f0.funcoes);
    for (const p of [...o].reverse()) ok(arq(b, p + "_volta")); eq(foto(b), f0, "volta de " + o.join(" > ")); } });

test("CV-02 conferidor: antes, com os três e depois da volta; não grava nada", async () => {
  const b = await novo("cv_base"), le = () => Object.fromEntries(arq(b, "conferir").trim().split("\n").map((l) => l.split("|")).map(([a, n, v]) => [a + " " + n, v])), f = foto(b); let c = le(); eq(Object.keys(c).filter((k) => k.startsWith("funcao")).length, 12); assert.ok(!Object.values(c).some((v) => /PARAR/.test(v)));
  const inst = (x) => Object.entries(x).filter(([k]) => k.startsWith("instalado")).map(([, v]) => v); eq(inst(c), ["false", "false", "false", "false"]); eq(foto(b), f);
  // os conferidores de cada pacote, com os números que a instalação vai mostrar: [D2, D2 descontado o material]
  const num = () => [/funções do D2 no lugar[^|]*\|(\d+)/.exec(arq(b, "d2_conferir"))?.[1], /funções do D2 intactas[^|]*\|(\d+)/.exec(arq(b, "material_conferir"))?.[1]], depois = ["11", "13"]; eq(num(), ["15", "15"]); assert.doesNotMatch(arq(b, "missao_conferir"), /PARAR/);
  for (const p of ["material", "missao", "orcamento"]) ok(arq(b, p)); eq(num(), depois); c = le(); eq(inst(c), ["true", "true", "true", "true"]); eq([c["chave material modo"], c["chave missao_integridade"]], ["desligado", "false"]); });

test("CV-03 S-01: missão que esperou, sem mensagem posterior, volta na virada e nasce uma vez", async () => {
  const b = await novo("cheio"), p = L.pedido(b); gastar(b); const s = await esperar(b, p, MIS); passar(b, DIA); recuperar(b); const c = chamados(b); eq(c.map((x) => x.seq), [s]); const r = await atenderMissao(b, c[0]); eq(r.status, 201); eq(conta(b).slice(0, 4), [1, 2, 1, 0]); passar(b, "3 minutes"); recuperar(b); eq(conta(b).slice(0, 4), [1, 2, 1, 0]); });

test("CV-04 S-02: desistência posterior LIDA pela nativa: a missão não volta e o aviso é o de veto", async () => {
  const b = await novo("cheio"), p = L.pedido(b); gastar(b); const s = await esperar(b, p, MIS), s2 = await esperar(b, p, "Não encaminhe isso ao D1."); passar(b, DIA); recuperar(b); const c = chamados(b); eq(c.map((x) => x.seq), [s2]); await atender(c[0], dep(b, modelo("Certo."))); passar(b, "2 minutes"); recuperar(b);
  eq([chamados(b), sit(b, p, s).estado, avisos(b, p).at(-1).tipo, conta(b)], [[], "nao_retomada", "veto", [0, 0, 0, 0, 0]]); });

test("CV-05 S-03 (C-1): desistência posterior respondida pelo ChatGPT e não lida pela nativa: sem missão, sem tarefa, nao_retomada e aviso nao_lida, com a integridade desligada e ligada", async () => {
  for (const liga of [false, true]) { const b = await novo("cheio"); if (liga) sql(b, "update joana_memoria.config set valor = 'true' where chave = 'missao_integridade'"); const p = L.pedido(b); gastar(b); const s = await esperar(b, p, MIS), s2 = await esperar(b, p, "Desisto dessa missão."); chatgpt(b, p, s2, "Entendido."); passar(b, DIA); recuperar(b);
    for (const c of chamados(b)) await atenderMissao(b, c); eq(conta(b), [0, 0, 0, 0, 0]); eq([sit(b, p, s).estado, avisos(b, p).at(-1).tipo], ["nao_retomada", "nao_lida"]); eq((await atenderMissao(b, { protocolo: p, seq: s })).motivo, "nao_retomada"); eq(conta(b), [0, 0, 0, 0, 0]); for (let k = 0; k < 3; k++) { passar(b, "3 minutes"); recuperar(b); } eq(chamados(b), []); } });

test("CV-06 S-04: com a mesma mensagem não lida, pedido comum ao D1 não volta e pergunta simples volta", async () => {
  for (const [t, volta] of [[L.PEDIDO, false], ["Qual é o andamento da tela de demandas?", true]]) { const b = await novo("cheio"), p = L.pedido(b); gastar(b); const s = await esperar(b, p, t), s2 = await esperar(b, p, "Pensando melhor, deixa para lá."); chatgpt(b, p, s2); passar(b, DIA); recuperar(b); eq(chamados(b).map((x) => x.seq), volta ? [s] : [], t); eq(conta(b), [0, 0, 0, 0, 0]); } });

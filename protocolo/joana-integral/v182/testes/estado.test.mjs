// joana_integral_estado (v1.8.2) sobre a Central REAL da bancada: identidade e projeto do pedido, ordem/fase reais, memória pendente rotulada.
import { test } from "node:test"; import assert from "node:assert/strict"; import { execFileSync } from "node:child_process";
const { X, PSQL, SQLD } = process.env, [cmd, ...arg] = PSQL.split(" ");
const { novo, abrir, emitir, passar, prep, est, TSK } = await import(X + "/apoio.mjs");
const D1 = "dev1-claude", RENATO = "a8900fbb-9838-45cd-9c27-897ccb7837fb", OUTRO = "33333333-3333-4333-8333-333333333333", U = "5791cc39-e21a-54d8-a213-77ab49cf0b4d";
const SERV = `set local request.jwt.claims = '{"role":"service_role"}';`;
const sql = (b, q, ro = false) => execFileSync(cmd, [...arg, "-d", b.db, "-qtA", "-v", "ON_ERROR_STOP=1", ...(ro ? ["-c", "set default_transaction_read_only = on"] : []), "-c", q], { encoding: "utf8" }).trim().split("\n").at(-1);
const estado = (b, prot, seq, serv = true) => JSON.parse(sql(b, `begin; ${serv ? SERV : ""} select public.joana_integral_estado('${JSON.stringify({ protocolo: prot, seq })}'::jsonb); rollback`));
const fase = (b, c, f, det = "x") => b.central("fase", { emissor: D1, codigo: c, fase: f, detalhe: det, sessao: U });
async function montar() {
  prep(); const b = await novo({ molde: "jnmolde", janela: null }); assert.equal((await abrir(b, { [D1]: 6 }, [TSK])).status, 201);
  b.run(`insert into joana_memoria.config (chave, valor) values ('renato_uid', '"${RENATO}"');
    insert into estudio_joana.pedidos (protocolo, projeto, solicitante, solicitante_nome) values ('DEM-20261222-P13X34WJ', 'teste', '${RENATO}', 'Renato'), ('DEM-20261225-OUTRO001', 'teste', '${OUTRO}', 'Fulano');
    insert into estudio_joana.eventos (protocolo, tipo, autor, texto) values ('DEM-20261222-P13X34WJ', 'mensagem_solicitante', 'solicitante', 'Joana, qual é a ordem atual do D1?'),
      ('DEM-20261222-P13X34WJ', 'resposta_joana', 'joana', 'resposta'), ('DEM-20261225-OUTRO001', 'mensagem_solicitante', 'solicitante', 'qual a ordem do D1?');
    insert into joana_memoria.itens (escopo, tipo, texto, proposto_por) values ('global', 'regra', 'PRIORIDADE OPERACIONAL (fictício): Joana coordena sem autorização intermediária', 'joana-chatgpt'),
      ('projeto:teste', 'decisao', 'pendente do projeto teste (fictício)', 'joana'), ('projeto:sol', 'decisao', 'de outro projeto (fictício)', 'joana'),
      ('global', 'regra', 'já aprovada (fictício)', 'renato'), ('global', 'regra', 'recusada (fictício)', 'joana'), ('demanda:DEM-20261225-OUTRO001', 'contexto', 'de outra demanda (fictício)', 'joana');
    insert into joana_memoria.decisoes (item, acao) values (4, 'aprovar'), (5, 'recusar');`);
  // Central: uma ordem do D1 concluída antes e a atual em execução, pelas rotas reais da bancada
  const a = await emitir(b, { para: D1, tipo: "executar", texto: "[finalidade: anterior] faça" }); for (const f of ["recebida", "sessao_iniciada", "execucao"]) await fase(b, a.codigo, f);
  await fase(b, a.codigo, "conclusao", `feito\nENTREGA: repo=rf-sistemas/solutions-estudio ramo=entrega/${a.codigo.toLowerCase()} commit=${"a".repeat(40)}`); passar(b, 11);
  const c = await emitir(b, { para: D1, tipo: "executar", texto: "[finalidade: atual] faça" }); assert.equal(c.ac?.acionado, true); for (const f of ["recebida", "sessao_iniciada", "execucao"]) await fase(b, c.codigo, f);
  return { b, anterior: a.codigo, atual: c.codigo };
}
const ids = (e) => (e.memoria_pendente || []).map((m) => m.escopo + ":" + m.texto.slice(0, 12));
test("SQ-01 titular (pedido aberto pelo Renato): ordem ATUAL do D1 com fase do agente, última concluída, janela; pendentes só do escopo e só pendentes", async () => {
  const { b, anterior, atual } = await montar(), e = estado(b, "DEM-20261222-P13X34WJ", 1);
  const d1 = e.em_curso.filter((o) => o.para === D1);
  console.log("SQ-01 " + JSON.stringify({ autorizado: e.autorizado, em_curso: d1.map((o) => [o.codigo, o.estado, o.ultima_fase?.fase, o.tarefa]), concluidas: e.ultimas_concluidas.map((o) => o.codigo), janela: e.janela?.ordem, pend: ids(e) }));
  assert.equal(e.status, 200); assert.equal(e.autorizado, true); assert.equal(e.papel, "titular");
  assert.deepEqual(d1.map((o) => [o.codigo, o.estado, o.ultima_fase?.fase]), [[atual, "em_execucao", "execucao"]]); assert.equal(d1[0].tarefa, TSK);
  assert.equal(e.ultimas_concluidas.find((o) => o.para === D1)?.codigo, anterior); assert.ok(e.janela?.ordem?.startsWith("ORD-"));
  assert.deepEqual(ids(e).sort(), ["global:PRIORIDADE O", "projeto:teste:pendente do "]);
});
test("SQ-02 outro solicitante: autorizado = false e nada da Central (nem ordem, nem janela, nem memória)", async () => {
  const { b } = await montar(), e = estado(b, "DEM-20261225-OUTRO001", 3); console.log("SQ-02 " + JSON.stringify(e).slice(0, 200));
  assert.equal(e.autorizado, false); for (const k of ["em_curso", "janela", "ultimas_concluidas", "memoria_pendente", "agentes"]) assert.equal(k in e, false, k);
});
test("SQ-03 só a função do Estúdio; mensagem que não é de quem pediu e protocolo inexistente dão 404", async () => {
  const { b } = await montar();
  assert.equal(estado(b, "DEM-20261222-P13X34WJ", 1, false).status, 403); assert.equal(estado(b, "DEM-20261222-P13X34WJ", 2).status, 404); assert.equal(estado(b, "DEM-20990101-NAOEXIST", 1).status, 404);
  assert.match(sql(b, "select coalesce(array_to_string(proacl, ','), '') from pg_proc where oid = 'public.joana_integral_estado(jsonb)'::regprocedure"), /^[^,]*postgres=X\/postgres,service_role=X\/postgres$/);
});
test("SQ-04 só leitura: roda com a transação somente leitura e não muda nada", async () => {
  const { b } = await montar(), antes = sql(b, "select count(*) from pts_hml.ordem_atividade");
  const e = JSON.parse(execFileSync(cmd, [...arg, "-d", b.db, "-qtA", "-v", "ON_ERROR_STOP=1", "-c", `begin read only; ${SERV} select public.joana_integral_estado('{"protocolo":"DEM-20261222-P13X34WJ","seq":1}'::jsonb); commit`], { encoding: "utf8" }).trim().split("\n").filter((l) => l.startsWith("{"))[0]);
  assert.equal(e.autorizado, true); assert.equal(sql(b, "select count(*) from pts_hml.ordem_atividade"), antes);
});
// ---- r2 (ORD-20261225-A6992TN3): contraprovas de M-1 e M-2. As ordens de volume entram direto na tabela (gatilhos desligados só nesta carga), copiando as colunas de uma ordem real
const carga = (b, { n, prefixo, horas, expira, estado = "pendente", para = D1 }) => b.run(`set session_replication_role = replica; do $c$ declare o pts_hml.ordens; i int; begin
  select * into o from pts_hml.ordens where tipo <> 'controle' order by id limit 1;
  for i in 1..${n} loop o.id := nextval(pg_get_serial_sequence('pts_hml.ordens', 'id')); o.ordem_id := 'ORD-20261201-${prefixo}' || lpad(i::text, 4, '0'); o.codigo := o.ordem_id; o.estado := '${estado}'; o.para := '${para}';
    o.criada_em := now() - interval '${horas} hours' + i * interval '1 second'; o.expira_em := ${expira}; insert into pts_hml.ordens select o.*; end loop; end $c$`);
const pagina = (b) => JSON.parse(sql(b, `begin; ${SERV} select public.joana_operacional('{}'::jsonb)->'ordens_abertas'; rollback`)).map((o) => o.codigo);
const { textoEstado } = await import(new URL("../funcao/nucleo.mjs", import.meta.url));
for (const [nome, expAntiga, expNova] of [["antigas sem prazo, recente vigente", "null", "now() + interval '3 hours'"], ["antigas vencidas, recente também vencida", "now() - interval '50 hours'", "now() - interval '1 hour'"]])
  test("SQ-06 M-1, 45 abertas antigas na frente (" + nome + "): a recente aparece e o total confere", async () => {
    const { b } = await montar(); carga(b, { n: 45, prefixo: "ANTG", horas: 90, expira: expAntiga }); carga(b, { n: 1, prefixo: "NOVA", horas: 2, expira: expNova });
    const nova = "ORD-20261201-NOVA0001"; assert.ok(!pagina(b).includes(nova), "a condição do defeito precisa existir: a 1ª página da porta não traz a recente");
    const e = estado(b, "DEM-20261222-P13X34WJ", 1), t = textoEstado(e); console.log("SQ-06 " + JSON.stringify({ recentes: e.abertas_recentes.map((o) => [o.codigo, o.vencida]), total: e.abertas_recentes_total, antigas: e.abertas_antigas }));
    assert.deepEqual(e.abertas_recentes.map((o) => o.codigo), [nova]); assert.equal(e.abertas_recentes_total, 1); assert.equal(e.abertas_antigas, 45);
    assert.ok(t.includes("- aberta " + nova)); assert.doesNotMatch(t, /INCOMPLETA/); assert.equal("texto" in e.abertas_recentes[0], false);
  });
test("SQ-07 M-1, mais recentes do que o limite (60 vencidas + 3 vigentes): 40 itens, vigentes primeiro, total 63 e o texto avisa o corte", async () => {
  const { b } = await montar(); carga(b, { n: 3, prefixo: "VIGE", horas: 40, expira: "now() + interval '3 hours'" }); carga(b, { n: 60, prefixo: "VENC", horas: 5, expira: "now() - interval '1 hour'", estado: "impedida" });
  const e = estado(b, "DEM-20261222-P13X34WJ", 1), t = textoEstado(e), c = e.abertas_recentes.map((o) => o.codigo); console.log("SQ-07 " + JSON.stringify({ itens: c.length, total: e.abertas_recentes_total, vigentes: e.abertas_recentes_vigentes, primeiras: c.slice(0, 4) }));
  assert.equal(c.length, 40); assert.deepEqual(c.slice(0, 4), ["ORD-20261201-VIGE0003", "ORD-20261201-VIGE0002", "ORD-20261201-VIGE0001", "ORD-20261201-VENC0060"]);
  assert.deepEqual([e.abertas_recentes_total, e.abertas_recentes_vigentes], [63, 3]); assert.match(t, /LISTA DE ABERTAS INCOMPLETA: 8 de 63 .*, 3 delas não vencidas/);
});
test("SQ-08 M-2, a mesma ordem em execução antes e depois do vencimento: a fase não muda, a validade sim", async () => {
  const { b, atual } = await montar(), le = () => { const e = estado(b, "DEM-20261222-P13X34WJ", 1); return [e.em_curso.find((o) => o.codigo === atual), textoEstado(e)]; };
  const [v, tv] = le(); assert.equal(v.vencida, false); assert.ok(v.expira_em); assert.match(tv, new RegExp(`ORDEM ATUAL ${atual} · estado em_execucao .*válida até`));
  b.run(`set session_replication_role = replica; update pts_hml.ordens set expira_em = now() - interval '10 minutes' where ordem_id = '${atual}'`);
  const [x, tx] = le(); console.log("SQ-08 " + JSON.stringify([v.vencida, x.vencida, x.estado, x.ultima_fase.fase])); assert.equal(x.vencida, true); assert.deepEqual([x.estado, x.ultima_fase], [v.estado, v.ultima_fase]);
  assert.match(tx, new RegExp(`ORDEM VENCIDA ${atual} \\(venceu em .*fase real registrada: estado em_execucao · última fase execucao`)); assert.doesNotMatch(tx, /ORDEM ATUAL/);
});
test("SQ-09 com volume e ordem vencida, o não titular continua sem nada da Central", async () => {
  const { b } = await montar(); carga(b, { n: 45, prefixo: "ANTG", horas: 90, expira: "null" }); carga(b, { n: 5, prefixo: "NOVA", horas: 2, expira: "null" });
  const e = estado(b, "DEM-20261225-OUTRO001", 3); assert.deepEqual(Object.keys(e).sort(), ["autorizado", "lido_em", "motivo", "papel", "status"]); assert.doesNotMatch(JSON.stringify(e) + textoEstado(e), /ORD-/);
});
test("SQ-05 volta: tira a função; reinstalar por cima é recusado", async () => {
  const { b } = await montar(), ap = (f) => execFileSync(cmd, [...arg, "-d", b.db, "-q", "-v", "ON_ERROR_STOP=1", "-f", `${SQLD}/${f}`], { stdio: "pipe" });
  assert.throws(() => ap("joana_integral_v1_8_2_estado.sql")); ap("joana_integral_v1_8_2_estado_volta.sql");
  assert.equal(sql(b, "select to_regprocedure('public.joana_integral_estado(jsonb)') is null"), "t");
});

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
test("SQ-05 volta: tira a função; reinstalar por cima é recusado", async () => {
  const { b } = await montar(), ap = (f) => execFileSync(cmd, [...arg, "-d", b.db, "-q", "-v", "ON_ERROR_STOP=1", "-f", `${SQLD}/${f}`], { stdio: "pipe" });
  assert.throws(() => ap("joana_integral_v1_8_2_estado.sql")); ap("joana_integral_v1_8_2_estado_volta.sql");
  assert.equal(sql(b, "select to_regprocedure('public.joana_integral_estado(jsonb)') is null"), "t");
});

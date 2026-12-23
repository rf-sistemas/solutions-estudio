// Banco: permissão, projeção, contrato e convivência com o v0.3. Roda por rodar.sh (PG16 descartável).
import test, { after } from "node:test"; import assert from "node:assert/strict"; import { abrir, PESSOAS } from "./laboratorio.mjs";
const lab = await abrir(); after(() => lab.fechar());
const ler = async (quem, p = {}) => (await lab.como(quem, "select public.avisos_imediatos($1::jsonb) r", [JSON.stringify(p)]))[0].r;
const codigos = (r) => r.avisos.map((a) => a.ordem.codigo);
const oT = await lab.ordem(), oS = await lab.ordem({ projeto: "sol", agente: "desenvolvedor-2", estado: "impedida" }), oN = await lab.ordem({ projeto: null }), oC = await lab.ordem({ tipo: "controle" });
const aT = await lab.atividade(oT), aS = await lab.atividade(oS, "impedimento"); await lab.atividade(oN); await lab.atividade(oC); await lab.atividade(await lab.ordem({ estado: "em_execucao" }), "execucao");

test("S01 cada pessoa lê só os avisos dos seus projetos", async () => {
  assert.deepEqual(codigos(await ler("ana")), [oT.codigo]); assert.deepEqual(codigos(await ler("bruno")), [oS.codigo]); assert.deepEqual(codigos(await ler("caio")), []);
});
test("S02 pedir pelo número não fura a permissão", async () => assert.deepEqual(codigos(await ler("ana", { atividades: [aT, aS] })), [oT.codigo]));
test("S03 sem login e quem não é operador: recusado", async () => { for (const q of [null, "fora"]) await assert.rejects(ler(q), { code: "42501" }); });
test("S04 ordem sem tarefa, ordem de controle e outras fases não viram aviso", async () => {
  const todos = [...codigos(await ler("ana")), ...codigos(await ler("bruno"))]; assert.ok(!todos.includes(oN.codigo) && !todos.includes(oC.codigo)); assert.equal(todos.length, 2); });
test("S05 forma do contrato, estados separados e nenhum texto do agente", async () => {
  const r = await ler("ana"), a = r.avisos[0]; assert.equal(r.formato, "AVISO-IMEDIATO/1"); assert.equal(r.mais, false); assert.ok(Date.parse(r.lido_em));
  assert.deepEqual(Object.keys(a).sort(), ["agente", "atividade", "em", "fase", "ordem", "projeto", "tarefa"]);
  assert.equal(a.ordem.estado, "concluida"); assert.equal(a.tarefa.estado_pts, "atribuida"); assert.ok(!JSON.stringify(r).includes("SEGREDO")); });
test("S06 fila v0.3: a pessoa lê só a sua linha e só atividade e fase; anon, nada; ninguém grava", async () => {
  assert.deepEqual(await lab.como("ana", "select atividade::int, fase from prova_eventos.dev_fila"), [{ atividade: aT, fase: "conclusao" }]);
  assert.deepEqual(await lab.como("caio", "select atividade from prova_eventos.dev_fila"), []);
  for (const q of ["select ordem_codigo from prova_eventos.dev_fila", "select obs from prova_eventos.dev_fila", "select * from prova_eventos.envios", "update prova_eventos.dev_fila set fase = 'conclusao'", "delete from prova_eventos.dev_fila"]) await assert.rejects(lab.como("ana", q), { code: "42501" }, q);
  await assert.rejects(lab.como(null, "select atividade from prova_eventos.dev_fila"), { code: "42501" }); });
test("S07 pedido malformado é recusado", async () => { for (const p of [{ atividades: "1" }, { atividades: ["1;drop"] }, { atividades: [-1] }, { atividades: Array(101).fill(1) }]) await assert.rejects(ler("ana", p), { code: "22023" }); });
test("S08 permissão retirada: some na leitura seguinte, na leitura por número e no sinal", async () => {
  await lab.sql("update estudio_joana.acessos set revogado_em = now() where pessoa = $1", [PESSOAS.ana]);
  try { assert.deepEqual(codigos(await ler("ana")), []); assert.deepEqual(codigos(await ler("ana", { atividades: [aT] })), []); assert.deepEqual(await lab.como("ana", "select atividade from prova_eventos.dev_fila"), []); }
  finally { await lab.sql("update estudio_joana.acessos set revogado_em = null where pessoa = $1", [PESSOAS.ana]); } });
test("S09 mais de 24 h não volta; acima de 100 avisa que há mais", async () => {
  const o = await lab.ordem(); await lab.semear([["insert into pts_hml.ordem_atividade (ordem, agente, fase, por, em) values ($1, 'dev1-claude', 'conclusao', 'x', now() - interval '25 hours')", [o.id]]]);
  assert.ok(!codigos(await ler("ana")).includes(o.codigo));
  const c = await lab.db.connect(); try { await c.query("begin"); await c.query("set local session_replication_role = replica"); await c.query("insert into pts_hml.ordem_atividade (ordem, agente, fase, por) select $1, 'dev1-claude', 'impedimento', 'x' from generate_series(1, 101)", [oT.id]);
    await c.query("select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify({ role: "authenticated", email: "ana@ficticio.test" }), PESSOAS.ana]);
    const r = (await c.query("select public.avisos_imediatos() r")).rows[0].r; assert.equal(r.avisos.length, 100); assert.equal(r.mais, true); } finally { await c.query("rollback"); c.release(); } });
test("S10 v0.3 continua inteiro com a RLS: gatilho, ciclo e recuperação", async () => {
  const id = await lab.atividade(await lab.ordem()); assert.equal((await lab.sql("select origem from prova_eventos.dev_fila where atividade = $1", [id]))[0].origem, "gatilho");
  await lab.sql("delete from prova_eventos.dev_fila where atividade = $1", [id]); await lab.sql("select public.prova_eventos_ciclo()");
  assert.equal((await lab.sql("select origem from prova_eventos.dev_fila where atividade = $1", [id]))[0].origem, "recuperacao"); });
test("S11 a leitura não depende da fila: com o gatilho do v0.3 desligado, o aviso existe", async () => {
  await lab.sql("alter table pts_hml.ordem_atividade disable trigger despertar_joana");
  try { const o = await lab.ordem(); await lab.atividade(o); assert.ok(codigos(await ler("ana")).includes(o.codigo)); } finally { await lab.sql("alter table pts_hml.ordem_atividade enable trigger despertar_joana"); } });

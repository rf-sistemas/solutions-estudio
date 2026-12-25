// D7 · troca de janela, recuperação sem despachante e avisos da vigia. Rodar: bash adaptadores-d4-d8/testes/continuidade.sh [filtro]
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import { execFileSync } from "node:child_process"; import { novo as montar, D, T, CODIGO } from "./lab.mjs";
const J = JSON.stringify, eq = assert.equal, PARTES = Number(process.env.D7_PARTES ?? 1), PARTE = Number(process.env.D7_PARTE ?? 0); let nc = 0;
const caso = (nome, f) => nc++ % PARTES === PARTE && test(nome, { timeout: 170_000 }, async (t) => { const fim = []; t.after(async () => { for (const x of fim.reverse()) await x(); });
  await f(async (o) => { const l = await montar(fim, o), sql = (n) => l.psql(fs.readFileSync(`adaptadores-d4-d8/operacao/${n}.sql`, "utf8")); l.sql = sql; await sql("vigia");
    l.ligar = () => l.psql(`insert into pts_hml.config (chave, valor) values ('d7_vigia','{"ligado": true, "cota_hora": 60}')`); l.vigia = async () => JSON.parse(await l.psql("select pts_hml.d7_vigia()")); l.sit = async () => JSON.parse(await l.psql("select pts_hml.d7_situacao()"));
    l.fechar = () => l.rpc("pts_central_janela", "encerrar", { motivo: "troca diária" }); l.avisos = async () => (await l.psql("select string_agg(chave, ',' order by id) from pts_hml.alertas where chave like 'd7:%'")).split(",").filter(Boolean);
    l.checar = (c) => l.psql(`select public.pts_central('acionar_checar', jsonb_build_object('id', id, 'reacionamento', true)) from pts_hml.ordens where ordem_id='${c}'`).then(JSON.parse);
    l.reac = (c) => l.run(`select reacionar from pts_hml.ordens where ordem_id='${c}'`); return l; }); });

caso("CO-01 troca de janela com sessão trabalhando: ela sinaliza e conclui no intervalo, uma vez, e a ordem seguinte sai na janela nova", async (novo) => {
  const l = await novo(), a = await l.partida(6), r = await a.receber(); eq(r.saida, 0, J(r)); await a.sinal("metade"); eq((await l.sit()).pode_trocar_janela, true, "sessão recebida não impede a troca");
  eq((await l.abrirJanela()).status, 409, "duas janelas abertas não existem"); eq((await l.fechar()).status, 200);
  eq((await a.sinal("ainda trabalhando")).saida, 0); a.trabalhar(r.ramo); eq((await a.concluir("feito")).saida, 0); eq(await l.estado(a.codigo), "concluida"); eq(await l.conta("prova_eventos.dev_fila where fase='conclusao'"), 1);
  await l.passar(15); await l.demanda("N2", 2, "visual"); eq((await l.rodar()).acionadas.length, 0, "sem janela nada é acionado"); const j = await l.abrirJanela(); eq(j.status, 201, J(j)); eq((await l.rodar()).acionadas.length, 1); eq((await l.sessao(6, l.ultimo(6)).receber()).saida, 0); });

caso("CO-02 ordem acionada e ainda não recebida na hora da troca: a situação manda esperar; se trocar, ela recebe na janela nova, uma vez", async (novo) => {
  const l = await novo(), a = await l.partida(6), s = await l.sit(); eq(s.pode_trocar_janela, false); assert.deepEqual(s.esperar_antes_de_trocar, [a.codigo]); await l.fechar();
  const x = await a.receber(); eq(x.saida, 3, J(x)); eq(await l.estado(a.codigo), "acionada"); eq((await l.abrirJanela()).status, 201); const y = await l.sessao(6, a.codigo).receber(); eq(y.saida, 0, J(y)); eq((await l.fases(a.codigo)).filter((f) => f === "recebida").length, 1); });

caso("CO-03 queda durante a troca: a retomada espera a janela nova em vez de virar impedimento, e volta do ponto salvo", async (novo) => {
  const l = await novo(), a = await l.partida(8); await a.receber(); await a.sinal("metade", { etapa: "metade" }); await l.ligar(); await l.fechar(); await l.passar(31);
  eq((await l.vigia()).retomadas_liberadas, 0); eq(await l.reac(a.codigo), "f"); eq(await l.estado(a.codigo), "pendente"); eq((await l.sit()).esperando_retomada, 1);
  await l.abrirJanela(); eq((await l.vigia()).retomadas_liberadas, 1); eq(await l.reac(a.codigo), "t"); eq((await l.vigia()).retomadas_liberadas, 0, "não libera duas vezes"); const c = await l.checar(a.codigo); eq(c.acionar, true, J(c)); eq(await l.reac(a.codigo), "f");
  const b = l.sessao(8, a.codigo), r = await b.receber(); eq(r.saida, 0, J(r)); assert.deepEqual(r.retomar_de, { etapa: "metade" }); eq((await a.sinal("voltei")).saida, 3, "a sessão antiga perdeu o direito"); b.trabalhar(r.ramo); eq((await b.concluir("feito")).saida, 0); eq((await l.fases(a.codigo)).filter((f) => f === "conclusao").length, 1); });

caso("CO-04 contraprova do CO-03: liberar a retomada sem janela, como a Central faria, vira impedimento", async (novo) => {
  const l = await novo(), a = await l.partida(8); await a.receber(); await l.fechar(); await l.passar(31); await l.ac("vigiar"); await l.run(`update pts_hml.ordens set reacionar=true where ordem_id='${a.codigo}'`); eq((await l.checar(a.codigo)).acionar, false); eq(await l.estado(a.codigo), "impedida"); });

caso("CO-05 madrugada sem despachante: primeira queda é retomada sozinha; a segunda vira impedimento e acorda a Joana; desligada, a vigia não faz nada", async (novo) => {
  const l = await novo(), a = await l.partida(6); await a.receber(); await l.passar(31); assert.deepEqual(await l.vigia(), { ligada: false }); eq(await l.estado(a.codigo), "recebida"); await l.ligar();
  const v = await l.vigia(); eq(v.recuperacao.voltaram_a_fila, 1, J(v)); eq(v.retomadas_liberadas, 1); eq((await l.checar(a.codigo)).acionar, true); eq((await l.sessao(6, a.codigo).receber()).saida, 0); await l.passar(31);
  const w = await l.vigia(); eq(w.recuperacao.impedidas, 1, J(w)); eq(await l.estado(a.codigo), "impedida"); eq(await l.run("select fase from prova_eventos.dev_fila"), "impedimento"); });

caso("CO-06 a retomada respeita bloqueio, pausa, escopo, intervalo e validade: nada disso é furado nem vira impedimento", async (novo) => {
  const l = await novo(), a = await l.partida(6); await a.receber(); await l.passar(31); await l.ligar(); const P = (s) => l.run(`update pts_hml.d4_ac_perfis set ${s} where agente='${D(6)}'`), sem = async (m) => { eq((await l.vigia()).retomadas_liberadas, 0, m); eq(await l.estado(a.codigo), "pendente", m); };
  await P("pausado=true, pausa_motivo='teste'"); await sem("pausa"); await P("pausado=false, pausa_motivo=null");
  const O = (s) => l.psql(`set session_replication_role=replica; update pts_hml.ordens set ${s} where ordem_id='${a.codigo}'`); await O(`expira_em = now() + interval '20 minutes'`); await sem("validade"); await O(`expira_em = now() + interval '5 hours'`);
  await O("tarefa='TSK-20261225-FORA00'"); await sem("escopo"); await O(`tarefa='${T(1)}'`); await l.psql(`update pts_hml.canais set intervalo_min=60 where agente='${D(6)}'`); await sem("intervalo"); await l.psql(`update pts_hml.canais set intervalo_min=10 where agente='${D(6)}'`); eq((await l.vigia()).retomadas_liberadas, 1); });

caso("CO-07 avisos saem uma vez por fato: janela a 60 e 30 min, sem janela, credencial, aviso sem tratamento e cota do conector", async (novo) => {
  const l = await novo({ ativos: [6] }), base = Number(await l.psql("select coalesce(max(id),0) from pts_hml.alertas")); await l.psql("create table if not exists public.mcp_log (user_id uuid, ferramenta text, quando timestamptz, ok boolean)"); await l.psql("truncate public.mcp_log; update pts_hml.emissores set expira_em = null"); await l.ligar();
  const fim = (m) => l.psql(`set session_replication_role=replica; update pts_hml.janelas set fim = now() + interval '${m} minutes' where encerrada_em is null`), novos = async () => { const n = (await l.vigia()).avisos_novos; eq((await l.vigia()).avisos_novos, 0, "não repete"); return n; };
  eq(await novos(), 0); await fim(59); eq(await novos(), 1); await fim(29); eq(await novos(), 1); await fim(-9); eq(await novos(), 0); await fim(-11); eq(await novos(), 1); await l.psql(`update pts_hml.emissores set expira_em = now() + interval '6 days' where id='${D(6)}'`); eq(await novos(), 1);
  await l.psql(`update pts_hml.emissores set expira_em = now() + interval '2 days' where id='${D(6)}'`); eq(await novos(), 2, "novo prazo: 7 e 3 dias"); await l.psql(`update pts_hml.emissores set expira_em = now() - interval '1 minute' where id='${D(6)}'`); eq(await novos(), 4); assert.match((await l.avisos()).at(-1), /:0$/);
  const log = (n, f) => l.psql(`insert into public.mcp_log (user_id, ferramenta, quando, ok) select '00000000-0000-0000-0000-000000000001', '${f}', now(), true from generate_series(1,${n})`); await log(41, "pts_tarefa"); await log(90, "estado_operacional"); eq(await novos(), 0); await log(1, "pts_tarefa"); eq(await novos(), 1); await log(9, "pts_tarefa"); eq(await novos(), 1);
  await l.psql("set session_replication_role=replica; insert into prova_eventos.dev_fila (atividade, ordem, agente, fase, em, entrou_em) values (990001, 1, 'desenvolvedor-6', 'conclusao', now(), now() - interval '59 minutes'), (990002, 1, 'desenvolvedor-6', 'conclusao', now(), now() - interval '61 minutes')"); eq(await novos(), 1);
  const todos = JSON.parse(await l.psql(`select jsonb_object_agg(tipo, n) from (select tipo, count(*) n from pts_hml.alertas where id > ${base} and chave like 'd7:%' group by 1) x`)); assert.deepEqual(todos, { janela_vencendo: 2, sem_janela: 1, credencial_vencendo: 6, credencial_vencida: 1, conector_cota: 2, aviso_sem_tratamento: 1 }); eq((await l.sit()).vigia.atrasada, false); });

caso("CO-08 se a recuperação falhar, os avisos continuam e a falha é avisada", async (novo) => {
  const l = await novo({ ativos: [6] }); await l.ligar(); await l.psql(`alter function public.pts_d4_acionamento(text, jsonb) rename to pts_d4_acionamento_x`); await l.psql(`set session_replication_role=replica; update pts_hml.janelas set fim = now() + interval '50 minutes' where encerrada_em is null`);
  const v = await l.vigia(); assert.ok(v.recuperacao.erro, J(v)); const a = await l.avisos(); assert.ok(a.some((x) => x.startsWith("d7:falha:")) && a.some((x) => x.startsWith("d7:janela:")), J(a)); });

caso("CO-09 teto de 24 h corridas: pedir a cota cheia de quem já usou derruba a janela de todos; o texto feito com o saldo abre", async (novo) => {
  const l = await novo({ ativos: [6, 8] }); for (let i = 0; i < 3; i++) { const a = await l.partida(6, i + 1); await a.receber(); await a.impedir("teste de consumo"); await l.passar(15); } await l.fechar();
  const r = await l.abrirJanela({ [D(6)]: 4, [D(8)]: 4 }); eq(r.status, 409, J(r)); assert.match(r.erro, /saldo insuficiente para desenvolvedor-6/); eq(await l.conta("pts_hml.janelas where encerrada_em is null"), 0);
  const s = await l.sit(); eq(s.saldos[D(6)].saldo_24h, 3); eq(s.saldos[D(8)].saldo_24h, 6); const f = l.casa + "/sit.json", e = l.casa + "/etapa.json"; fs.writeFileSync(f, J(s)); fs.writeFileSync(e, J({ politica: {}, fora: {}, etapas: { x: { horas: 24, maximo_simultaneo: 2, exige: "-", agentes: { [D(6)]: 4, [D(8)]: 4 } } } }));
  const gera = (...m) => execFileSync(process.execPath, ["adaptadores-d4-d8/operacao/janela-texto.mjs", CODIGO + "/custodia/ordens-core.mjs", "x", T(1), e, ...m], { encoding: "utf8" }); const t = gera("--saldo=" + f); assert.match(t, /desenvolvedor-6: pede 3 em vez de 4/); assert.match(t, /JANELA\/2 desenvolvedor-6=3 desenvolvedor-8=4 \|/); assert.match(gera(), /MODELO, sem saldo lido: não assinar/);
  fs.writeFileSync(f, J({ saldos: { ...s.saldos, [D(6)]: { saldo_24h: 0 } } })); assert.match(gera("--saldo=" + f), /JANELA\/2 desenvolvedor-8=4 \|/); eq((await l.abrirJanela({ [D(6)]: 3, [D(8)]: 4 }, 24)).status, 201); });

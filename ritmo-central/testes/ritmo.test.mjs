// Ritmo da Central: o disparo REAL (central.ts, travas do D4, guardas da JANELA/2 e do piloto) num PostgreSQL descartável.
// Simulados: o /fire, o GitHub das chaves, as rotinas do D1 e do D3 e a passagem do tempo (horários recuados no banco).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
const { X, RITMO, PSQL } = process.env, [cmd, ...arg] = PSQL.split(" ");
const { novo, abrir, emitir, ciclo, passar, rotinaD3, prep, est, fases, nac, C, K, D3, TSK, centralComTravas, iso, joPem, saidas, responder } = await import(X + "/apoio.mjs");
const { resumoJanela } = await import(X + "/novo/supabase/functions/mcp-estudio-v21/janela-leitura.ts");
const D1 = "dev1-claude", PARECER = "PARECER: APROVADO (laboratório)";
const sql = (b, f, opc = "") => execFileSync(cmd, [...arg, "-d", b.db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", `${RITMO}/${f}`], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PGOPTIONS: opc } });
const falha503 = () => responder(() => new Response("fora", { status: 503 }));
// piloto ligado, delta aplicado e janela assinada
const pronto = async ({ molde = process.env.MOLDE_RITMO || "ritmo", janela = { [D3]: 6 }, ligar = true, escopo } = {}) => { prep(); const b = await novo({ molde, janela: null }); if (ligar) sql(b, "ligar.sql");
  if (janela) { const r = await abrir(b, janela, escopo ?? [TSK]); assert.equal(r.status, 201, JSON.stringify(r)); } return b; };
const aud = (b, n, mais = {}) => emitir(b, { texto: `[finalidade: auditoria-${n}] audite`, ...mais });
const exe = (b, n, mais = {}) => emitir(b, { para: D1, tipo: "executar", texto: `[finalidade: entrega-${n}] faça`, ...mais });
const concluir = async (b, r) => { const x = await rotinaD3(b, r.codigo, { conclusao: PARECER }); assert.deepEqual(x.st, [201, 201, 201, 201]); };
const linha = (cod, ramo = "entrega/" + cod.toLowerCase()) => `feito\nENTREGA: repo=rf-sistemas/solutions-estudio ramo=${ramo} commit=${"a".repeat(40)}`;
const faseD1 = (b, cod, fase, detalhe = "") => b.central("fase", { emissor: D1, codigo: cod, fase, detalhe });
const concluirD1 = async (b, r, det) => { for (const f of ["recebida", "execucao"]) await faseD1(b, r.codigo, f); assert.equal((await faseD1(b, r.codigo, "conclusao", det ?? linha(r.codigo))).status, 201); };
const retomar = (b, r) => b.d4("acionar_retomada", { id: r.id, quem: "joana" });
const mcp = async (b, ag) => resumoJanela(await b.jan("situacao"), await b.central("painel", { dias: 3 }), new Date(), { agente: ag, tarefa: TSK }).agentes[ag].decisao;
const foto = (b) => b.run(`select md5(string_agg(x, '|' order by x)) from (select pg_get_functiondef(p.oid) || coalesce(p.proacl::text, '') x from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('pts_hml','public') and p.prokind = 'f' and p.prolang in (select oid from pg_language where lanname in ('sql','plpgsql'))
  union all select pg_get_triggerdef(oid) from pg_trigger where not tgisinternal union all select chave || valor::text from pts_hml.config union all select c::text from pts_hml.canais c) t`);

test("RC-01 defeito de hoje: com 6 por janela, a 2ª ordem do D3 espera 30 min mesmo com a 1ª concluída", async () => {
  const b = await pronto({ molde: "molde", ligar: false, janela: null }); assert.equal((await abrir(b, { [D3]: 6 }, [TSK])).status, 422, "e a política só deixa assinar 2");
  await abrir(b, { [D3]: 2 }, [TSK]); await concluir(b, await aud(b, 1)); const y = await aud(b, 2); assert.equal(y.adiada, true); assert.equal(saidas(), 1);
  assert.match(JSON.stringify((await mcp(b, D3)).motivos), /intervalo/); passar(b, 31); assert.equal((await retomar(b, y)).acionar, true);
});
test("RC-02 só configuração não basta: intervalo zero no canal reaciona logo depois de uma falha, sem espera", async () => {
  const b = await pronto({ molde: "molde", ligar: false, janela: null }); b.run(`update pts_hml.canais set intervalo_min = 0 where agente = '${D3}'`); await abrir(b, { [D3]: 2 }, [TSK]);
  falha503(); const r = await aud(b, 1); b.run(`select pts_hml._fase(${r.id}, '${D3}', 'impedimento', 'x', null, 'central')`); prep(); assert.equal((await aud(b, 2)).ac.acionado, true, "a proteção sumiu");
});
test("RC-03 seis auditorias seguidas do D3, cada uma só depois da conclusão válida da anterior e sem espera; a 7ª não sai", async () => {
  const b = await pronto(); const ids = [];
  for (let i = 1; i <= 6; i++) { const r = await aud(b, i); assert.equal(r.ac?.acionado, true, `ordem ${i}: ${JSON.stringify(r)}`); assert.equal(saidas(), i); assert.equal(est(b, r.codigo), "acionada");
    await concluir(b, r); assert.equal((await b.d4("parecer_autenticado", { codigo: r.codigo })).autenticado, true); ids.push(r.codigo); }
  const s = await aud(b, 7); assert.equal(s.ac?.acionado ?? false, false); assert.equal(saidas(), 6); assert.equal(nac(b), 6); assert.equal(est(b, s.codigo), "impedida");
  assert.equal(b.run(`select count(distinct ordem) from pts_hml.acionamentos_central where agente = '${D3}'`), "6"); for (const c of ids) assert.equal(est(b, c), "concluida");
});
test("RC-04 agente em execução: nada sai em nenhuma fase; ao concluir, a que esperava sai na hora", async () => {
  for (const ate of [null, "recebida", "sessao_iniciada", "execucao"]) { const b = await pronto(), r = await aud(b, 1); if (ate) await rotinaD3(b, r.codigo, { ate, sessao: "s-1" });
    const y = await aud(b, 2); assert.equal(y.adiada, true); assert.equal((await retomar(b, y)).acionar, false); assert.equal(saidas(), 1); assert.equal(est(b, y.codigo), "pendente");
    if (!ate) { await concluir(b, r); assert.equal((await retomar(b, y)).acionar, true); assert.equal(nac(b), 2); } }
});
test("RC-05 estado incerto ou falha mantém os 30 min: disparo recusado, resposta perdida, impedimento, cancelamento", async () => {
  for (const caso of ["503", "rede", "impedimento", "cancelada"]) { const b = await pronto(); if (caso === "503") falha503(); if (caso === "rede") responder(() => { throw new Error("caiu"); });
    const r = await aud(b, 1); prep(); b.run(`select pts_hml._fase(${r.id}, '${D3}', '${caso === "cancelada" ? "cancelada" : "impedimento"}', 'x', null, 'd3-hml')`);
    const y = await aud(b, 2); assert.equal(y.adiada, true, caso); assert.equal(saidas(), 0); passar(b, 28); assert.match((await retomar(b, y)).motivo, /intervalo/, caso); passar(b, 3); assert.equal((await retomar(b, y)).acionar, true, caso); }
});
test("RC-06 conclusão que não prova: sem Ed25519, gravada pela central ou com o disparo falho não dispensa o intervalo", async () => {
  for (const caso of ["hmac", "central", "falhou"]) { const b = await pronto(); if (caso === "falhou") responder(() => { throw new Error("resposta perdida"); }); const r = await aud(b, 1); prep();
    if (caso === "hmac") assert.equal((await b.central("fase", { emissor: "d3-hml", codigo: r.codigo, fase: "conclusao", detalhe: PARECER })).status, 201);
    if (caso === "central") b.run(`select pts_hml._fase(${r.id}, '${D3}', 'conclusao', 'x', null, 'central')`); if (caso === "falhou") await concluir(b, r);
    assert.equal(est(b, r.codigo), "concluida"); assert.equal((await aud(b, 2)).adiada, true, caso); assert.equal(saidas(), 0); }
});
test("RC-07 reenvio: não sai antes do intervalo, sai uma vez só depois do prazo, e a ordem reenviada não libera a seguinte sem espera", async () => {
  const b = await pronto(); falha503(); const r = await aud(b, 1); prep(); assert.deepEqual(await ciclo(b), []); passar(b, 29); b.run("select 1"); assert.equal(saidas(), 0);
  passar(b, 21); assert.equal((await ciclo(b))[0].acionado, true); assert.equal(saidas(), 1); await ciclo(b); assert.equal(saidas(), 1);
  await concluir(b, r); assert.equal((await aud(b, 2)).adiada, true); assert.equal(saidas(), 1);
});
test("RC-08 reabrir logo depois da falha: o reenvio da mesma ordem respeita o intervalo", async () => {
  const b = await pronto(); falha503(); const r = await aud(b, 1); prep(); b.run(`select pts_hml._fase(${r.id}, '${D3}', 'impedimento', 'x', null, 'central')`);
  const agora = Date.now(), ord = { versao: "ORD/1", ordem_id: K.novoIdOrdem(), emissor: "joana", chave_id: "j1", classe: "reabrir", tarefa: TSK, referencia: r.codigo, texto: "reabrir", emitida_em: iso(agora), expira_em: iso(agora + 3600e3) };
  const ct = centralComTravas(b.central, b.d4), e = await ct("emitir", { ord, assinatura: await K.assinarEd25519(ord, joPem), conferida: true, origem: "joana_mcp", humano: "joana" });
  assert.equal((await C.acionar(ct, e.id_referida)).acionado, false); assert.equal(saidas(), 0);
});
test("RC-09 duplicata: mesma finalidade viva é recusada; a mesma ordem não dispara de novo, nem depois de concluída", async () => {
  const b = await pronto(), r = await aud(b, 1); assert.equal((await aud(b, 1)).status, 409); assert.equal((await C.acionar(b.central, r.id)).acionado, false); assert.equal(saidas(), 1);
  const c = await pronto(), x = await aud(c, 1); await concluir(c, x); assert.equal((await C.acionar(centralComTravas(c.central, c.d4), x.id)).acionado, false); assert.equal((await C.acionar(c.central, x.id)).acionado, false); assert.equal(saidas(), 1);
});
test("RC-10 chamadas simultâneas logo depois de uma conclusão: sai uma só, no D3 e no D1", async () => {
  const b = await pronto(); await concluir(b, await aud(b, 0)); const v = await Promise.all([1, 2, 3, 4].map((i) => aud(b, i))), n = v.filter((x) => x.ac?.acionado).length; assert.ok(n <= 1, "nunca duas (nenhuma é possível: a guarda do piloto quer ordem única)"); assert.equal(saidas(), 1 + n);
  // pior caso, com a ordem dos fatos fixada: rota do painel (sem as travas do D4); a 2ª chamada entra com a 1ª ainda sem commit
  const c = await pronto({ janela: { [D1]: 6 } }); await concluirD1(c, await exe(c, 0)); c.run("update pts_hml.config set valor = 'false' where chave = 'd1_intervalo_por_conclusao'");
  const p1 = await exe(c, 1), p2 = await exe(c, 2); assert.equal(saidas(), 1); c.run("update pts_hml.config set valor = 'true' where chave = 'd1_intervalo_por_conclusao'");
  const lado = (q) => new Promise((ok, nao) => execFile(cmd, [...arg, "-d", c.db, "-At", "-q", "-c", q], (e, o) => (e ? nao(e) : ok(o)))), checar = (o) => `select public.pts_central('acionar_checar', '{"id": ${o.id}}')`;
  const um = lado(`begin; ${checar(p1)}; select pg_sleep(1.5); commit`); for (let i = 0; i < 100 && c.run("select count(*) from pg_stat_activity where datname = current_database() and wait_event = 'PgSleep'") !== "1"; i++) await new Promise((r) => setTimeout(r, 20));
  const dois = await lado(checar(p2)); assert.match(await um, /"acionar": true/); assert.match(dois, /intervalo/); assert.equal(c.run(`select count(*) from pts_hml.acionamentos_central where agente = '${D1}'`), "2");
});
test("RC-11 D1: entrega válida libera na hora; sem linha ENTREGA, com duas ou de outra ordem, valem os 10 min; informar concluído libera", async () => {
  const b = await pronto({ janela: { [D1]: 12 } }); for (let i = 1; i <= 3; i++) { const r = await exe(b, i); assert.equal(r.ac?.acionado, true); await concluirD1(b, r); } assert.equal(saidas(), 3);
  for (const det of [() => "feito", (c) => linha(c) + "\n" + linha(c), () => linha("ORD-20261225-OUTRAORD"), (c) => linha(c).replace(/a{40}/, "abc")]) {
    const c = await pronto({ janela: { [D1]: 6 } }), r = await exe(c, 1); await concluirD1(c, r, det(r.codigo)); const y = await exe(c, 2); assert.equal(y.adiada, true, det(r.codigo)); passar(c, 11); assert.equal((await retomar(c, y)).acionar, true); }
  const d = await pronto({ janela: { [D1]: 6 } }), r = await exe(d, 1, { tipo: "informar" }); await concluirD1(d, r, "lida"); assert.equal((await exe(d, 2)).ac?.acionado, true);
});
test("RC-12 D1 sem regressão: impedimento mantém os 10 min; D3 e D1 na mesma janela não seguram um ao outro", async () => {
  const b = await pronto({ janela: { [D1]: 6, [D3]: 6 } }), r = await exe(b, 1), a = await aud(b, 1); assert.equal(r.ac.acionado && a.ac.acionado, true); await faseD1(b, r.codigo, "impedimento", "falta acesso");
  assert.equal((await exe(b, 2)).adiada, true); await concluir(b, a); assert.equal((await aud(b, 2)).ac.acionado, true); assert.equal(saidas(), 3);
});
test("RC-13 limites continuam: quantidade assinada, máximo de 6, teto de 24 h, escopo, validade e interruptor do piloto", async () => {
  const b = await pronto({ janela: null }); assert.equal((await abrir(b, { [D3]: 7 }, [TSK])).status, 422); assert.equal((await abrir(b, { [D3]: 2 }, [TSK])).status, 201);
  for (const i of [1, 2]) await concluir(b, await aud(b, i)); assert.equal((await aud(b, 3)).ac?.acionado ?? false, false); assert.equal(saidas(), 2, "vale o que foi assinado, não o máximo");
  const t = await pronto({ janela: null }); t.run(`update pts_hml.config set valor = jsonb_set(valor, '{${D3},teto_24h}', '6') where chave = 'central_politica'`);
  t.run(`set session_replication_role = replica; insert into pts_hml.acionamentos_central (ordem, agente, resultado, em) select 999, '${D3}', 'aceito', now() - interval '5 hours' from generate_series(1, 5)`);
  const ab = (q) => t.jan("abrir", { versao: "JANELA/2", ord: { ordem_id: K.novoIdOrdem() }, assinatura: {}, humano: "renato.couto", agentes: { [D3]: q }, escopo: [TSK], teto24: { [D3]: 6 }, fim: iso(Date.now() + 4 * 3600e3) });
  assert.equal((await ab(2)).status, 409); assert.equal((await ab(1)).status, 201); await concluir(t, await aud(t, 1)); assert.equal((await aud(t, 2)).ac?.acionado ?? false, false); assert.equal(saidas(), 1);
  const e = await pronto(); await concluir(e, await aud(e, 1)); assert.equal((await aud(e, 2, { tarefa: "TSK-20261224-FORAES" })).ac.acionado, false); assert.match((await aud(e, 3, { validade: 55 })).ac.motivo, /validade insuficiente/); assert.equal(saidas(), 1);
  const g = await pronto(); await concluir(g, await aud(g, 1)); g.run(`update pts_hml.config set valor = valor || '{"ativo": false}' where chave = 'd3_despertar'`); assert.match((await aud(g, 2)).ac.motivo, /interruptor d3_despertar desligado/);
});
test("RC-14 janela vigente não muda: instalar, ligar e voltar recusam com janela aberta, e a assinada com 2 continua com 2", async () => {
  const b = await pronto({ molde: "molde", ligar: false, janela: { [D3]: 2 } }), antes = foto(b); assert.throws(() => sql(b, "ritmo.sql"), /há janela aberta/); assert.equal(foto(b), antes);
  const c = await pronto({ ligar: false, janela: { [D3]: 2 } }), f = foto(c); for (const x of ["ligar.sql", "desligar.sql", "ritmo_volta.sql"]) assert.throws(() => sql(c, x), /há janela aberta/); assert.equal(foto(c), f); assert.equal((await c.jan("situacao")).aberta.agentes[D3], 2);
});
test("RC-15 instalado e desligado é igual a hoje; ligar só muda max_janela e o interruptor; desligar e voltar devolvem tudo", async () => {
  const b = await pronto({ molde: "molde", ligar: false, janela: null }), f0 = foto(b); sql(b, "ritmo.sql"); const f1 = foto(b), cfg = () => JSON.parse(b.run("select jsonb_object_agg(chave, valor) from pts_hml.config")), c1 = cfg(), canais = b.run("select string_agg(c::text, '') from pts_hml.canais c");
  assert.throws(() => sql(b, "ritmo.sql"), /já instalado/); sql(b, "ligar.sql"); const c2 = cfg(); assert.throws(() => sql(b, "ligar.sql"), /já ligado/); assert.throws(() => sql(b, "ritmo_volta.sql"), /ainda ligado/);
  assert.equal(b.run("select string_agg(c::text, '') from pts_hml.canais c"), canais, "canal, intervalo e limite iguais"); assert.equal(c2.central_politica[D3].max_janela, 6); assert.equal(c2.d1_intervalo_por_conclusao, true);
  c2.central_politica[D3].max_janela = 2; c2.d1_intervalo_por_conclusao = false; assert.deepEqual(c2, c1, "teto, custo, orçamento e D1 iguais");
  sql(b, "desligar.sql"); assert.equal(foto(b), f1); sql(b, "ritmo_volta.sql"); assert.equal(foto(b), f0);
  const d = await pronto({ ligar: false, janela: { [D3]: 2 } }); await concluir(d, await aud(d, 1)); assert.equal((await aud(d, 2)).adiada, true, "desligado = espera de hoje");
});
test("RC-16 parar na hora com a janela aberta: o interruptor devolve o intervalo e a janela segue", async () => {
  const b = await pronto(); await concluir(b, await aud(b, 1)); b.run("update pts_hml.config set valor = 'false'::jsonb where chave = 'd1_intervalo_por_conclusao'"); assert.equal((await aud(b, 2)).adiada, true); assert.equal((await b.jan("situacao")).aberta.agentes[D3], 6);
});
test("RC-17 estado inesperado: função diferente da conferida, política ou canal mudados e guarda ausente param tudo sem efeito", async () => {
  const b = await pronto({ molde: "molde", ligar: false, janela: null }); b.run("do $$ begin execute replace(pg_get_functiondef('public.pts_central(text,jsonb)'::regprocedure), 'ult > now() - make_interval(mins => c.intervalo_min)', 'ult > now() - make_interval(mins => c.intervalo_min + 0)'); end $$");
  const f = foto(b); assert.throws(() => sql(b, "ritmo.sql"), /trecho esperado/); assert.equal(foto(b), f);
  for (const [q, m] of [[`update pts_hml.canais set limite_dia = 12 where agente = '${D3}'`, /limite do canal/], [`update pts_hml.config set valor = jsonb_set(valor, '{${D3},max_janela}', '3') where chave = 'central_politica'`, /fora do esperado/],
    [`update pts_hml.config set valor = jsonb_set(valor, '{${D3},bloqueado}', 'true') where chave = 'central_politica'`, /fora do esperado/], ["drop trigger d3_despertar_guarda on pts_hml.acionamentos_central", /guarda do piloto/]]) {
    const c = await pronto({ ligar: false, janela: null }); c.run(q); const g = foto(c); assert.throws(() => sql(c, "ligar.sql"), m); assert.equal(foto(c), g); }
});
test("RC-18 central_janela do MCP acompanha: concluída diz que pode; em curso ou depois de falha diz que não", async () => {
  const b = await pronto(), r = await aud(b, 1); assert.match(JSON.stringify((await mcp(b, D3)).motivos), /intervalo/); await concluir(b, r); assert.equal((await mcp(b, D3)).pode_acionar_agora, true, JSON.stringify(await mcp(b, D3)));
  const c = await pronto(); falha503(); const x = await aud(c, 1); c.run(`select pts_hml._fase(${x.id}, '${D3}', 'impedimento', 'x', null, 'central')`); assert.match(JSON.stringify((await mcp(c, D3)).motivos), /intervalo/);
});
test("RC-19 a conferência é só leitura e aponta cada etapa", async () => {
  const b = await pronto({ molde: "molde", ligar: false, janela: null }), ler = () => { const s = sql(b, "conferir.sql", "-c default_transaction_read_only=on"); return Object.fromEntries(s.trim().split("\n").map((l) => { const c = l.split("|"); return [c[0], c.at(-1)]; })); };
  let r = ler(); for (const i of [1, 2, 3, 4, 5, 6]) assert.equal(r[i], "t", "item " + i); assert.equal(r[9], "f"); sql(b, "ritmo.sql"); r = ler(); assert.equal(r[9], "t"); assert.equal(r[6], "f"); assert.equal(r[10], "f"); sql(b, "ligar.sql"); r = ler(); assert.equal(r[10], "t");
});
test("RC-20 com a pts_central_d4 anterior ao S20 a peça instala, libera e volta igual", async () => {
  const b = await pronto({ molde: "sem_s20", ligar: false, janela: null }), f = foto(b); sql(b, "ritmo.sql"); sql(b, "ligar.sql"); await abrir(b, { [D3]: 6 }, [TSK]); for (const i of [1, 2]) { const r = await aud(b, i); assert.equal(r.ac.acionado, true); await concluir(b, r); }
  await b.jan("encerrar"); sql(b, "desligar.sql"); sql(b, "ritmo_volta.sql"); assert.equal(foto(b), f);
  const c = await pronto({ molde: "sem_s20", ligar: false, janela: null }); sql(c, "ritmo.sql"); sql(c, "ligar.sql"); await abrir(c, { [D1]: 3 }, [TSK]); const r = await exe(c, 1); await concluirD1(c, r, linha(r.codigo).replace("rf-sistemas/", "outro/")); assert.equal((await exe(c, 2)).adiada, true, "repositório de fora");
});
test("RC-21 limite conhecido, não alterado: duas ordens do D3 esperando juntas se seguram pela guarda do piloto; cancelada uma, a outra sai", async () => {
  const b = await pronto(), r = await aud(b, 1), y = await aud(b, 2), z = await aud(b, 3); await concluir(b, r); for (const o of [y, z]) await assert.rejects(retomar(b, o), /outra ordem válida do D3 aberta/); assert.equal(saidas(), 1);
  b.run(`select pts_hml._fase(${z.id}, '${D3}', 'cancelada', 'x', null, 'joana')`); assert.equal((await retomar(b, y)).acionar, true);
});
test("RC-22 sessão que pegou sozinha a ordem seguinte conta como agente ocupado, também na rota do painel", async () => {
  const b = await pronto({ janela: { [D1]: 6 } }), r = await exe(b, 1), y = await exe(b, 2); await concluirD1(b, r); await faseD1(b, y.codigo, "recebida"); const z = await exe(b, 3); assert.equal(z.adiada, true);
  assert.equal((await C.acionar(b.central, z.id)).acionado, false); assert.equal(saidas(), 1);
});

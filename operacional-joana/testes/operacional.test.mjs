// estado_operacional da Joana conferido CONTRA a Central real (bancada do ritmo pós-piloto, ad4908c). Simulados: /fire, rotinas, GitHub e tempo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
const { X, RITMO, PSQL, OP } = process.env, [cmd, ...arg] = PSQL.split(" ");
const { novo, abrir, emitir, ciclo, passar, rotinaD3, prep, est, nac, D3, TSK, saidas, responder } = await import(X + "/apoio.mjs");
const D1 = "dev1-claude", PARECER = "PARECER: APROVADO (laboratório)";
const sqlF = (b, f, dir = RITMO, opc = "") => execFileSync(cmd, [...arg, "-d", b.db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", `${dir}/${f}`], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PGOPTIONS: opc } });
const pronto = async ({ molde = "ritmo", janela = { [D3]: 6 }, ligar = true, escopo } = {}) => { prep(); const b = await novo({ molde, janela: null }); if (ligar) sqlF(b, "ligar.sql");
  if (janela) { const r = await abrir(b, janela, escopo ?? [TSK]); assert.equal(r.status, 201, JSON.stringify(r)); } return b; };
const aud = (b, n, mais = {}) => emitir(b, { texto: `[finalidade: auditoria-${n}] audite`, ...mais });
const concluir = async (b, r) => { const x = await rotinaD3(b, r.codigo, { conclusao: PARECER }); assert.deepEqual(x.st, [201, 201, 201, 201]); };
const retomar = (b, r) => b.d4("acionar_retomada", { id: r.id, quem: "joana" });
const op = (b, p = {}, opc = "") => JSON.parse(opc ? execFileSync(cmd, [...arg, "-d", b.db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-c", `select public.joana_operacional($j$${JSON.stringify(p)}$j$::jsonb)`], { encoding: "utf8", env: { ...process.env, PGOPTIONS: opc } })
  : b.run(`select public.joana_operacional($j$${JSON.stringify(p)}$j$::jsonb)`));
const ag = (r, a) => r.agentes.find((x) => x.agente === a);
const foto = (b) => b.run(`select md5(string_agg(x, '|' order by x)) from (select pg_get_functiondef(p.oid) || coalesce(p.proacl::text, '') x from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('pts_hml','public') and p.prokind = 'f'
  union all select pg_get_triggerdef(oid) from pg_trigger where not tgisinternal union all select chave || valor::text from pts_hml.config union all select c::text from pts_hml.canais c) t`);
const dados = (b) => b.run(`select md5(string_agg(t, '|' order by t)) from (select o::text t from pts_hml.ordens o union all select a::text from pts_hml.ordem_atividade a union all select e::text from pts_hml.eventos e union all select x::text from pts_hml.acionamentos_central x union all select j::text from pts_hml.janelas j) z`);
const diz = (n, o) => console.log(n + " " + JSON.stringify(o));

test("OP-01 ritmo ligado: depois de cada conclusão comprovada o estado diz 'pode emitir agora' e a Central de fato aciona; na 7ª diz 'esgotada' e a Central não aciona", async () => {
  const b = await pronto(), log = [];
  for (let i = 1; i <= 6; i++) {
    const a = ag(op(b), D3); assert.equal(a.pode_emitir_agora, true, `antes da ${i}: ${a.motivo}`); const r = await aud(b, i); assert.equal(r.ac?.acionado, true, `ordem ${i}`);
    const c = ag(op(b), D3); assert.equal(c.pode_emitir_agora, false); assert.deepEqual(c.em_curso, [r.codigo]); await concluir(b, r); log.push(ag(op(b), D3).motivo);
  }
  const f = ag(op(b), D3); assert.equal(f.pode_emitir_agora, false); assert.match(f.motivo, /janela já usada \(6 de 6\)/); const s = await aud(b, 7); assert.equal(s.ac?.acionado ?? false, false); assert.equal(saidas(), 6);
  assert.match(log[0], /conclusão comprovada/); diz("OP-01", { depois_da_conclusao: log[0], na_7a: f.motivo, saidas: saidas() });
});
test("OP-02 ritmo desligado (como o HML hoje): depois da conclusão diz 'intervalo até HH:MM' e a Central adia; vencido o intervalo diz 'pode' e a retomada aciona", async () => {
  const b = await pronto({ molde: "molde", ligar: false, janela: { [D3]: 2 } }); const r = await aud(b, 1); await concluir(b, r);
  const a = ag(op(b), D3); assert.equal(a.pode_emitir_agora, false); assert.match(a.motivo, /intervalo do canal até \d\d:\d\d/); assert.equal(op(b).ritmo_pos_piloto, "não instalado");
  const y = await aud(b, 2); assert.equal(y.adiada, true); passar(b, 31); const c = ag(op(b), D3); assert.equal(c.pode_emitir_agora, true, c.motivo); assert.equal((await retomar(b, y)).acionar, true);
  diz("OP-02", { depois_da_conclusao: a.motivo, depois_do_intervalo: c.motivo });
});
test("OP-03 falha e falta de janela: disparo recusado mantém 'intervalo' (a Central adia); sem janela diz 'sem janela aberta'", async () => {
  const b = await pronto(); responder(() => new Response("fora", { status: 503 })); const r = await aud(b, 1); prep();
  b.run(`select pts_hml._fase(${r.id}, '${D3}', 'impedimento', 'x', null, 'd3-hml')`); const a = ag(op(b), D3); assert.equal(a.pode_emitir_agora, false); assert.match(a.motivo, /intervalo/);
  assert.equal((await aud(b, 2)).adiada, true); const s = await pronto({ janela: null }); const z = ag(op(s), D3); assert.equal(z.pode_emitir_agora, false); assert.match(z.motivo, /sem janela aberta/); assert.equal(op(s).janela, null);
  const q = await pronto(), r1 = await aud(q, 1); await rotinaD3(q, r1.codigo, { ate: "execucao", sessao: "s-1" }); passar(q, 31); const w = ag(op(q), D3);
  assert.equal(w.pode_emitir_agora, false); assert.match(w.motivo, /em curso/); assert.equal((await aud(q, 2)).adiada, true, "a Central também segura");
  diz("OP-03", { falha: a.motivo, sem_janela: z.motivo, so_em_curso: w.motivo });
});
test("OP-04 projeção fechada: texto da ordem, assinatura, envelope, URL e token do canal e hash de token nunca saem; só a finalidade e cortes de 300", async () => {
  const b = await pronto(), SEG = "SEGREDO-OP04-" + "q".repeat(20); const r = await aud(b, 1, { texto: `[finalidade: auditoria-op04] ${SEG} ${"y".repeat(900)}` }); await concluir(b, r);
  b.run(`update pts_hml.canais set vault_url = 'https://${SEG}.exemplo', vault_token = '${SEG}'`); const t = JSON.stringify(op(b, { tarefas: [TSK], desde: "2000-01-01T00:00:00Z" }));
  assert.ok(!t.includes(SEG), "vazou o texto ou o segredo do canal"); for (const k of ["\"texto_ordem\"", "\"ord\"", "\"assinatura\"", "\"envelope\"", "\"vault_url\"", "\"vault_token\"", "\"token_sha256\"", "\"selo\""]) assert.ok(!t.includes(k), k);
  const o = op(b, { desde: "2000-01-01T00:00:00Z" }); assert.ok(o.novidades.fases.every((f) => (f.detalhe ?? "").length <= 300)); assert.ok(t.includes("auditoria-op04"));
  diz("OP-04", { bytes: t.length, fases: o.novidades.fases.length });
});
test("OP-05 só leitura e permissões: STABLE, roda em transação só leitura, não muda banco nem dados; anon e authenticated não executam, service_role sim", async () => {
  const b = await pronto(), r = await aud(b, 1); await concluir(b, r); const f0 = foto(b), d0 = dados(b);
  for (let i = 0; i < 5; i++) op(b, { tarefas: [TSK] }, "-c default_transaction_read_only=on"); assert.equal(foto(b), f0); assert.equal(dados(b), d0);
  assert.equal(b.run("select provolatile::text || ',' || prosecdef::text from pg_proc where oid = 'public.joana_operacional(jsonb)'::regprocedure"), "s,true");
  assert.equal(b.run("select has_function_privilege('anon', 'public.joana_operacional(jsonb)', 'execute')::text || has_function_privilege('authenticated', 'public.joana_operacional(jsonb)', 'execute')::text || has_function_privilege('service_role', 'public.joana_operacional(jsonb)', 'execute')::text"), "falsefalsetrue");
});
test("OP-06 cursor: com 'desde' = cursor da leitura anterior só vem o que mudou; entrega confirmada aparece uma vez", async () => {
  const b = await pronto(), r = await aud(b, 1); const c0 = op(b).cursor; await concluir(b, r); const n1 = op(b, { desde: c0 }), c1 = n1.cursor;
  assert.deepEqual(n1.novidades.fases.filter((f) => f.codigo === r.codigo && f.por !== "central").map((f) => f.fase), ["recebida", "sessao_iniciada", "execucao", "conclusao"]);
  assert.equal(n1.novidades.entregas_confirmadas.length, 1); assert.equal(n1.novidades.entregas_confirmadas[0].conclusao_do_proprio_agente, true);
  const n2 = op(b, { desde: c1 }); assert.equal(n2.novidades.fases.length, 0); assert.equal(n2.novidades.entregas_confirmadas.length, 0);
  diz("OP-06", { primeira: n1.novidades.fases.length, segunda: n2.novidades.fases.length });
});
test("OP-07 entradas: mais de 5 tarefas ou 'desde' inválido = erro; código fora do formato é ignorado; 'desde' antigo vira no máximo 48 h", async () => {
  const b = await pronto({ janela: null }); assert.throws(() => op(b, { tarefas: ["TSK-20261223-PYGHAP", "a", "b", "c", "d", "e"] })); assert.throws(() => op(b, { desde: "ontem" }));
  const o = op(b, { tarefas: ["x'; drop table pts_hml.ordens; --", TSK], desde: "2000-01-01T00:00:00Z" }); assert.ok(o.tarefas.every((t) => t.id === TSK));
  assert.ok(Date.parse(o.desde) >= Date.now() - 48.1 * 3600e3); assert.ok(Number(b.run("select count(*) from pts_hml.ordens")) >= 0);
});
test("OP-08 volta: a função sai e o banco fica idêntico ao de antes da instalação; reinstalar por cima é recusado", async () => {
  const pre = await novo({ molde: "pre_op", janela: null }), b = await novo({ molde: "molde", janela: null }); const fp = foto(pre);
  assert.throws(() => sqlF(b, "joana_operacional.sql", OP)); sqlF(b, "joana_operacional_volta.sql", OP); assert.equal(foto(b), fp); sqlF(b, "joana_operacional.sql", OP); assert.notEqual(foto(b), fp);
});

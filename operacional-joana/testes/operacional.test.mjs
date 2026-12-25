// estado_operacional da Joana conferido CONTRA a Central real (bancada do ritmo pós-piloto, ad4908c). Simulados: /fire, rotinas, GitHub e tempo.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
const { X, RITMO, PSQL, OP } = process.env, [cmd, ...arg] = PSQL.split(" ");
const { novo, abrir, emitir, ciclo, passar, rotinaD3, prep, est, nac, D3, TSK, saidas, responder } = await import(X + "/apoio.mjs");
const D1 = "dev1-claude", PARECER = "PARECER: APROVADO (laboratório)";
const sqlF = (b, f, dir = RITMO, opc = "") => execFileSync(cmd, [...arg, "-d", b.db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", `${dir}/${f}`], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PGOPTIONS: opc } });
const pronto = async ({ molde = process.env.MOLDE_OP || "ritmo", janela = { [D3]: 6 }, ligar = true, escopo } = {}) => { prep(); const b = await novo({ molde, janela: null }); if (ligar) sqlF(b, "ligar.sql");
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
  const b = await pronto({ molde: process.env.MOLDE_OP || "molde", ligar: false, janela: { [D3]: 2 } }); const r = await aud(b, 1); await concluir(b, r);
  const a = ag(op(b), D3); assert.equal(a.pode_emitir_agora, false); assert.match(a.motivo, /intervalo do canal até \d\d:\d\d/); assert.equal(op(b).ritmo_pos_piloto, process.env.MOLDE_OP ? "instalado, desligado" : "não instalado");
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
test("OP-06 cursor: com o cursor da leitura anterior só vem o que mudou; entrega confirmada aparece uma vez", async () => {
  const b = await pronto(), r = await aud(b, 1); const c0 = op(b).cursor; await concluir(b, r); const n1 = op(b, { cursor: c0 }), c1 = n1.cursor;
  assert.deepEqual(n1.novidades.fases.filter((f) => f.codigo === r.codigo && f.por !== "central").map((f) => f.fase), ["recebida", "sessao_iniciada", "execucao", "conclusao"]);
  assert.equal(n1.novidades.entregas_confirmadas.length, 1); assert.equal(n1.novidades.entregas_confirmadas[0].conclusao_do_proprio_agente, true); assert.equal(n1.ha_mais, false);
  const n2 = op(b, { cursor: c1 }); assert.equal(n2.novidades.fases.length, 0); assert.equal(n2.novidades.entregas_confirmadas.length, 0); assert.deepEqual(op(b, { cursor: c0 }).novidades, n1.novidades, "resposta perdida: o cursor antigo devolve o mesmo");
  diz("OP-06", { primeira: n1.novidades.fases.length, segunda: n2.novidades.fases.length });
});
test("OP-07 entradas: lista grande, desde ou cursor inválido, cursor com desde e página inválida = erro; código fora do formato é ignorado", async () => {
  const b = await pronto({ janela: null }), c = op(b).cursor; for (const p of [{ tarefas: ["TSK-20261223-PYGHAP", "a", "b", "c", "d", "e"] }, { desde: "ontem" }, { cursor: "x" }, { cursor: c + "'" }, { cursor: c, desde: "2026-12-24T00:00:00Z" },
    { cursor: "JO2~~1~5~~~~0~~~~0" }, { cursor: "JO2~9~1~5~6~1~~0~~~~0" }, { cursor: "JO2~~1~~~~3~0~~~~0" }, { abertas_apos: "2-1" }]) assert.throws(() => op(b, p), JSON.stringify(p));
  const o = op(b, { tarefas: ["x'; drop table pts_hml.ordens; --", TSK] }); assert.ok(o.tarefas.length === 1 && o.tarefas[0].id === TSK);
});
test("OP-08 volta: a função sai e o banco fica idêntico ao de antes da instalação; reinstalar por cima é recusado", async () => {
  const pre = await novo({ molde: "pre_op", janela: null }), b = await novo({ molde: "molde", janela: null }); const fp = foto(pre);
  assert.throws(() => sqlF(b, "joana_operacional.sql", OP)); sqlF(b, "joana_operacional_volta.sql", OP); assert.equal(foto(b), fp); const conf = () => Object.fromEntries(sqlF(b, "conferir.sql", OP).trim().split("\n").map((l) => [l.split("|")[0], l.split("|").at(-1)])), c0 = conf(); for (const i of [1, 2, 3, 4, 5, 6]) assert.equal(c0[i], "t", "conferir antes, item " + i); assert.equal(c0[9], "");
  sqlF(b, "joana_operacional.sql", OP); assert.notEqual(foto(b), fp); const c1 = conf(); assert.equal(c1[1], "f"); assert.equal(c1[9], "t");
});

// ---- v2 (ORD-20261225-J56Z8VQY): projeção, páginas, gravação tardia, abertas antigas e elegibilidade
const { default: fs } = await import("node:fs"), { spawn } = await import("node:child_process"), P = await import(process.env.FONTE + "/supabase/functions/mcp-estudio-v21/protecao-dados.ts"), O = await import("../mcp/operacional.ts");
const lote = (b, q) => execFileSync(cmd, [...arg, "-d", b.db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"], { input: q, encoding: "utf8", maxBuffer: 64e6 }).trim();
const sem = (q) => "set session_replication_role = replica; " + q;   // grava direto na tabela, sem os gatilhos (só fixture)
const ordem = (n, x = {}) => `insert into pts_hml.ordens (codigo, ordem_id, para, tarefa, tipo, texto, origem, humano, selo, estado, criada_em, expira_em) values ('L${n}', 'ORD-20261201-${String(n).padStart(8, "0")}', '${x.para ?? "dev1-claude"}', '${TSK}', 'executar', '[finalidade: lote-${n}] x', 'joana_mcp', 'joana', 's', '${x.estado ?? "concluida"}', now() - interval '${x.idade ?? "1 hour"}', now() + interval '${x.validade ?? "1 day"}');`;
const varrer = (b, p) => { const v = { fases: [], eventos: [], entregas: [], paginas: 0 }; let r; do { r = op(b, p); v.fases.push(...r.novidades.fases); v.eventos.push(...r.novidades.eventos); v.entregas.push(...r.novidades.entregas_confirmadas); v.paginas++; p = { cursor: r.cursor }; assert.ok(v.paginas < 60); } while (r.ha_mais); return { ...v, cursor: r.cursor, ult: r }; };
// a foto vê gravações em curso no servidor inteiro, inclusive nos bancos dos outros testes: lê até uma varredura começar sem nenhuma
const quieto = async (b, c) => { for (let i = 0; i < 200; i++) { const v = varrer(b, { cursor: c }); c = v.cursor; if (v.paginas === 1 && !v.ult.continuidade.avisos.length) return c; await new Promise((k) => setTimeout(k, 30)); } assert.fail("o servidor não ficou quieto"); };
const ids = (L) => L.map((x) => x.id), unicos = (L) => new Set(ids(L)).size;

test("OP-09 projeção (A-1): segredo, e-mail e endereço em detalhe de fase, nota, alerta, bloqueio, política, decisão, autor, projeto e ramo não saem do banco nem da Edge", async () => {
  const b = await pronto(), r = await aud(b, 1), RUINS = ["fulano.tal@empresa-x.com.br", "https://interno.exemplo.com/a?b=1", "senha: Abacaxi99", "token=zz91kk", "ghp_AbCdEf123456", "10.20.30.40", "sk-ant-api03-QQQQ", "f".repeat(40), "chave privada QWE123", "srv.empresa-x.local", "trig_01ABCdef"];
  const T = RUINS.join(" ; "), q = (s) => "'" + s.replaceAll("'", "''") + "'"; const id = b.run(`select id from pts_hml.ordens where ordem_id = '${r.codigo}'`);
  lote(b, sem(`insert into pts_hml.ordem_atividade (ordem, agente, fase, detalhe, por) values (${id}, '${D3}', 'impedimento', ${q("falta acesso " + T)}, 'https://autor.exemplo.com'), (${id}, '${D3}', 'conclusao', ${q("ENTREGA: repo=rf-sistemas/x ramo=https://u:Abacaxi99@interno.exemplo.com/zz91kk commit=" + "a".repeat(40))}, 'd3-hml');
    update pts_hml.ordens set estado = 'concluida' where id = ${id}; insert into pts_hml.alertas (chave, tipo, agente, detalhe) values ('t9', 'd3_ordem_parada', '${D3}', ${q(T)}), ('t9b', 'ghp_AbCdEf123456', 'fulano.tal@empresa-x.com.br', 'x');
    insert into pts_hml.eventos (tarefa, seq, tipo, dados, por, emissor, sha256) values ('${TSK}', 9001, 'nota', jsonb_build_object('texto', ${q("nota útil sobre a janela " + T)}, 'estado', 'token=zz91kk'), 'fulano.tal@empresa-x.com.br', 'x', 'x');
    update pts_hml.tarefas set bloqueio = ${q(T)}, projeto = 'srv.empresa-x.local' where id = '${TSK}'; insert into pts_hml.decisoes (tarefa, motivo, detalhe) values ('${TSK}', 'impedimento', ${q(T)});
    update pts_hml.config set valor = jsonb_set(jsonb_set(valor, '{desenvolvedor-3,bloqueado}', 'true'), '{desenvolvedor-3,motivo}', to_jsonb(${q(T)}::text)) where chave = 'central_politica';`));
  const bruto = op(b, { tarefas: [TSK] }), edge = O.projetar(bruto, P.limparTexto), partes = ["fulano", "empresa-x", "interno.exemplo", "autor.exemplo", "Abacaxi99", "zz91kk", "AbCdEf", "10.20.30", "QQQQ", "ffffffff", "QWE123", "01ABCdef"];
  for (const [n, x] of [["banco", bruto], ["edge", edge]]) { const t = JSON.stringify(x); for (const s of partes) assert.ok(!t.includes(s), `${n} deixou passar ${s}: ${t.slice(Math.max(0, t.indexOf(s) - 90), t.indexOf(s) + 40)}`); }
  assert.match(bruto.novidades.fases.find((f) => f.fase === "impedimento").detalhe, /^falta acesso/); assert.match(edge.novidades.eventos.find((e) => e.seq === 9001).texto, /^nota útil sobre a janela/); assert.match(ag(edge, D3).motivo, /^agente bloqueado pela política/);
  assert.ok(bruto.alertas_24h.length >= 2 && bruto.alertas_24h.every((a) => !("detalhe" in a))); assert.equal(edge.novidades.entregas_confirmadas.at(-1).entrega.commit, "a".repeat(40));
  // a segunda camada segura sozinha se o banco falhar: a mesma projeção sobre texto cru
  const cru = structuredClone(bruto); cru.novidades.fases[0].detalhe = T; cru.tarefas[0].projeto = "srv.empresa-x.local"; cru.novo_campo = "x"; const t2 = JSON.stringify(O.projetar(cru, P.limparTexto)); for (const s of partes.slice(0, -1)) assert.ok(!t2.includes(s), "edge sozinha: " + s);   // trig_… só o banco reconhece: o limparTexto do D3 não foi mexido
  assert.ok(!t2.includes("novo_campo"));
  diz("OP-09", { impedimento: bruto.novidades.fases.find((f) => f.fase === "impedimento").detalhe.slice(0, 60) });
});
test("OP-10 a Edge não estraga o que é legítimo: leitura comum sai igual à do banco, com avisos, cursor, códigos e textos fixos", async () => {
  const b = await pronto(), r = await aud(b, 1); await concluir(b, r); await aud(b, 2); const x = op(b, { tarefas: [TSK] }); assert.deepEqual(O.projetar(x, P.limparTexto), x);
});
test("OP-11 páginas: 155 fases, 31 entregas e 130 eventos com horários iguais saem todos, uma vez, em ordem; repetir um cursor do meio devolve a mesma página", async () => {
  const b = await pronto({ janela: null }); let q = ""; for (let n = 1; n <= 31; n++) { q += ordem(n); for (const f of ["recebida", "sessao_iniciada", "execucao", "impedimento", "conclusao"]) q += `insert into pts_hml.ordem_atividade (ordem, agente, fase, por) select id, para, '${f}', 'dev1-hml' from pts_hml.ordens where codigo = 'L${n}';`; }
  const c0 = varrer(b, {}).cursor, e0 = 5000; lote(b, sem("begin;" + q + `insert into pts_hml.eventos (tarefa, seq, tipo, dados, por, emissor, sha256, gravado_em) select '${TSK}', ${e0} + g, 'nota', '{"texto":"n"}', 'x', 'x', 'x', now() from generate_series(1, 130) g; commit;`));
  const v = varrer(b, { cursor: c0 }); assert.equal(v.fases.length, 155); assert.equal(unicos(v.fases), 155); assert.equal(v.entregas.length, 31); assert.equal(v.eventos.length, 130); assert.equal(unicos(v.eventos), 130); assert.ok(v.paginas >= 3);
  assert.deepEqual(ids(v.fases), ids(v.fases).toSorted((a, z) => a - z)); assert.deepEqual(v.eventos.map((e) => e.seq), v.eventos.map((e) => e.seq).toSorted((a, z) => a - z));
  const p1 = op(b, { cursor: c0 }); assert.equal(p1.ha_mais, true); assert.deepEqual(p1.continuidade.restam, { fases: 75, eventos: 70 }); assert.ok(p1.continuidade.avisos.some((a) => a.tipo === "ha_mais")); const p2 = op(b, { cursor: p1.cursor }), p2b = op(b, { cursor: p1.cursor });
  assert.deepEqual(p2.novidades, p2b.novidades); assert.equal(varrer(b, { cursor: v.cursor }).fases.length, 0); diz("OP-11", { paginas: v.paginas, fases: 155, entregas: 31, eventos: 130 });
});
const abertos = []; after(() => abertos.forEach((p) => p.kill()));   // teste que falha não deixa sessão pendurada
const longa = async (b, q) => { const p = spawn(cmd, [...arg, "-d", b.db, "-At", "-q", "-v", "ON_ERROR_STOP=1"], { stdio: ["pipe", "pipe", "inherit"] }); abertos.push(p); const fim = new Promise((k) => p.on("exit", k)); let s = ""; const ok = new Promise((k) => p.stdout.on("data", (d) => { s += d; if (s.includes("PRONTA")) k(); }));
  p.stdin.write(sem(`begin; ${q} select 'PRONTA';\n`)); await ok; return async (f = "commit") => { p.stdin.end(f + ";\n"); await fim; }; };
const ins = (n, seq) => `insert into pts_hml.ordem_atividade (ordem, agente, fase, por) select id, para, 'execucao', 'tardia' from pts_hml.ordens where codigo = 'L${n}'; insert into pts_hml.eventos (tarefa, seq, tipo, dados, por, emissor, sha256) values ('${TSK}', ${seq}, 'nota', '{"texto":"tardia"}', 'x', 'x', 'x');`;
test("OP-12 gravação confirmada tarde: aberta antes de várias leituras (com e sem subtransação, e no meio das páginas), aparece depois do commit; a desfeita nunca aparece", async () => {
  const b = await pronto({ janela: null }); lote(b, sem(ordem(1) + ordem(2) + ordem(3) + ordem(4))); let c = varrer(b, {}).cursor;
  const fA = await longa(b, ins(1, 7001)), fB = await longa(b, `savepoint s; ${ins(2, 7002)} release s;`), fD = await longa(b, ins(4, 7004));
  let avisou = false; for (let i = 0; i < 4; i++) { lote(b, sem(ins(3, 7100 + i))); const v = varrer(b, { cursor: c }); c = v.cursor; avisou ||= v.ult.continuidade.avisos.some((a) => a.tipo === "gravacao_em_curso"); assert.ok(!v.eventos.some((e) => [7001, 7002, 7004].includes(e.seq))); assert.ok(v.eventos.some((e) => e.seq === 7100 + i)); }
  assert.ok(avisou); await fA(); let v = varrer(b, { cursor: c }); c = v.cursor; assert.ok(v.eventos.some((e) => e.seq === 7001)); assert.ok(v.fases.some((f) => f.por === "tardia" && f.codigo.endsWith("0001")));
  lote(b, sem(`insert into pts_hml.ordem_atividade (ordem, agente, fase, por) select id, para, 'execucao', 'x' from pts_hml.ordens, generate_series(1, 200) where codigo = 'L3';`)); const p1 = op(b, { cursor: c }); assert.equal(p1.ha_mais, true); await fB(); await fD("rollback");
  v = varrer(b, { cursor: p1.cursor }); const w = varrer(b, { cursor: v.cursor }), E = [...p1.novidades.eventos, ...v.eventos, ...w.eventos], F = [...p1.novidades.fases, ...v.fases, ...w.fases];
  assert.ok(E.some((e) => e.seq === 7002)); assert.ok(F.some((f) => f.codigo.endsWith("0002") && f.por === "tardia")); assert.ok(!E.some((e) => e.seq === 7004)); assert.equal(new Set(ids(F.filter((f) => f.por === "x"))).size, 200);
  const z = varrer(b, { cursor: await quieto(b, w.cursor) }); assert.equal(z.fases.length + z.eventos.length, 0, "sem gravação aberta, nada se repete");
});
test("OP-13 concorrência: 5 gravadores com transações de duração variada e um leitor que perde respostas; no fim, o que foi lido = o que está no banco", async () => {
  const b = await pronto({ janela: null }); lote(b, sem([1, 2, 3, 4, 5].map((n) => ordem(n)).join(""))); let c = varrer(b, {}).cursor, vivos = 5; const base = Number(b.run("select max(id) from pts_hml.ordem_atividade") || 0), F = new Set(), E = new Set(); let leituras = 0, perdidas = 0;
  const G = [1, 2, 3, 4, 5].map((n) => new Promise((k) => { let q = sem(""); for (let i = 0; i < 40; i++) { const s = ((n * 37 + i * 17) % 23) / 100; q += `begin; ${ins(n, n * 10000 + i * 2)} select pg_sleep(${s}); ${i % 3 ? "" : "savepoint a;"} ${ins(n, n * 10000 + i * 2 + 1)} ${i % 7 ? "commit" : "rollback"};\n`; }
    const p = spawn(cmd, [...arg, "-d", b.db, "-At", "-q", "-f", "-"], { stdio: ["pipe", "ignore", "inherit"] }); p.on("exit", () => { vivos--; k(); }); p.stdin.end(q); }));
  const ler = () => { const r = op(b, { cursor: c }); leituras++; if (leituras % 4 === 0) { perdidas++; return true; } r.novidades.fases.forEach((f) => F.add(f.id)); r.novidades.eventos.forEach((e) => E.add(e.id)); c = r.cursor; return r.ha_mais; };
  while (vivos) { ler(); await new Promise((k) => setTimeout(k, 20)); } await Promise.all(G); while (ler()); while (ler());
  const fb = b.run(`select string_agg(id::text, ',' order by id) from pts_hml.ordem_atividade where id > ${base}`).split(",").map(Number), eb = b.run(`select string_agg(tarefa || '#' || seq, ',') from pts_hml.eventos where seq >= 10000`).split(",");
  assert.ok(fb.length > 300); assert.deepEqual(fb.filter((x) => !F.has(x)), []); assert.deepEqual(eb.filter((x) => !E.has(x)), []); assert.equal([...F].filter((x) => x > base).length, fb.length); diz("OP-13", { gravadas: fb.length, leituras, perdidas });
});
test("OP-14 avisos de continuidade: sem cursor, limite de 48 h, desde no futuro e cursor à frente do banco são ditos, e a leitura não pula o que existe", async () => {
  const b = await pronto({ janela: null }); lote(b, sem(ordem(1) + ins(1, 7001))); const tipos = (r) => r.continuidade.avisos.map((a) => a.tipo), tem = (r) => r.novidades.eventos.some((e) => e.seq === 7001);
  let r = op(b); assert.ok(tipos(r).includes("reinicio") && tem(r)); r = op(b, { desde: "2000-01-01T00:00:00Z" }); const a = r.continuidade.avisos.find((x) => x.tipo === "limite_48h"); assert.ok(a && tem(r)); assert.ok(Date.parse(a.lido_desde) >= Date.now() - 48.1 * 3600e3 && a.pedido.startsWith("2000-01-01"));
  r = op(b, { desde: "2090-01-01T00:00:00Z" }); assert.ok(tipos(r).includes("desde_futuro") && tem(r)); const c = (await quieto(b, r.cursor)).split("~"); r = op(b, { cursor: ["JO2", Number(c[1]) + 1e6, ...c.slice(2)].join("~") }); assert.ok(tipos(r).includes("cursor_futuro") && tem(r));
  r = op(b, { cursor: ["JO2", c[1], String(Date.now() * 1000 + 9e9), ...c.slice(3)].join("~") }); assert.ok(tipos(r).includes("cursor_futuro") && tem(r)); r = op(b, { cursor: c.join("~") }); assert.ok(!tipos(r).some((t) => t !== "gravacao_em_curso") && !tem(r));
});
test("OP-15 ordens abertas: total e páginas, sem limite de idade; impedida de 30 dias aparece; as dentro da validade vêm antes das vencidas", async () => {
  const b = await pronto({ janela: null }); let q = ordem(1, { estado: "impedida", idade: "30 days", validade: "-29 days" }); for (let n = 2; n <= 95; n++) q += ordem(n, { estado: "pendente", idade: `${100 - n} hours`, validade: n % 3 ? "-1 hour" : "1 day" }); lote(b, sem(q));
  let r = op(b); const L = [...r.ordens_abertas], R = r.ordens_abertas_resumo; assert.equal(R.total, 95); assert.equal(R.impedidas, 1); assert.equal(R.exibidas, 40); assert.equal(R.ha_mais, true); let n = 0; while (r.ordens_abertas_resumo.ha_mais && n++ < 9) { r = op(b, { abertas_apos: r.ordens_abertas_resumo.abertas_apos }); L.push(...r.ordens_abertas); }
  assert.equal(L.length, 95); assert.equal(new Set(L.map((x) => x.codigo)).size, 95); assert.ok(L.some((x) => x.estado === "impedida")); const v = L.map((x) => x.vencida); assert.deepEqual(v, v.toSorted()); assert.equal(v.filter(Boolean).length, R.vencidas); assert.equal(r.ordens_abertas_resumo.abertas_apos, null);
});
test("OP-16 elegibilidade: 'pode' é do agente; tarefa fora do escopo e finalidade ocupada aparecem à parte, e a Central recusa mesmo com 'pode' verdadeiro", async () => {
  const b = await pronto({ escopo: [TSK], janela: { [D3]: 6, [D1]: 2 } }), FORA = "TSK-20261224-OUTROP"; let r = op(b, { tarefas: [TSK, FORA] }); const t = (x, id) => x.tarefas.find((y) => y.id === id); assert.equal(ag(r, D3).pode_emitir_agora, true); assert.equal(ag(r, D3).nao_verificado.length, 3);
  assert.equal(t(r, TSK).no_escopo_da_janela, true); assert.equal(t(r, FORA).no_escopo_da_janela, false); const x = await emitir(b, { tarefa: FORA, texto: "[finalidade: fora-1] audite" }).catch((e) => ({ erro: e.message })); assert.equal(x.ac?.acionado ?? false, false);
  const o = await aud(b, 1); assert.equal(o.ac?.acionado, true); r = op(b, { tarefas: [TSK] }); assert.deepEqual(t(r, TSK).chaves_ocupadas.map((c) => [c.codigo, c.finalidade]), [[o.codigo, "auditoria-1"]]); const n0 = b.run("select count(*) from pts_hml.ordens");
  const rep = await aud(b, 1).catch((e) => ({ erro: e.message })); assert.ok(rep.erro || rep.status >= 400 || rep.recusada, "S20 barra a repetição: " + JSON.stringify(rep)); assert.equal(b.run("select count(*) from pts_hml.ordens"), n0, "reenvio da mesma ordem não duplica");
});
test("LT-01 limpeza no banco contra o limparTexto do D3: nada que ele reconheça sobra (casos e 4.000 textos sorteados); frases da operação ficam iguais", async () => {
  const b = await pronto({ janela: null }), OKS = ["ordem parada em execucao há mais de 45 min", "conclusão registrada; 20/20 casos e 24/24 defeitos pegos", "chave ativa diferente do pino", "desenho da resenha pronto às 23:41 (Bahia)", "falta o parecer do D3 no delta", "quantidade autorizada na janela já usada (6 de 6)", "arquivo sql/ajuste.sql revisado", "venceu em 25/12 às 14:30:05"];
  const RUINS = ["éhttps://a.b/c", "x@y.zz", "ＨＴＴＰ://x.com", "SENHA=1", "minhaSenha abc123", "MINHA_CHAVE abc", "chave: q1w2", "chave_privada=zz", "chave de acesso zz9", "chave_x=zz9", "-----BEGIN PRIVATE KEY----- abc", "ssh-rsa AAAA", "AKIAABCDEFGHIJKL", "eyJhbGciOi.abc", "::1", "[fe80::1]:80", "localhost:3000/x", "isca.invalido/caminho", "routines/abc", "rtn_abc123", "Authorization: Bearer abc", "api key: 123", "x".repeat(24), "a".repeat(1995) + " token segredo-partido-no-corte", "senha\nnova\nlinha", "www.a", "pwd x", "1.2.3.4:80"];
  let s = 7; const rnd = (n) => (s = (s * 1103515245 + 12345) % 2147483648) % n, PED = ["token", "Key", "senha", "chave", "secret", "CHAVE", "api_key", "apiKey", "privada", " ", " ", " ", "=", ":", "/", "://", ".", "@", "-", "_", "com", "br", "http", "www", "::", "10", "é", "ç", "a1", "sk-", "eyJ", "ghp_", "Bearer", "xyz", "ORD", "da api", "de acesso", "\n", "\u200b", "[", "]", "[removido]", "routines", "ts", "#", "trg_", "KEY", "PRIVATE", "---", "BEGIN", ";", ","], SORT = Array.from({ length: 4000 }, () => Array.from({ length: 2 + rnd(12) }, () => PED[rnd(PED.length)]).join(""));
  const T = [...OKS, ...RUINS, ...SORT], S = JSON.parse(lote(b, `select json_agg(pts_hml._joana_limpar(x, 300) order by n) from jsonb_array_elements_text($jj$${JSON.stringify(T)}$jj$::jsonb) with ordinality z(x, n);`));
  OKS.forEach((x, i) => { assert.equal(S[i], x); assert.equal(P.limparTexto(x, 300), x); }); RUINS.forEach((x, i) => assert.match(S[OKS.length + i] ?? "", /\[removido\]|^a+$/, x.slice(-40)));
  const sobra = T.map((x, i) => [x, S[i]]).filter(([, y]) => y && P.pareceSensivel(y)); assert.deepEqual(sobra.slice(0, 5), []); diz("LT-01", { textos: T.length, sobras: sobra.length, iguais_ao_ts: T.filter((x, i) => S[i] === P.limparTexto(x, 300)).length });
});

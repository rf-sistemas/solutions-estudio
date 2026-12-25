// Só as interações de INSTALAÇÃO e VOLTA que as provas anteriores não cobrem (ver LEIA-ME). Peças por SHA; Central, S20, JANELA/2, canal do D3 e central.ts reais; /fire, rotinas, cron e tempo simulados.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
const { X, PSQL, PECAS, PF, PRAZO_HML } = process.env, [cmd, ...arg] = PSQL.split(" ");
const { novo, abrir, emitir, ciclo, passar, rotinaD3, prep, est, C: EDGE, D3, TSK } = await import(X + "/apoio.mjs");
const D1 = "dev1-claude", U1 = "4de8b804-8e6c-5b7e-b480-3b0443c3a8ef", U2 = "5791cc39-e21a-54d8-a213-77ab49cf0b4d", RUN = "https://github.com/rf-sistemas/solutions-estudio/actions/runs/51720000001";
const IDA = ["ida/1_pn05b", "ida/2_pn10", "ida/3_e1_d3_fila"], VOLTA = ["volta/1_e1_d3_fila_volta", "volta/2_pn10_volta", "volta/3_pn05b_volta"];
const LOTE = ["lote1/1_p1_conclusao_guarda", "lote1/2_ritmo", "lote1/3_conjunto", "lote1/4_ligar"], LOTE_V = ["lote1/volta_1_desligar", "lote1/volta_2_conjunto_volta", "lote1/volta_3_ritmo_volta", "lote1/volta_4_p1_volta"];
const nomes = [], opc = { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 };
const roda = (db, ...s) => { try { return execFileSync(cmd, [...arg, "-d", db, "-At", "-q", "-v", "ON_ERROR_STOP=1", ...s.flatMap((x) => ["-c", x])], opc).trim(); } catch (e) { throw new Error((/ERROR:.*/.exec(e.stderr) || [e.stderr])[0]); } };
const q = (db, s) => roda(db, s);
const arq = (db, f, env = {}) => { try { execFileSync(cmd, [...arg, "-d", db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", f.startsWith("/") ? f : `${PECAS}/${f}.sql`], { ...opc, env: { ...process.env, ...env } }); return null; } catch (e) { return (/ERROR:\s+(.*)/.exec(e.stderr) || [, e.stderr])[1]; } };
const tudo = (db, l) => { for (const f of l) assert.equal(arq(db, f), null, f); };
const clone = (m) => { const db = "c" + randomBytes(5).toString("hex"); nomes.push(db); execFileSync(cmd, [...arg, "-q", "-c", `create database ${db} template ${m}`]); return db; };
after(() => { for (const d of nomes) execFileSync(cmd, [...arg, "-q", "-c", `drop database if exists ${d} with (force)`]); });
const FOTO = readFileSync(PF + "/testes/foto.sql", "utf8"), PRE = readFileSync(PF + "/sql/preflight.sql", "utf8");
const foto = (db) => q(db, FOTO);
const dif = (a, b) => { const A = new Set(a.split("\n")), B = new Set(b.split("\n")); return [...[...A].filter((x) => !B.has(x)).map((x) => "- " + x), ...[...B].filter((x) => !A.has(x)).map((x) => "+ " + x)]; };
const igual = (a, b, m) => assert.deepEqual(dif(a, b), [], m);
// o preflight SEMPRE dentro de transação só leitura; devolve as linhas em "f", as sem decisão e o lido
const pre = (db) => { const l = roda(db, "begin transaction read only", PRE, "commit").split("\n").map((x) => x.split("|"));
  return { l, f: l.filter((x) => x[2] === "f").map((x) => Number(x[0])), vazio: l.filter((x) => x[2] === "").map((x) => Number(x[0])), lido: (n) => l.filter((x) => Number(x[0]) === n).map((x) => x.slice(3).join("|")).join("; "), guardas: () => l.filter((x) => x[0] === "17" && x[3] === "instalada").length }; };
const limpo = (db, n, m) => { const p = pre(db); assert.deepEqual(p.f, [], `${m}: ${p.l.filter((x) => x[2] === "f").map((x) => x.join("|")).join(" // ")}`); assert.equal(p.guardas(), n, m); };
const diz = (k, o) => console.log(`${k} ${JSON.stringify(o)}`);

// ---------- estrutura
for (const base of ["s0", "s1", "s2", "s3", "s4", "s5", "ligado"]) test(`PF-01 ${base}: ida em 3 passos e volta em 3 passos; cada parada intermediária é reversível, o preflight não acusa nada em nenhuma e o banco final é igual ao de antes; a 2ª ida dá o mesmo banco`, () => {
  const db = clone(base === "ligado" ? "s5" : base); if (base === "ligado") { q(db, `insert into pts_hml.d3_documentos (emissor, seq, acao, chave_id, impressao_sha256, publica_spki_b64url, hash, registros_n, registros_hash, documento, documento_sha256) values ('d3-hml', 1, 'registrar', 'd3lab', repeat('a',64), 'x', repeat('b',64), 0, repeat('0',64), 'lab', repeat('c',64))`); tudo(db, ["base/d3_despertar_ligar", "lote1/4_ligar"]); }
  const F = [foto(db)]; limpo(db, 0, "antes");
  IDA.forEach((f, i) => { tudo(db, [f]); F.push(foto(db)); limpo(db, i + 1, f); assert.notEqual(F[i], F[i + 1]); });
  VOLTA.forEach((f, i) => { tudo(db, [f]); igual(foto(db), F[2 - i], f); limpo(db, 2 - i, f); });
  tudo(db, IDA); igual(foto(db), F[3], "2ª ida"); diz("PF-01", { base, itens: F[0].split("\n").length, acrescimo_das_guardas: dif(F[0], F[3]).length, volta_identica: true });
});
test("PF-02 a ordem entre as guardas e o Lote 1, a v31 e o C-8 não muda o banco final; cada um volta com as guardas instaladas", () => {
  const db = clone("s0g"), r = {}; tudo(db, LOTE.slice(0, 3)); igual(foto(db), foto("s3g"), "guardas antes do Lote 1 = depois"); limpo(db, 3, "Lote 1 por cima"); r.lote1_por_cima = "igual";
  tudo(db, LOTE_V.slice(1)); igual(foto(db), foto("s0g"), "volta do Lote 1 com as guardas"); limpo(db, 3, "sem Lote 1"); r.volta_do_lote1 = "igual";
  const v = clone("s3g"), f0 = foto(v); tudo(v, [process.env.FONTE + "/supabase/pts_hml_v15_leitura_mcp.sql"]); const f1 = foto(v); tudo(v, ["v31/1_operacao"]); const f2 = foto(v); tudo(v, ["v31/2_validade", "v31/3_correcao"]); limpo(v, 3, "v31 por cima");
  const pinos = (d) => execFileSync(cmd, [...arg, "-d", d, "-At", "-f", PECAS + "/c8/conferir_antes.sql"], opc), semC8 = clone("s4"); assert.equal(pinos(v), pinos(semC8), "pinos do C-8 com e sem as guardas"); r.pinos_do_c8 = pinos(v).trim().split("\n").filter((x) => x.includes("|t|")).length;
  const f3 = foto(v); tudo(v, ["c8/c8_conciliacao"]); igual(foto(v), foto("s5g"), "tudo em outra ordem"); limpo(v, 3, "C-8"); tudo(v, ["c8/c8_conciliacao_volta"]); igual(foto(v), f3, "volta do C-8");
  tudo(v, ["v31/volta_1_correcao_volta", "v31/volta_2_validade_volta"]); igual(foto(v), f2, "volta da v31"); assert.notEqual(f0, f1); r.v31_e_c8 = "igual"; diz("PF-02", r);
});
test("PF-03 voltas fora de ordem no banco completo: quem o banco recusa fica intacto; quem ele aceita calado, o preflight acusa", async () => {
  prep(); const m = (await novo({ molde: "s5g", janela: null })).db; tudo(m, ["lote1/4_ligar"]); limpo(m, 3, "completo"); const F = foto(m), r = {};
  for (const f of [...LOTE_V, "base/d3_despertar_volta", "base/d3_sessao_unica_volta", "v31/volta_2_validade_volta"]) { const c = clone(m), e = arq(c, f), p = pre(c); if (e) igual(foto(c), F, f); r[f.split("/")[1]] = e ? "recusada, intacto" : p.f.length ? "aceita; preflight acusa " + [...new Set(p.f)].join(",") : "aceita; preflight limpo"; }
  diz("PF-03", r); assert.deepEqual(r, { volta_1_desligar: "aceita; preflight limpo", volta_2_conjunto_volta: "aceita; preflight acusa 13", volta_3_ritmo_volta: "recusada, intacto", volta_4_p1_volta: "aceita; preflight acusa 13,14",
    d3_despertar_volta: "recusada, intacto", d3_sessao_unica_volta: "recusada, intacto", volta_2_validade_volta: "aceita; preflight limpo" });
});
test("PF-04 volta completa do conjunto inteiro, na ordem do roteiro: guardas, v31, Lote 1, despertar — sobra só o que é histórico", async () => {
  const ini = foto("jbase"), db = clone("s5g"), aud = (x) => x.filter((l) => !/leitura|joana_op|^[-+] [A-Z] (pts_hml\.)?mcp_/.test(l)); tudo(db, VOLTA); igual(foto(db), foto("s5"), "sem guardas");
  tudo(db, ["c8/c8_conciliacao_volta", "v31/volta_1_correcao_volta", "v31/volta_2_validade_volta", ...LOTE_V.slice(1), "base/d3_despertar_volta", "base/d3_sessao_unica_volta"]);
  const d = dif(ini, foto(db)), nossos = aud(d).filter((l) => /d1_|d3_|c8_|_d3_|diagnostico_central/.test(l)); diz("PF-04", { restos_das_pecas: nossos }); assert.deepEqual(nossos, []);
});

// ---------- o preflight acusa cada condição de parada (contraprovas) e só ela
const REP = "set session_replication_role = replica; ";
test("PF-05 contraprovas do preflight: cada estado ruim, plantado sozinho, acende a linha certa", async () => {
  prep(); const m = await novo({ molde: "s5g", janela: null }), x = (n, para = D1, estado = "pendente", mais = {}) => { const o = { id: 9000 + n, estado, reacionar: false, reac: 0, vale: "2 hours", ...mais };
    return REP + `insert into pts_hml.ordens (id, para, tarefa, tipo, texto, origem, humano, selo, estado, ordem_id, expira_em, reacionar, reacionamentos) values (${o.id}, '${para}', '${TSK}', 'executar', 'x', 'joana_mcp', 'joana', 'x', '${o.estado}', 'ORD-LAB-${n}', now() + interval '${o.vale}', ${o.reacionar}, ${o.reac}); `; };
  const ac = (n, res = "aceito") => `insert into pts_hml.acionamentos_central (ordem, agente, resultado, concluido_em) values (${9000 + n}, '${D1}', '${res}', now()); `, at = (n, fase, sessao = null, por = "central") => `insert into pts_hml.ordem_atividade (ordem, agente, fase, sessao, por) values (${9000 + n}, '${D1}', '${fase}', ${sessao ? `'${sessao}'` : "null"}, '${por}'); `;
  const muda = (f, de = "begin") => `do $x$ begin execute regexp_replace(pg_get_functiondef('${f}'::regprocedure), '\\$function\\$', '$function$ /* outra */ '); end $x$`.replace(de, de);
  const casos = { janela: [`insert into pts_hml.janelas (ordem_id, ord, assinatura, humano, agentes, anterior, fim) values ('ORD-LAB-J', '{}', '{}', 'renato.couto', '{}', '{}', now() + interval '1 hour')`, [3]],
    janela_vencida_nao_encerrada: [`insert into pts_hml.janelas (ordem_id, ord, assinatura, humano, agentes, anterior, inicio, fim) values ('ORD-LAB-J', '{}', '{}', 'renato.couto', '{}', '{}', now() - interval '3 hours', now() - interval '1 hour')`, [3]],
    ordem_acionada: [x(1, D1, "acionada") + ac(1), [4]], ordem_vencida_em_execucao: [x(1, D3, "em_execucao", { vale: "-3 hours" }), [4]], marcada: [x(1, D1, "pendente", { reacionar: true, reac: 1 }) + ac(1) + at(1, "retomada"), [5]], sem_resultado: [x(1, D1, "impedida") + ac(1, "pendente"), [6]],
    calada: [x(1, D1, "pendente", { reac: 1 }) + ac(1) + at(1, "retomada"), [7]], gastou_acionamentos: [x(1) + ac(1) + ac(1), [18]], calada_ja_vencida: [x(1, D1, "pendente", { reac: 1, vale: "-1 hour" }) + ac(1) + at(1, "retomada"), []], pendente_comum: [x(1), []], impedida_antiga: [x(1, D1, "impedida") + ac(1), []],
    fase_trocada: [muda("pts_hml._fase(bigint,text,text,text,text,text)"), [8]], d4_trocada: [muda("public.pts_central_d4(text,jsonb)"), [8, 13]], ciclo_trocado: [muda("pts_hml.central_ciclo()"), [9]], gatilho_estranho: ["create trigger zz_outro before insert on pts_hml.ordens for each row execute function pts_hml._fase_hash()", [10]],
    guarda_desligada: ["alter table pts_hml.acionamentos_central disable trigger acionamento_guarda", [10]], s20_ausente: ["drop trigger d4_ordem_unica on pts_hml.ordens", [11]], despertar_sem_agenda: ["delete from cron.job where jobname = 'pts-hml-d3-parada'", [12]], p1_desligada: ["alter table pts_hml.ordem_atividade disable trigger guarda_conclusao_p1", [10, 13, 14]],
    c8_ligado: ["insert into pts_hml.config values ('c8_estados_central', 'true')", [15]], pn05b_sem_gatilho: ["drop trigger d1_retomada_limpa on pts_hml.ordens", [17]], pn05b_outra_versao: [muda("pts_hml.d1_vaga_ocupada(text,bigint,boolean)"), [17]], pn10_desligada: ["alter table pts_hml.ordem_atividade disable trigger d1_sessao_efetiva", [10, 17]],
    e1_sem_agenda: ["delete from cron.job where jobname = 'pts-hml-d1-d3-espera'", [17]], e1_agenda_outra: ["update cron.job set schedule = '0 3 * * *' where jobname = 'pts-hml-d1-d3-espera'", [17]], tabela_aberta: ["grant select on pts_hml.d1_retomada_limpa to service_role", [17]],
    ponte_antiga: [x(1, D1, "concluida") + at(1, "recebida", RUN, "dev1-claude"), [19]], ponte_nova: [x(1, D1, "concluida") + at(1, "recebida", U1, "dev1-claude"), []] };
  limpo(m.db, 3, "sem defeito"); const r = {}; for (const [k, [s, esperado]] of Object.entries(casos)) { const c = clone(m.db); q(c, s); r[k] = [...new Set(pre(c).f)]; assert.deepEqual(r[k], esperado, k + ": " + pre(c).l.filter((l) => l[2] === "f").map((l) => l.join("|")).join(" // ")); }
  const c = clone(m.db); q(c, "insert into cron.job (jobname, schedule, command) values ('outra', '* * * * *', 'select pts_hml.outra()')"); r.agenda_desconhecida = { f: pre(c).f, sem_decisao: pre(c).vazio }; assert.ok(r.agenda_desconhecida.sem_decisao.includes(16)); diz("PF-05", r);
});
test("PF-06 o preflight é só leitura e, rodado por quem não é dono, dá erro ou diz PARAR; nunca mostra como livre uma Central que a pessoa não enxerga (RLS)", async () => {
  prep(); const b = await novo({ molde: "s5g", janela: null }), a = foto(b.db), papel = "lab_" + randomBytes(4).toString("hex"), como = (...s) => { try { return roda(b.db, "set role " + papel, "begin read only", ...s, "commit"); } catch (e) { return e.message; } }; assert.throws(() => roda(b.db, "begin read only", "delete from pts_hml.alertas", "commit"), /read-only/);
  pre(b.db); igual(foto(b.db), a); q(b.db, `create role ${papel}; grant pg_read_all_data to ${papel}`); const sem = como(PRE); q(b.db, `grant execute on all functions in schema pts_hml to ${papel}; grant usage on schema pts_hml, cron to ${papel}; alter table pts_hml.ordens enable row level security`);
  const com = como(PRE).split("\n").find((z) => z.startsWith("2|")) ?? como(PRE); q(b.db, `drop owned by ${papel}; drop role ${papel}`); diz("PF-06", { sem_permissao: sem.slice(0, 60), so_leitura: com.split("|")[2] === "f" ? "PARAR" : com }); assert.match(sem, /permission denied/); assert.equal(com.split("|")[2], "f");
});

// ---------- travas e estado em curso no momento da instalação
const exec = (db, s, env = {}) => new Promise((ok) => execFile(cmd, [...arg, "-d", db, "-At", "-q", "-v", "ON_ERROR_STOP=1", ...s], { encoding: "utf8", env: { ...process.env, ...env } }, (e, so, se) => ok(e ? (/ERROR:\s+(.*)/.exec(se) || [, se])[1] : null)));
test("PF-07 Central ocupada na hora do passo: com lock_timeout de 3 s, ida e volta desistem inteiras, sem mudar nada, e passam quando a Central fica livre; sem ele, o arquivo fica esperando", async () => {
  const r = {}, LT = { PGOPTIONS: "-c lock_timeout=3s" };
  await Promise.all([["s0", IDA[0]], ["s0", IDA[1]], ["s0", IDA[2]], ["s0g", VOLTA[0]], ["s0g", VOLTA[1]], ["s0g", VOLTA[2]]].map(async ([m, f]) => { const db = clone(m), a = foto(db);
    const ocupa = exec(db, ["-c", "begin; update pts_hml.ordens set texto = texto where false; lock table pts_hml.ordem_atividade, pts_hml.acionamentos_central, pts_hml.ordens in row exclusive mode; select pg_sleep(5); commit"]); await new Promise((z) => setTimeout(z, 700));
    const e = await exec(db, ["-f", `${PECAS}/${f}.sql`], LT); await ocupa; const intacta = dif(foto(db), a).length === 0, depois = arq(db, f, LT); r[f.split("/")[1]] = { desistiu: /lock timeout/.test(e), intacta, depois }; }));
  const db = clone("s0"), ocupa = exec(db, ["-c", "begin; lock table pts_hml.ordens in row exclusive mode; select pg_sleep(4); commit"]); await new Promise((z) => setTimeout(z, 700)); const t = Date.now(); assert.equal(await exec(db, ["-f", `${PECAS}/${IDA[0]}.sql`]), null); r.sem_lock_timeout_esperou = Date.now() - t > 2500; await ocupa;
  diz("PF-07", r); for (const [k, v] of Object.entries(r)) if (typeof v === "object") assert.deepEqual(v, { desistiu: true, intacta: true, depois: null }, k); assert.equal(r.sem_lock_timeout_esperou, true);
});
const fase = async (b, codigo, f, sessao, detalhe = "", emissor = D1) => { try { return (await b.central("fase", { emissor, codigo, fase: f, detalhe, sessao })).status; } catch (e) { return e.message; } };
const c = (v) => (v === 201 ? 201 : /vencida às|venceu às/.test(v) ? "vencida" : /outra sessão/.test(v) ? "outra sessão" : /recebimento válido/.test(v) ? "sem recebimento" : /encerrada/.test(v) ? "encerrada" : v);
const entrega = (k) => `feito\nENTREGA: repo=rf-sistemas/solutions-estudio ramo=entrega/${k.toLowerCase()} commit=${"a".repeat(40)}`;
const exe = (b, n, mais = {}) => emitir(b, { para: D1, tipo: "executar", texto: `[finalidade: entrega-${n}] faça`, ...mais });
const pronto = async (molde, janela = { [D1]: 6 }) => { prep(); const b = await novo({ molde, janela: null }); if (q(b.db, "select pts_hml.cfg('d1_intervalo_por_conclusao') is not null") === "t") tudo(b.db, ["lote1/4_ligar"]); const r = await abrir(b, janela, [TSK]); assert.equal(r.status, 201, JSON.stringify(r)); return b; };
const nac = (b, o) => Number(b.run(`select count(*) from pts_hml.acionamentos_central where ordem = ${o.id}`)), marcada = (b, o) => b.run(`select reacionar from pts_hml.ordens where id = ${o.id}`) === "t";
test("PF-08 os instaladores aceitam janela aberta e ordem em curso; é o preflight que para. Ordem que duas sessões já relataram: a PN-10 instalada no meio deixa a 2ª, que trabalha, sem poder concluir", async () => {
  const b = await pronto("s3"), x = await exe(b, 1); assert.equal(await fase(b, x.codigo, "recebida", U1, "ok"), 201); assert.equal(await fase(b, x.codigo, "recebida", U2, "ok"), 201); assert.equal(await fase(b, x.codigo, "execucao", U2, "x"), 201);
  const p = pre(b.db).f; tudo(b.db, IDA); const r = { preflight: p, instalou: true, segunda_conclui: c(await fase(b, x.codigo, "conclusao", U2, entrega(x.codigo))), primeira_conclui: c(await fase(b, x.codigo, "conclusao", U1, entrega(x.codigo))) };
  diz("PF-08", r); assert.deepEqual(r, { preflight: [3, 4], instalou: true, segunda_conclui: "outra sessão", primeira_conclui: 201 });
});
test("PF-09 voltar as guardas com uma ordem do D3 em retomada segurada pela marca: o defeito antigo volta (a ordem fica calada). O preflight para antes; com a Central parada, a volta não deixa ordem presa", async () => {
  const b = await pronto("s3g", { [D3]: 2 }), x = await emitir(b, { texto: "[finalidade: auditoria-1] audite" }); assert.equal(x.ac?.acionado, true); b.run("update pts_hml.config set valor = jsonb_set(valor, '{ativo}', 'false') where chave = 'd3_despertar'"); passar(b, 21); await ciclo(b);
  const com = { marcada: marcada(b, x), preflight: pre(b.db).f }; tudo(b.db, VOLTA); await ciclo(b); const sem = { estado: est(b, x.codigo), marcada: marcada(b, x), alertas: Number(b.run(`select count(*) from pts_hml.alertas where ordem = ${x.id} and tipo <> 'sem_recebida'`)), preflight: pre(b.db).f };
  diz("PF-09", { com, depois_da_volta: sem }); assert.deepEqual(com, { marcada: true, preflight: [3, 5] }); assert.deepEqual(sem, { estado: "pendente", marcada: false, alertas: 0, preflight: [3, 7] });
});
test("PF-10 pn05b_volta e pn10_volta não conferem versão: apagam uma guarda mais nova sem avisar (a da E-1 para). O preflight é a conferência que falta", () => {
  const db = clone("s3g"); q(db, `do $x$ begin execute replace(pg_get_functiondef('pts_hml.d1_sessao_efetiva()'::regprocedure), 'declare ', E'-- mais nova\\ndeclare '); execute replace(pg_get_functiondef('pts_hml.d1_retomada_limpa_grava()'::regprocedure), 'begin', E'begin -- mais nova\\n'); end $x$`);
  const p = pre(db); const r = { preflight: p.f, lido: p.lido(17).match(/OUTRA VERSÃO/g)?.length, pn10_volta: arq(db, VOLTA[1]), pn05b_volta: arq(db, VOLTA[2]) }; diz("PF-10", r); assert.deepEqual(r, { preflight: [17, 17], lido: 2, pn10_volta: null, pn05b_volta: null });
});

// ---------- comportamento do conjunto completo (s5g: Lote 1 ligado + SQL da v31 + C-8 inerte + três guardas)
test("PF-11 banco completo: D1 e D3 de ponta a ponta, duas ordens seguidas de cada sem espera, uma sessão por ordem, um acionamento por ordem", async () => {
  const b = await pronto("s5g", { [D1]: 4, [D3]: 4 }), n = {};
  for (const i of [1, 2]) { const x = await exe(b, i), a = await emitir(b, { texto: `[finalidade: auditoria-${i}] audite` }); assert.equal(x.ac?.acionado, true, "D1 " + i); assert.equal(a.ac?.acionado, true, "D3 " + i);
    for (const [f, d] of [["recebida", "ok"], ["sessao_iniciada", "x"], ["execucao", "x"], ["conclusao", entrega(x.codigo)]]) assert.equal(await fase(b, x.codigo, f, i === 1 ? U1 : U2, d), 201, f); assert.deepEqual((await rotinaD3(b, a.codigo, { sessao: "s-" + i, conclusao: "PARECER: APROVADO (laboratório)" })).st, [201, 201, 201, 201]); n[i] = [nac(b, x), nac(b, a)]; }
  await b.jan("encerrar", { motivo: "fim (lab)" }); const p = pre(b.db); diz("PF-11", { acionamentos: n, preflight: p.f }); assert.deepEqual(n, { 1: [1, 1], 2: [1, 1] }); assert.deepEqual(p.f, []);
});
test("PF-12 vencimento com tudo instalado (validade.sql + PN-10 + P-1 + vigia do conjunto): vencida não anda nem conclui; o impedimento tardio só entra pela sessão dona; o de outra sessão é recusado e quem libera o D1 é o vigia", async () => {
  const r = {}; for (const quem of ["dona", "outra"]) { const b = await pronto("s5g"), x = await exe(b, 1), y = await exe(b, 2); assert.equal(est(b, y.codigo), "pendente"); for (const f of ["recebida", "execucao"]) assert.equal(await fase(b, x.codigo, f, U1, "x"), 201);
    b.run(REP + `update pts_hml.ordens set expira_em = now() - interval '11 min' where id = ${x.id}`); const o = { execucao: c(await fase(b, x.codigo, "execucao", U1, "x")), conclusao: c(await fase(b, x.codigo, "conclusao", U1, entrega(x.codigo))), impedimento: c(await fase(b, x.codigo, "impedimento", quem === "dona" ? U1 : U2, "commit salvo")) };
    o.vigia = Number(b.run("select pts_hml.d1_vencida_ciclo()")); o.estado = est(b, x.codigo); passar(b, 11); o.proxima_sai = (await b.d4("acionar_retomada", { id: y.id, quem: "joana" })).acionar; r[quem] = o; }
  diz("PF-12", r); assert.deepEqual(r, { dona: { execucao: "vencida", conclusao: "vencida", impedimento: 201, vigia: 0, estado: "impedida", proxima_sai: true }, outra: { execucao: "vencida", conclusao: "vencida", impedimento: "outra sessão", vigia: 1, estado: "impedida", proxima_sai: true } });
});
test("PF-13 v31 e PN-05b: a operação diz acionar_pendente para a 2ª ordem; retomar com o agente ocupado não aciona, não impede e não grava acionamento; livre, sai uma vez", async () => {
  const b = await pronto("s5g"), x = await exe(b, 1), y = await exe(b, 2), sit = () => JSON.parse(b.run(`select joana_op.ordem_situacao('${y.codigo}')`)), tenta = () => b.d4("acionar_retomada", { id: y.id, quem: "joana" }).then((z) => z.acionar === true, () => false);
  const o = { pendente: sit().acionar_pendente, ocupado: await tenta(), estado: est(b, y.codigo), acionamentos: nac(b, y) }; for (const [f, d] of [["recebida", "ok"], ["execucao", "x"], ["conclusao", entrega(x.codigo)]]) assert.equal(await fase(b, x.codigo, f, U1, d), 201);
  o.livre = await tenta(); o.depois = sit().acionar_pendente; o.de_novo = await tenta(); o.total = nac(b, y); diz("PF-13", o); assert.deepEqual(o, { pendente: true, ocupado: false, estado: "pendente", acionamentos: 0, livre: true, depois: false, de_novo: false, total: 1 });
});
test("PF-14 travas das peças juntas: conclusão, impedimento, vigias e ciclo da Central ao mesmo tempo, 6 rodadas — nenhum impasse e um só desfecho por ordem", async () => {
  const r = []; const b = await pronto("s5g", { [D1]: 6 }); for (let i = 1; i <= 6; i++) { const x = await exe(b, i); if (!x.ac?.acionado) { passar(b, 11); assert.equal((await b.d4("acionar_retomada", { id: x.id, quem: "joana" })).acionar, true); } for (const f of ["recebida", "execucao"]) assert.equal(await fase(b, x.codigo, f, U1, "x"), 201);
    const s = await Promise.all([fase(b, x.codigo, "conclusao", U1, entrega(x.codigo)), fase(b, x.codigo, "impedimento", U1, "y"), fase(b, x.codigo, "conclusao", U1, entrega(x.codigo)), ...["pts_hml.central_ciclo()", "pts_hml.d1_vencida_ciclo()", "pts_hml.d3_parada_ciclo()", "pts_hml.d1_d3_espera_ciclo()"].map((f) => exec(b.db, ["-c", `select ${f}`]))]);
    assert.ok(!s.some((z) => /deadlock/.test(String(z))), JSON.stringify(s)); const n = Number(b.run(`select count(*) from pts_hml.ordem_atividade where ordem = ${x.id} and fase = 'conclusao'`)); assert.ok(n <= 1); r.push(est(b, x.codigo) + ":" + n); assert.ok(["concluida", "impedida"].includes(est(b, x.codigo))); }
  diz("PF-14", r);
});
test("PF-15 com o prazo por agente do HML (reconstrução de 1e59dea: D3 com 45 min): a retomada do D3 com as guardas sai uma vez, depois dos 45 min; a guarda não depende do prazo de 20", async () => {
  const b = await pronto("s3g", { [D3]: 2 }); assert.equal(arq(b.db, PRAZO_HML), null); const x = await emitir(b, { texto: "[finalidade: auditoria-1] audite", validade: 600 }), y = await emitir(b, { texto: "[finalidade: auditoria-2] audite", validade: 600 }); const o = {};
  passar(b, 21); await ciclo(b); o.aos_21 = nac(b, x); passar(b, 25); await ciclo(b); await ciclo(b); o.aos_46 = nac(b, x); o.x = est(b, x.codigo); o.y = est(b, y.codigo); o.preflight_ciclo = pre(b.db).f.includes(9); diz("PF-15", o); assert.deepEqual(o, { aos_21: 1, aos_46: 2, x: "acionada", y: "pendente", preflight_ciclo: true });
});

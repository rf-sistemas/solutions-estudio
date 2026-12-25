// Guardas PN-05b e PN-10 (D1, parecer D5 S-1 a S-4 sobre 6a17111). Roda em TRÊS cenários de banco (CENARIO=molde: HML relatado com S20 e
// piloto; ritmo: molde + ritmo ligado; p1ritmo: molde + P-1 + ritmo + conjunto, ritmo ligado). Cada caso compara SEM guarda e COM guarda(s): _sem, _05 (só PN-05b), _10 (só PN-10), "" (as duas), _ant (as duas, PN-05b de 892f546).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
const { X, RITMO, PSQL, G, CENARIO = "molde" } = process.env, [cmd, ...arg] = PSQL.split(" ");
const { novo, abrir, emitir, ciclo, passar, rotinaD3, prep, est, C: EDGE, K, D3, TSK } = await import(X + "/apoio.mjs");
const D1 = "dev1-claude", U1 = "4de8b804-8e6c-5b7e-b480-3b0443c3a8ef", U2 = "5791cc39-e21a-54d8-a213-77ab49cf0b4d", RUN = (n) => `https://github.com/rf-sistemas/solutions-estudio/actions/runs/5172${n}`;
const sqlF = (b, f) => execFileSync(cmd, [...arg, "-d", b.db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", `${G}/${f}`], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const pronto = async (suf, janela = { [D1]: 6 }) => { prep(); const b = await novo({ molde: CENARIO + suf, janela: null });
  if (CENARIO !== "molde") execFileSync(cmd, [...arg, "-d", b.db, "-q", "-v", "ON_ERROR_STOP=1", "-f", `${RITMO}/ligar.sql`], { stdio: "ignore" });
  const r = await abrir(b, janela, [TSK]); assert.equal(r.status, 201, JSON.stringify(r)); return b; };
const exe = (b, n) => emitir(b, { para: D1, tipo: "executar", texto: `[finalidade: entrega-${n}] faça` });
const fase = async (b, codigo, f, sessao, detalhe = "", emissor = D1) => { try { return (await b.central("fase", { emissor, codigo, fase: f, detalhe, sessao })).status; } catch (e) { return e.message.replace(/ \(.*$/, "").slice(0, 120); } };
const ativas = (b) => b.run(`select coalesce(string_agg(ordem_id || ':' || estado, ',' order by id), '') from pts_hml.ordens where para = '${D1}' and tipo <> 'controle' and estado in ('acionada','recebida','em_execucao')`).split(",").filter(Boolean);
const nf = (b, cod, f) => Number(b.run(`select count(*) from pts_hml.ordem_atividade a join pts_hml.ordens o on o.id = a.ordem where o.ordem_id = '${cod}' and a.fase = '${f}' and a.por <> 'central'`));
const nac = (b, cod) => Number(b.run(`select count(*) from pts_hml.acionamentos_central x join pts_hml.ordens o on o.id = x.ordem where o.ordem_id = '${cod}'`));
const entrega = (c) => `feito\nENTREGA: repo=rf-sistemas/solutions-estudio ramo=entrega/${c.toLowerCase()} commit=${"a".repeat(40)}`;
const diz = (k, o) => console.log(`${k} [${CENARIO}] ${JSON.stringify(o)}`);
const C = (v) => (typeof v === "string" && v.startsWith("central: ") ? "recusada" : v);   // resumo: 201 ou recusada pela Central
const resumo = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, C(v)]));

// ---------- PN-05b
async function pn05(suf) {
  const b = await pronto(suf), x = await exe(b, 1); assert.equal(x.ac?.acionado, true); passar(b, 21); b.run("select pts_hml.central_ciclo()");
  assert.equal(est(b, x.codigo), "pendente"); const y = await exe(b, 2), re = await ciclo(b);
  return { b, x, y, y_acionada: y.ac?.acionado === true, motivo: y.ac?.motivo ?? null, x_reacionada: re.some((r) => r.acionado), ativas: ativas(b).length, estado_y: est(b, y.codigo) };
}
test("GS-01 PN-05b: durante a retomada pendente, a 2ª finalidade não é acionada; fica pendente sem impedimento; só a 1ª é reacionada (sem guarda: duas acionadas)", async () => {
  const a = await pn05("_sem"), d = await pn05(""); diz("GS-01", { sem: { y: a.y_acionada, ativas: a.ativas }, com: { y: d.y_acionada, motivo: d.motivo, ativas: d.ativas, estado_y: d.estado_y, x_reacionada: d.x_reacionada } });
  assert.equal(a.ativas, 2); assert.equal(d.y_acionada, false); assert.match(String(d.motivo), /ocupado/); assert.equal(d.x_reacionada, true); assert.equal(d.ativas, 1); assert.equal(d.estado_y, "pendente");
});
test("GS-02 PN-05b: concluída a 1ª, a 2ª sai pela retomada segura", async () => {
  const d = await pn05(""), b = d.b; for (const [f, det] of [["recebida", ""], ["sessao_iniciada", "início"], ["execucao", "início"]]) assert.equal(await fase(b, d.x.codigo, f, U1, det), 201);
  assert.equal(await fase(b, d.x.codigo, "conclusao", U1, entrega(d.x.codigo)), 201); passar(b, 11);
  const r = await b.d4("acionar_retomada", { id: d.y.id, quem: "joana" }); diz("GS-02", { acionar: r.acionar, ativas: ativas(b) }); assert.equal(r.acionar, true); assert.deepEqual(ativas(b), [d.y.codigo + ":acionada"]);
});
test("GS-03 PN-05b concorrência: duas pendentes retomadas ao mesmo tempo — sai uma só", async () => {
  const b = await pronto(""), x = await exe(b, 1); for (const f of ["recebida", "execucao"]) await fase(b, x.codigo, f, U1, "x"); await fase(b, x.codigo, "conclusao", U1, entrega(x.codigo));
  const y1 = await exe(b, 2), y2 = await exe(b, 3); passar(b, 11); const s = await Promise.all([y1, y2].map((y) => b.d4("acionar_retomada", { id: y.id, quem: "joana" }).catch((e) => ({ erro: e.message }))));
  diz("GS-03", { acionadas: s.filter((z) => z.acionar).length, ativas: ativas(b).length }); assert.equal(ativas(b).length, 1);
});

// ---------- PN-10
test("GS-04 S-1 sessão real: a chave é a sessão, não a execução do GitHub (unidade de d1_sessao_chave)", async () => {
  const b = await pronto(""), q = (s, d) => b.run(`select coalesce(pts_hml.d1_sessao_chave(${s === null ? "null" : `'${s}'`}, '${d}'), '∅')`);
  const casos = [[RUN(1), "sessão " + U1, U1], [RUN(1), "Sessão " + U1 + ": entrega", U1], [RUN(1), "ordem conferida", "∅"], [U2, "sessão " + U1, U2], ["session_abc123", "", "abc123"],
    ["cse_019f95wBKAubPgZJF7N61DPF", "", "019f95wBKAubPgZJF7N61DPF"], [null, "sessao: cse_ABCDEF12", "ABCDEF12"], ["", "nada", "∅"], [RUN(9), "possessão " + U1, "∅"],
    ["49339969067", "", "∅"], ["gha-49339969067", "sessão " + U1, U1], ["github.com/x/y/actions/runs/1", "", "∅"]];
  const r = casos.map(([s, d, e]) => [q(s, d), e]); diz("GS-04", r.map(([v]) => v)); for (const [v, e] of r) assert.equal(v, e);
});
test("GS-30 alinhamento com a A8 do D8 (e3ecde0): session_X e cse_X são a mesma sessão, do recebimento à conclusão; outra session_ é recusada; só o número da execução não vira dona", async () => {
  const { b, c } = await d1Novo(""), o = { rec: await fase(b, c, "recebida", "session_019f95wXyZ", "ok"), ini: await fase(b, c, "sessao_iniciada", "cse_019f95wXyZ", "início"), outra: await fase(b, c, "execucao", "session_OUTRA01", "x"),
    numero: await fase(b, c, "execucao", "49339969067", "x"), exe: await fase(b, c, "execucao", "session_019f95wXyZ", "x"), fim: await fase(b, c, "conclusao", "cse_019f95wXyZ", entrega(c)) };
  const n = await d1Novo(""), p = { rec: await fase(n.b, n.c, "recebida", "gha-49339969067", "ok"), ini: await fase(n.b, n.c, "sessao_iniciada", U1, "início"), fim: await fase(n.b, n.c, "conclusao", U1, entrega(n.c)) };
  diz("GS-30", { formatos: resumo(o), numero: resumo(p) }); assert.deepEqual(resumo(o), { rec: 201, ini: 201, outra: "recusada", numero: "recusada", exe: 201, fim: 201 }); assert.deepEqual(resumo(p), { rec: 201, ini: 201, fim: 201 });
});
async function d1Novo(suf) { const b = await pronto(suf), x = await exe(b, 1); assert.equal(x.ac?.acionado, true); return { b, c: x.codigo }; }
test("GS-05 S-2 ponte nova (sessão real no campo): 2ª recebida de outra sessão e fases dela recusadas; a dona repete e conclui (sem guarda: tudo aceito)", async () => {
  const r = {};
  for (const suf of ["_sem", ""]) { const { b, c } = await d1Novo(suf);
    const o = { rec_A: await fase(b, c, "recebida", U1, "ordem conferida"), rec_B: await fase(b, c, "recebida", U2, "ordem conferida"), ini_B: await fase(b, c, "sessao_iniciada", U2, "início"),
      rep_A: await fase(b, c, "recebida", U1, "de novo"), ini_A: await fase(b, c, "sessao_iniciada", U1, "início"), exe_B: await fase(b, c, "execucao", U2, "x"), imp_B: await fase(b, c, "impedimento", U2, "intruso"),
      exe_A: await fase(b, c, "execucao", U1, "x"), fim_A: await fase(b, c, "conclusao", U1, entrega(c)) };
    r[suf || "com"] = resumo(o); r[(suf || "com") + "_estado"] = est(b, c); }
  diz("GS-05", r);
  assert.equal(r._sem.rec_B, 201, "sem guarda a 2ª sessão recebe"); assert.equal(r._sem.imp_B, 201);
  assert.deepEqual(r.com, { rec_A: 201, rec_B: "recusada", ini_B: "recusada", rep_A: 201, ini_A: 201, exe_B: "recusada", imp_B: "recusada", exe_A: 201, fim_A: 201 }); assert.equal(r.com_estado, "concluida");
});
test("GS-06 S-1/S-2 ponte antiga (execução no campo, sessão no detalhe, run muda a cada fase): fica a sessão do detalhe; outra sessão e fase sem sessão são recusadas", async () => {
  const { b, c } = await d1Novo(""), o = {
    rec: await fase(b, c, "recebida", RUN(1), "ordem conferida pela ponte (assinatura e validade), pode_executar=true"),
    rec2_sem_sessao: await fase(b, c, "recebida", RUN(2), "ordem conferida"),
    ini_U1: await fase(b, c, "sessao_iniciada", RUN(3), "sessão " + U1), ini_U2: await fase(b, c, "sessao_iniciada", RUN(4), "sessão " + U2),
    exe_U1_outro_run: await fase(b, c, "execucao", RUN(5), "sessão " + U1 + " · início do trabalho"), imp_U2: await fase(b, c, "impedimento", RUN(6), "sessão " + U2 + " parou"),
    fim_sem_sessao: await fase(b, c, "conclusao", RUN(7), entrega(c)), fim_U1: await fase(b, c, "conclusao", RUN(8), "Sessão " + U1 + ". " + entrega(c)) };
  diz("GS-06", resumo(o));
  assert.deepEqual(resumo(o), { rec: 201, rec2_sem_sessao: "recusada", ini_U1: 201, ini_U2: "recusada", exe_U1_outro_run: 201, imp_U2: "recusada", fim_sem_sessao: "recusada", fim_U1: 201 });
  assert.match(String(o.fim_sem_sessao), /sem a sessão real/); assert.equal(est(b, c), "concluida");
});
test("GS-07 S-2 vínculo desde o recebimento: a sessão que recebe é a dona mesmo antes de 'sessão iniciada'; um intruso não 'pega' a ordem pela sessão iniciada; fase da Central (sem sessão) segue", async () => {
  const { b, c } = await d1Novo(""); const o = { rec_A: await fase(b, c, "recebida", U1, "ok"), ini_B: await fase(b, c, "sessao_iniciada", U2, "início"), ini_A: await fase(b, c, "sessao_iniciada", U1, "início") };
  let central = "ok"; try { b.run(`select pts_hml._fase(id, para, 'impedimento', 'parada pela Central (lab)', null, 'central') from pts_hml.ordens where ordem_id = '${c}'`); } catch { central = "recusada"; }
  diz("GS-07", { ...resumo(o), fase_da_central_sem_sessao: central }); assert.equal(o.rec_A, 201); assert.equal(C(o.ini_B), "recusada"); assert.equal(o.ini_A, 201); assert.equal(central, "ok");
});
test("GS-08 S-3 concorrência: três sessões recebem a mesma ordem AO MESMO TEMPO (corrida alargada) — fica uma só (sem guarda: três)", async () => {
  const r = {};
  for (const suf of ["_sem", ""]) { const { b, c } = await d1Novo(suf);
    b.run("create function pts_hml.lab_lenta() returns trigger language plpgsql as $$ begin perform pg_sleep(0.5); return new; end $$; create trigger zz_lab_lenta before insert on pts_hml.ordem_atividade for each row when (new.fase = 'recebida') execute function pts_hml.lab_lenta()");
    const s = await Promise.all([U1, U2, "cse_TERCEIRA01"].map((u) => fase(b, c, "recebida", u, "ordem conferida")));
    r[suf || "com"] = { aceitas: s.filter((v) => v === 201).length, recebidas: nf(b, c, "recebida") }; }
  diz("GS-08", r); assert.equal(r._sem.recebidas, 3, "a corrida acontece sem a guarda"); assert.deepEqual(r.com, { aceitas: 1, recebidas: 1 });
});
test("GS-09 retomada automática legítima: sem sessão em 20 min a ordem é reacionada e a NOVA sessão é a dona; a sessão antiga que acorda depois é recusada", async () => {
  const { b, c } = await d1Novo(""); passar(b, 21); const re = await ciclo(b); assert.equal(re[0]?.acionado, true); assert.equal(nac(b, c), 2);
  const o = { nova: await fase(b, c, "recebida", U2, "ok"), antiga: await fase(b, c, "recebida", U1, "ok"), ini_nova: await fase(b, c, "sessao_iniciada", U2, "início"), exe_antiga: await fase(b, c, "execucao", U1, "x") };
  diz("GS-09", resumo(o)); assert.equal(o.nova, 201); assert.equal(C(o.antiga), "recusada"); assert.equal(o.ini_nova, 201); assert.equal(C(o.exe_antiga), "recusada");
});
test("GS-10 reabertura legítima: ordem impedida e reaberta começa outro ciclo — a nova sessão recebe e conclui; a sessão do ciclo anterior fica de fora", async () => {
  const { b, c } = await d1Novo(""); assert.equal(await fase(b, c, "recebida", U1, "ok"), 201); assert.equal(await fase(b, c, "impedimento", U1, "falta X"), 201);
  b.run(`select pts_hml._fase(id, para, 'retomada', 'reaberta pelo Renato (lab)', null, 'renato.couto') from pts_hml.ordens where ordem_id = '${c}'`);
  const o = { nova: await fase(b, c, "recebida", U2, "ok"), velha: await fase(b, c, "execucao", U1, "x"), fim_nova: await fase(b, c, "conclusao", U2, entrega(c)) };
  diz("GS-10", resumo(o)); assert.equal(o.nova, 201); assert.equal(C(o.velha), "recusada"); assert.equal(o.fim_nova, 201);
});
test("GS-11 retomada automática preservada de ponta a ponta: reaciona 1 vez; sem sessão de novo, impedimento e decisão (sem guarda = com guarda)", async () => {
  const r = {};
  for (const suf of ["_sem", ""]) { const { b, c } = await d1Novo(suf); passar(b, 21); const c1 = await ciclo(b); passar(b, 21); await ciclo(b);
    r[suf || "com"] = { reacionada: c1.some((z) => z.acionado), acionamentos: nac(b, c), estado: est(b, c), decisao: b.run(`select count(*) from pts_hml.decisoes where motivo = 'agente_parado' and decidido_em is null`) }; }
  diz("GS-11", r); assert.deepEqual(r.com, r._sem); assert.equal(r.com.reacionada, true); assert.equal(r.com.estado, "impedida");
});
test("GS-12 canal direto do D3 (sessão estável) preservado: a dona conclui, outra sessão é recusada como antes", async () => {
  const r = {};
  for (const suf of ["_sem", ""]) { const b = await pronto(suf, { [D3]: 1 }), x = await emitir(b, { texto: "[finalidade: auditoria-1] audite" }); assert.equal(x.ac?.acionado, true);
    const s1 = await rotinaD3(b, x.codigo, { sessao: "s-1", conclusao: "PARECER: APROVADO (laboratório)" }), s2 = await rotinaD3(b, x.codigo, { ate: "recebida", sessao: "s-2" });
    r[suf || "com"] = { s1: s1.st, s2: s2.st ?? s2.vista, estado: est(b, x.codigo) }; }
  diz("GS-12", r); assert.deepEqual(r.com, r._sem); assert.equal(r.com.estado, "concluida");
});

// ---------- S-4 separação
test("GS-13 S-4 só PN-10 instalada: PN-10 corrigida e PN-05b continua com o defeito (prova de que são independentes)", async () => {
  const p = await pn05("_10"), { b, c } = await d1Novo("_10"); const a = await fase(b, c, "recebida", U1, "ok"), z = await fase(b, c, "recebida", U2, "ok");
  diz("GS-13", { pn05_ativas: p.ativas, rec_A: a, rec_B: C(z) }); assert.equal(p.ativas, 2); assert.equal(a, 201); assert.equal(C(z), "recusada");
});
test("GS-14 S-4 só PN-05b instalada: PN-05b corrigida e PN-10 continua com o defeito", async () => {
  const p = await pn05("_05"), { b, c } = await d1Novo("_05"); const a = await fase(b, c, "recebida", U1, "ok"), z = await fase(b, c, "recebida", U2, "ok");
  diz("GS-14", { pn05_ativas: p.ativas, rec_A: a, rec_B: z }); assert.equal(p.ativas, 1); assert.equal(a, 201); assert.equal(z, 201);
});
const foto = (b) => b.run(`select md5(string_agg(x, '|' order by x)) from (select n.nspname || '.' || p.proname || md5(pg_get_functiondef(p.oid)) || coalesce(p.proacl::text, '') x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('pts_hml', 'public') and p.prokind = 'f' union all select tgrelid::regclass::text || pg_get_triggerdef(oid) || tgenabled::text from pg_trigger where not tgisinternal
  union all select c.oid::regclass::text || c.relkind::text || coalesce(c.relacl::text, '') from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('pts_hml', 'public')) t`);
test("GS-15 S-4 instalação e volta independentes, nas duas ordens: tirar uma deixa o banco igual ao de só a outra; tirar as duas = sem guarda; reinstalar por cima é recusado", async () => {
  prep(); const [sem, so05, so10, ambas] = await Promise.all(["_sem", "_05", "_10", "_2g"].map((s) => novo({ molde: CENARIO + s, janela: null }))), F = { sem: foto(sem), so05: foto(so05), so10: foto(so10) };
  assert.equal(new Set(Object.values(F)).size, 3); assert.throws(() => sqlF(ambas, "pn05b.sql")); assert.throws(() => sqlF(ambas, "pn10.sql"));
  sqlF(ambas, "pn10_volta.sql"); const a1 = foto(ambas); sqlF(ambas, "pn05b_volta.sql"); const a2 = foto(ambas);
  sqlF(ambas, "pn05b.sql"); sqlF(ambas, "pn10.sql"); sqlF(ambas, "pn05b_volta.sql"); const b1 = foto(ambas); sqlF(ambas, "pn10_volta.sql"); const b2 = foto(ambas);
  diz("GS-15", { pn10_fora_igual_so05: a1 === F.so05, tudo_fora_igual_sem: a2 === F.sem, pn05b_fora_igual_so10: b1 === F.so10, tudo_fora_de_novo: b2 === F.sem });
  assert.equal(a1, F.so05); assert.equal(a2, F.sem); assert.equal(b1, F.so10); assert.equal(b2, F.sem);
});

// ---------- S-4 sobre 892f546: o intervalo entre a Edge LIMPAR a marca (reacionado) e DISPARAR (acionar), que são duas transações.
// Os passos do ciclo da Edge (index.ts, POST /pts/v1/central/ciclo) um a um, com o central.ts real, para entrar no meio.
// envelhecer = passar() + criada_em: numa ordem real de 21 min a reserva do S20 (emitida há menos de 2 min) já acabou; sem isto ela esconderia o defeito.
const envelhecer = (b, min) => { passar(b, min); b.run(`set session_replication_role = replica; update pts_hml.ordens set criada_em = criada_em - interval '${min} min'`); };
const marcar = (b) => b.run("select pts_hml.central_ciclo()");
const limpar = async (b, cod) => { const o = (await b.v57("reacionar_lista")).find((z) => z.ordem_id === cod); assert.ok(o, "a ordem está na lista da Edge");
  assert.equal((await K.conferirOrdem(o.ord, o.assinatura, await EDGE.contexto())).ok, true); await b.v57("reacionado", { id: o.id }); return o.id; };
const disparar = (b, id) => { EDGE.ligarJanela(b.jan); return EDGE.acionar(b.central, id, { reacionamento: true }); };
const alertas = (b, cod) => Number(b.run(`select count(*) from pts_hml.alertas a join pts_hml.ordens o on o.id = a.ordem where o.ordem_id = '${cod}'`));
const mudo = (b, x) => est(b, x.codigo) === "pendente" && b.run(`select reacionar from pts_hml.ordens where id = ${x.id}`) === "f" && alertas(b, x.codigo) === 0;   // pendente, sem marca e sem alerta
async function retomando(suf, { atraso = 0, janela } = {}) {   // X acionada, 21 min sem sessão, o cron marca; a Edge limpa (depois do atraso)
  const b = await pronto(suf, janela), x = await exe(b, 1); assert.equal(x.ac?.acionado, true); envelhecer(b, 21); marcar(b); if (atraso) envelhecer(b, atraso);
  assert.equal(b.run(`select estado || reacionar || reacionamentos from pts_hml.ordens where id = ${x.id}`), "pendentetrue1"); await limpar(b, x.codigo); return { b, x }; }
async function sg03(suf, op) { const { b, x } = await retomando(suf, op), y = await exe(b, 2), rx = await disparar(b, x.id);
  return { b, x, y, r: { y: y.ac?.acionado === true, estado_y: est(b, y.codigo), x: rx.acionado, estado_x: est(b, x.codigo), x_muda: mudo(b, x), acionamentos_x: nac(b, x.codigo), ativas: ativas(b).length } }; }
const BOM = { y: false, estado_y: "pendente", x: true, estado_x: "acionada", x_muda: false, acionamentos_x: 2, ativas: 1 }, RUIM = { y: true, estado_y: "acionada", x: false, estado_x: "pendente", x_muda: true, acionamentos_x: 1, ativas: 1 };
test("GS-16 S-4 (roteiro SG-03): Y tentada entre a limpeza e o redisparo de X é recusada e X é redisparada; concluída X, Y sai (892f546: Y toma a vaga e X fica pendente, sem marca e sem alerta)", async () => {
  const a = await sg03("_ant"), d = await sg03(""), { b, x, y } = d; diz("GS-16", { "892f546": a.r, agora: d.r }); assert.deepEqual(a.r, RUIM); assert.deepEqual(d.r, BOM);
  assert.match(String(y.ac.motivo), /ocupado/); assert.equal(alertas(b, y.codigo), 0);
  for (const f of ["recebida", "sessao_iniciada", "execucao"]) assert.equal(await fase(b, x.codigo, f, U1, "x"), 201); assert.equal(await fase(b, x.codigo, "conclusao", U1, entrega(x.codigo)), 201);
  passar(b, 11); assert.equal((await b.d4("acionar_retomada", { id: y.id, quem: "joana" })).acionar, true); assert.deepEqual(ativas(b), [y.codigo + ":acionada"]);
});
test("GS-17 S-4 com a Edge atrasada (limpa 15 min depois de o cron marcar): a vaga continua reservada, porque o prazo conta da limpeza", async () => {
  const a = await sg03("_ant", { atraso: 15 }), d = await sg03("", { atraso: 15 }); diz("GS-17", { "892f546": a.r, agora: d.r }); assert.deepEqual(a.r, RUIM); assert.deepEqual(d.r, BOM);
});
test("GS-18 S-4 concorrência: no intervalo, o redisparo de X e a retomada de Y saem AO MESMO TEMPO, 4 vezes — X ganha sempre (em 892f546 o resultado depende da corrida)", async () => {
  const rodada = async (suf) => { const b = await pronto(suf), x = await exe(b, 1), y = await exe(b, 2); assert.equal(est(b, y.codigo), "pendente"); envelhecer(b, 21); marcar(b); await limpar(b, x.codigo);
    await Promise.all([b.central("acionar_checar", { id: y.id }).catch((e) => e.message), disparar(b, x.id)]); return ativas(b).join().replace(x.codigo, "X").replace(y.codigo, "Y"); };
  const r = { "892f546": await rodada("_ant"), agora: [] }; for (let i = 0; i < 4; i++) r.agora.push(await rodada(""));   // em série: a Edge simulada tem uma janela global
  diz("GS-18", r); assert.deepEqual(r.agora, Array(4).fill("X:acionada"));
});
test("GS-19 S-4 a reserva tem fim: se a Edge morre depois de limpar, aos 9 min Y ainda espera e aos 11 min Y é acionada (o agente não fica preso)", async () => {
  const r = {}; for (const m of [9, 11]) { const { b } = await retomando(""); b.run(`update pts_hml.d1_retomada_limpa set em = em - interval '${m} min'`); r[m] = (await exe(b, 2)).ac?.acionado === true; }
  diz("GS-19", r); assert.deepEqual(r, { 9: false, 11: true });
});
test("GS-20 S-4 sem trava mútua: duas ordens do mesmo agente em retomada (acionadas antes de a guarda existir) — o ciclo redispara uma, igual a 892f546; nunca nenhuma", async () => {
  const r = {}; for (const suf of ["_ant", ""]) { const b = await pronto(suf), x = await exe(b, 1), y = await exe(b, 2);
    b.run(`set session_replication_role = replica; insert into pts_hml.acionamentos_central (ordem, agente, resultado, status_http, concluido_em) values (${y.id}, '${D1}', 'aceito', 200, now()); update pts_hml.ordens set estado = 'acionada' where id = ${y.id}`);
    assert.equal(ativas(b).length, 2); passar(b, 21); const re = await ciclo(b); r[suf || "com"] = { redisparadas: re.filter((z) => z.acionado).length, ativas: ativas(b).length }; }
  diz("GS-20", r); assert.deepEqual(r.com, { redisparadas: 1, ativas: 1 }); assert.deepEqual(r.com, r._ant);
});
test("GS-21 S-4 a reserva é só a da retomada automática: outro agente (D3) é acionado no intervalo; ordem impedida pela Central com a marca não reserva; reaberta, ela não segura a retomada de outra", async () => {
  const { b, x } = await retomando("", { janela: { [D1]: 6, [D3]: 1 } }), d3 = await emitir(b, { texto: "[finalidade: auditoria-1] audite" }); assert.equal(d3.ac?.acionado, true, "D3 livre"); assert.equal((await disparar(b, x.id)).acionado, true);
  const c = await pronto(""), z = await exe(c, 1); passar(c, 21); marcar(c); await c.central("impedir_reacionamento", { id: z.id, detalhe: "assinatura (lab)" }); assert.equal(est(c, z.codigo), "impedida");
  const reservas = Number(c.run("select count(*) from pts_hml.d1_retomada_limpa")), w = await exe(c, 2); assert.equal(reservas, 0); assert.equal(w.ac?.acionado, true);
  passar(c, 21); marcar(c); c.run(`select pts_hml._fase(id, para, 'retomada', 'reaberta (lab)', null, 'renato.couto') from pts_hml.ordens where id = ${z.id}`); await limpar(c, w.codigo); const rw = await disparar(c, w.id);
  diz("GS-21", { d3: true, impedida_reserva: reservas, retomada_com_outra_reaberta: rw.acionado }); assert.equal(rw.acionado, true);
});

// ---------- E-1 (parecer D5 sobre 1bf281d): uma segunda auditoria não pode segurar a primeira, nem deixar uma delas parada sem alerta
const marca = (b, o) => b.run(`select reacionar from pts_hml.ordens where id = ${o.id}`) === "t";
const ativasDe = (b, ag) => b.run(`select coalesce(string_agg(ordem_id, ',' order by id), '') from pts_hml.ordens where para = '${ag}' and tipo <> 'controle' and estado in ('acionada','recebida','em_execucao')`).split(",").filter(Boolean);
// duas ordens do mesmo agente acionadas (a 2ª por fora do acionamento, como em GS-20: estado anterior à guarda), 21 min sem sessão:
// o cron marca as duas para retomada e o ciclo da Edge processa a lista (ou a ordem pedida: X antes de Y, Y antes de X)
// só o estado (sem linha de acionamento): não gasta a quantidade da janela, que a política do D3 limita a 2
const forcarAcionada = (b, o) => b.run(`set session_replication_role = replica; update pts_hml.ordens set estado = 'acionada' where id = ${o.id}`);
async function duas(suf, ag, ordem = "lista") {
  const b = await pronto(suf, { [ag]: ag === D3 ? 2 : 6 }), em = (n) => (ag === D3 ? emitir(b, { texto: `[finalidade: auditoria-${n}] audite` }) : exe(b, n));
  const x = await em(1); assert.equal(x.ac?.acionado, true); const y = await em(2); if (est(b, y.codigo) !== "acionada") forcarAcionada(b, y);
  passar(b, 21);
  if (ordem === "lista") await ciclo(b);
  else { marcar(b); assert.equal(marca(b, x) && marca(b, y), true, "o cron marcou as duas"); EDGE.ligarJanela(b.jan);
    for (const o of ordem === "y-primeiro" ? [y, x] : [x, y]) { await b.v57("reacionado", { id: o.id }); await EDGE.acionar(b.central, o.id, { reacionamento: true }).catch(() => null); } }
  const v = { ativas: ativasDe(b, ag).map((c) => (c === x.codigo ? "X" : "Y")), acion_x: nac(b, x.codigo), acion_y: nac(b, y.codigo), x_muda: mudo(b, x), y_muda: mudo(b, y), y_marcada: marca(b, y) };
  return { b, x, y, v };
}
const E1_BOM = { ativas: ["X"], acion_x: 2, acion_y: 0, x_muda: false, y_muda: false, y_marcada: true };
async function d3Real(suf, ajuste) {   // X auditoria acionada; Y, 2ª auditoria, emitida em seguida (fica pendente); X 21 min sem sessão; ciclo da Edge
  const b = await pronto(suf, { [D3]: 2 }), x = await emitir(b, { texto: "[finalidade: auditoria-1] audite" }); assert.equal(x.ac?.acionado, true);
  const y = await emitir(b, { texto: "[finalidade: auditoria-2] audite" }); assert.equal(est(b, y.codigo), "pendente"); if (ajuste) ajuste(b);
  passar(b, 21); const res = await ciclo(b);
  return { b, x, y, v: { estado_x: est(b, x.codigo), acion_x: nac(b, x.codigo), x_muda: mudo(b, x), x_marcada: marca(b, x), estado_y: est(b, y.codigo), acion_y: nac(b, y.codigo), motivo: res[0]?.motivo?.replace(/\(ORD-[^)]*\)/, "(…)") ?? null } };
}
test("GS-22 E-1 a 2ª auditoria do D3, pendente, não segura a retomada da 1ª: a 1ª é redisparada uma vez — 1bf281d: o despertar recusa a 1ª e ela fica parada sem marca e sem alerta", async () => {
  const a = await d3Real("_1bf"), d = await d3Real(""); diz("GS-22", { "1bf281d": a.v, agora: d.v });
  assert.equal(a.v.x_muda, true, "defeito do E-1 reproduzido em 1bf281d"); assert.match(String(a.v.motivo), /há outra ordem válida do D3 aberta/);
  assert.deepEqual({ ...d.v, motivo: undefined }, { estado_x: "acionada", acion_x: 2, x_muda: false, x_marcada: false, estado_y: "pendente", acion_y: 0, motivo: undefined });
});
test("GS-23 E-1 duas auditorias do D3 já em retomada juntas, nas duas ordens de processamento da Edge (X antes de Y e Y antes de X): sempre a 1ª, sem duplicidade; a 2ª nunca fica calada", async () => {
  const r = {}; for (const o of ["x-primeiro", "y-primeiro", "lista"]) r[o] = (await duas("", D3, o)).v; diz("GS-23", r); for (const v of Object.values(r)) { const { y_marcada, ...resto } = v; const { y_marcada: _m, ...bom } = E1_BOM; assert.deepEqual(resto, bom); }
  // a 2ª nunca fica calada: ou segue marcada (vaga ocupada), ou é impedida com alerta quando a quantidade da janela do D3 (2) acabou
});
test("GS-24 E-1 a 2ª não fica parada: segue marcada a cada ciclo enquanto a 1ª trabalha; concluída a 1ª, o ciclo seguinte a redispara (uma vez)", async () => {
  const { b, x, y } = await duas("", D1); await ciclo(b); const meio = { marcada: marca(b, y), acion_y: nac(b, y.codigo), ativas: ativasDe(b, D1).length };
  for (const f of ["recebida", "sessao_iniciada", "execucao"]) assert.equal(await fase(b, x.codigo, f, U1, "x"), 201); assert.equal(await fase(b, x.codigo, "conclusao", U1, entrega(x.codigo)), 201);
  passar(b, 11); await ciclo(b); await ciclo(b); const fim = { estado_y: est(b, y.codigo), acion_y: nac(b, y.codigo), marcada: marca(b, y), ativas: ativasDe(b, D1).length };
  diz("GS-24", { meio, fim }); assert.deepEqual(meio, { marcada: true, acion_y: 0, ativas: 1 }); assert.deepEqual(fim, { estado_y: "acionada", acion_y: 1, marcada: false, ativas: 1 });
});
test("GS-25 E-1 vale para qualquer agente (D1) e com dois ciclos ao mesmo tempo: uma só redisparada, a 1ª; a 2ª marcada", async () => {
  const d = await duas("", D1); diz("GS-25", d.v); assert.deepEqual(d.v, E1_BOM);
  const b = await pronto(""), x = await exe(b, 1), y = await exe(b, 2); forcarAcionada(b, y); passar(b, 21); await Promise.all([ciclo(b), ciclo(b)]);
  const v = { ativas: ativasDe(b, D1).map((c) => (c === x.codigo ? "X" : "Y")), acion_x: nac(b, x.codigo), acion_y: nac(b, y.codigo), y_marcada: marca(b, y) };
  // o 2º ciclo, que já tinha X na lista, tenta redisparar X de novo depois do 1º (o caso determinístico da corrida acima)
  const de_novo = await EDGE.acionar(b.central, x.id, { reacionamento: true }).catch((e) => ({ acionado: false, motivo: e.message }));
  v.de_novo = de_novo.acionado ? "acionou de novo" : C(String(de_novo.motivo)); v.acion_x = nac(b, x.codigo);
  diz("GS-25", { concorrente: v }); assert.deepEqual(v, { ativas: ["X"], acion_x: 2, acion_y: 0, y_marcada: true, de_novo: "recusada" });
});
test("GS-26 E-1 as duas acionadas antes da guarda e retomadas juntas (GS-20): a redisparada é a 1ª e a 2ª fica marcada, não muda", async () => {
  const b = await pronto(""), x = await exe(b, 1), y = await exe(b, 2);
  b.run(`set session_replication_role = replica; insert into pts_hml.acionamentos_central (ordem, agente, resultado, status_http, concluido_em) values (${y.id}, '${D1}', 'aceito', 200, now()); update pts_hml.ordens set estado = 'acionada' where id = ${y.id}`);
  passar(b, 21); await ciclo(b); const v = { ativas: ativasDe(b, D1).map((c) => (c === x.codigo ? "X" : "Y")), y_marcada: marca(b, y), y_muda: mudo(b, y), x_muda: mudo(b, x) };
  diz("GS-26", v); assert.deepEqual(v, { ativas: ["X"], y_marcada: true, y_muda: false, x_muda: false });
});
test("GS-27 E-1 ordem do D3 em retomada que o despertar recusa (interruptor desligado) não fica calada: a marca fica e ela segue tentada; 1bf281d: limpa e muda", async () => {
  const desliga = (b) => b.run(`update pts_hml.config set valor = jsonb_set(valor, '{ativo}', 'false') where chave = 'd3_despertar'`);
  const a = await d3Real("_1bf", desliga), d = await d3Real("", desliga); diz("GS-27", { "1bf281d": a.v, agora: d.v });
  assert.equal(a.v.x_muda, true); assert.equal(d.v.x_muda, false); assert.equal(d.v.x_marcada, true); assert.equal(d.v.estado_x, "pendente");
});
test("GS-28 E-1 instala e volta sozinha: sem ela o banco é o de PN-05b + PN-10; a volta devolve o texto exato de 76db4fc; reinstalar por cima é recusado", async () => {
  prep(); const [dois, tres] = await Promise.all(["_2g", ""].map((s) => novo({ molde: CENARIO + s, janela: null })));
  const h = (b) => b.run("select md5(prosrc) from pg_proc where oid = 'pts_hml._d3_despertar_recusa(bigint)'::regprocedure");
  assert.notEqual(foto(tres), foto(dois)); assert.throws(() => sqlF(tres, "e1_d3_fila.sql")); sqlF(tres, "e1_d3_fila_volta.sql");
  diz("GS-28", { igual_a_pn05b_pn10: foto(tres) === foto(dois), hash_76db4fc: h(tres) }); assert.equal(foto(tres), foto(dois)); assert.equal(h(tres), "618792a38c538e239b73dae1d386cca8");
  sqlF(tres, "e1_d3_fila.sql"); assert.equal(h(tres), "c99c845339298ada4141542cfecdbbea");
});
test("GS-29 E-1 substitui o 'limite conhecido' do RC-21: concluída a 1ª, das duas auditorias que esperam a MAIS ANTIGA sai e a mais nova espera (sem E-1: as duas se seguram)", async () => {
  const r = {};
  for (const suf of ["_2g", ""]) { const b = await pronto(suf, { [D3]: 2 }), a = await emitir(b, { texto: "[finalidade: auditoria-1] audite" }), y = await emitir(b, { texto: "[finalidade: auditoria-2] audite" }), z = await emitir(b, { texto: "[finalidade: auditoria-3] audite" });
    assert.equal(a.ac?.acionado, true); await rotinaD3(b, a.codigo, { sessao: "s-1", conclusao: "PARECER: APROVADO (laboratório)" }); assert.equal(est(b, a.codigo), "concluida"); passar(b, 31);
    const tenta = async (o) => { try { const x = await b.d4("acionar_retomada", { id: o.id, quem: "joana" }); return x.acionar ? "sai" : C(String(x.motivo)); } catch (e) { return /outra ordem válida do D3 aberta/.test(e.message) ? "segura (outra aberta)" : e.message.slice(0, 80); } };
    const tz = await tenta(z), ty = await tenta(y); r[suf || "com"] = { mais_nova: tz, mais_antiga: ty, ativas: ativasDe(b, D3).length }; }
  diz("GS-29", r); assert.deepEqual(r._2g, { mais_nova: "segura (outra aberta)", mais_antiga: "segura (outra aberta)", ativas: 0 }, "sem E-1: o limite do RC-21");
  assert.equal(r.com.mais_nova, "segura (outra aberta)"); assert.equal(r.com.mais_antiga, "sai"); assert.equal(r.com.ativas, 1);
});

// ---------- parecer D3 0c824df (ORD-20261225-Y2TYK6GX): _82d = as duas guardas + a E-1 de c5af8ac (com os defeitos)
const DESLIGA = "update pts_hml.config set valor = jsonb_set(valor, '{ativo}', 'false') where chave = 'd3_despertar'", RELIGA = DESLIGA.replace("'false'", "'true'");
const VENCE = "update pts_hml.emissores set expira_em = now() - interval '1 minute' where id = 'd3-hml'", RENOVA = "update pts_hml.emissores set ativo = true, expira_em = now() + interval '7 days' where id = 'd3-hml'";
const temEspera = (b) => b.run("select to_regprocedure('pts_hml.d1_d3_espera_ciclo()') is not null") === "t";
const vigias = (b) => { b.run("select pts_hml.d3_parada_ciclo()"); if (temEspera(b)) b.run("select pts_hml.d1_d3_espera_ciclo()"); };
const avisos = (b, o) => b.run(`select coalesce(string_agg(tipo || '|' || detalhe, E'\\n' order by id), '') from pts_hml.alertas where ordem = ${o.id} and tipo in ('d3_ordem_parada', 'd3_retomada_parada')`).split("\n").filter(Boolean);
// uma auditoria do D3 acionada, sem sessão; a causa aparece; 220 min em passos de 11 (ciclo da Edge + os vigias do cron, 2 vezes por passo)
async function calada(suf, causa, volta) {
  const b = await pronto(suf, { [D3]: 2 }), x = await emitir(b, { texto: "[finalidade: auditoria-1] audite", validade: 2000 }); assert.equal(x.ac?.acionado, true); b.run(causa);
  let primeiro = null; for (let m = 11; m <= 220; m += 11) { passar(b, 11); await ciclo(b); vigias(b); vigias(b); if (primeiro === null && avisos(b, x).length) primeiro = m; }
  const v = { primeiro_aviso_min: primeiro, avisos: avisos(b, x).length, estado: est(b, x.codigo), marcada: marca(b, x), acionamentos: nac(b, x.codigo) }, texto = avisos(b, x)[0] ?? "";
  let rec = null; if (volta) { b.run(volta); await ciclo(b); await ciclo(b); vigias(b); rec = { estado: est(b, x.codigo), marcada: marca(b, x), acionamentos: nac(b, x.codigo), avisos: avisos(b, x).length }; }
  return { v, texto, rec };
}
for (const [n, nome, causa, volta, motivo] of [[31, "interruptor do D3 desligado", DESLIGA, RELIGA, /interruptor d3_despertar desligado/], [32, "credencial d3-hml vencida", VENCE, RENOVA, /emissor válido/]])
  test(`GS-${n} E1-1 ${nome}, ordem em retomada: um aviso verdadeiro no mesmo minuto de antes da E-1, sem acionar; resolvido, ela sai sozinha uma vez (c5af8ac: nenhum aviso em 220 min)`, async () => {
    const antes = await calada("_2g", causa), defeito = await calada("_82d", causa), d = await calada("", causa, volta); diz("GS-" + n, { sem_E1: antes.v, c5af8ac: defeito.v, agora: d.v, resolvido: d.rec });
    assert.notEqual(antes.v.primeiro_aviso_min, null); assert.deepEqual(defeito.v, { primeiro_aviso_min: null, avisos: 0, estado: "pendente", marcada: true, acionamentos: 1 }, "defeito reproduzido");
    assert.deepEqual(d.v, { primeiro_aviso_min: antes.v.primeiro_aviso_min, avisos: 1, estado: "pendente", marcada: true, acionamentos: 1 }); assert.match(d.texto, motivo); assert.match(d.texto, /^d3_retomada_parada\|/);
    assert.deepEqual(d.rec, { estado: "acionada", marcada: false, acionamentos: 2, avisos: 1 });
  });
test("GS-33 E1-1 sem aviso falso: antes do prazo, com a causa já resolvida, vencida, ou na fila atrás de uma auditoria em curso, não avisa; motivo novo avisa de novo, uma vez; outro agente não entra", async () => {
  const b = await pronto("", { [D3]: 2, [D1]: 6 }), x = await emitir(b, { texto: "[finalidade: auditoria-1] audite" }), r = {}, n = () => { b.run("select pts_hml.d1_d3_espera_ciclo()"); return avisos(b, x).length; };
  b.run(DESLIGA); passar(b, 21); await ciclo(b); assert.equal(marca(b, x), true); passar(b, 40); r.aos_40 = n(); passar(b, 6); b.run(RELIGA); r.resolvida = n();
  b.run(`set session_replication_role = replica; update pts_hml.ordens set expira_em = now() - interval '1 minute' where id = ${x.id}`); b.run(DESLIGA); r.vencida = n();
  b.run(`set session_replication_role = replica; update pts_hml.ordens set expira_em = (ord->>'expira_em')::timestamptz where id = ${x.id}`); r.desligado = n(); r.de_novo = n(); b.run(RELIGA); b.run(VENCE); r.credencial = n(); r.credencial_de_novo = n();
  const z = await exe(b, 1); b.run(`set session_replication_role = replica; update pts_hml.ordens set estado = 'pendente', reacionar = true, atualizada_em = now() - interval '3 hours' where id = ${z.id}`); n(); r.d1 = avisos(b, z).length;
  const f = await duas("", D3, "x-primeiro"); if (!marca(f.b, f.y)) f.b.run(`set session_replication_role = replica; update pts_hml.ordens set estado = 'pendente', reacionar = true where id = ${f.y.id}`);
  passar(f.b, 60); assert.equal(est(f.b, f.x.codigo), "acionada"); f.b.run("select pts_hml.d1_d3_espera_ciclo()"); r.na_fila = avisos(f.b, f.y).length;
  diz("GS-33", r); assert.deepEqual(r, { aos_40: 0, resolvida: 0, vencida: 0, desligado: 1, de_novo: 1, credencial: 2, credencial_de_novo: 2, d1: 0, na_fila: 0 });
});
test("GS-34 E1-3 retomada manual (função real) e limpeza da marca ao mesmo tempo: sem impasse; a ordem segue marcada e sai uma vez (c5af8ac: impasse detectado pelo banco)", async () => {
  const r = {};
  for (const suf of ["_82d", ""]) { const b = await pronto(suf, { [D3]: 2 }), x = await emitir(b, { texto: "[finalidade: auditoria-1] audite" }); passar(b, 21); marcar(b); assert.equal(marca(b, x), true);
    // a corrida alargada: a retomada manual já tem a trava do agente (a 1ª coisa que ela pega) e só depois chega à linha da ordem
    const manual = promisify(execFile)(cmd, [...arg, "-d", b.db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-c", `begin; select pg_advisory_xact_lock(hashtext('central-acionamento:${D3}')); select pg_sleep(1.5); select public.pts_central_d4('acionar_retomada', '{"id": ${x.id}, "quem": "joana"}'); commit`]).then(() => "ok", (e) => (/deadlock/.test(e.stderr) ? "impasse" : e.stderr));
    await new Promise((ok) => setTimeout(ok, 500)); const limpa = await b.v57("reacionado", { id: x.id }).then(() => "ok", (e) => (/deadlock/.test(e.message) ? "impasse" : e.message));
    r[suf || "com"] = { manual: await manual, limpeza: limpa }; if (suf) continue;
    r.com.marcada = marca(b, x); const d = await disparar(b, x.id); Object.assign(r.com, { acionada: d.acionado, estado: est(b, x.codigo), marca_depois: marca(b, x) }); await ciclo(b); r.com.acionamentos = nac(b, x.codigo); }
  diz("GS-34", r); assert.equal([r._82d.manual, r._82d.limpeza].filter((v) => v === "impasse").length, 1, "defeito reproduzido");
  assert.deepEqual(r.com, { manual: "ok", limpeza: "ok", marcada: true, acionada: true, estado: "acionada", marca_depois: false, acionamentos: 2 });
});
const cronE1 = (b) => Number(b.run("select count(*) from cron.job where jobname = 'pts-hml-d1-d3-espera'"));
const recusa = (f) => { try { f(); return null; } catch (e) { return (/ERROR:\s+(.*)/.exec(String(e.stderr || e.message)) || [, String(e.message)])[1]; } };
test("GS-35 E1-4 a volta só desfaz a versão desta E-1: função mais nova por cima, ou E-1 ausente = PARAR sem mudar nada; versão certa volta, com o cron", async () => {
  prep(); const r = {};
  for (const f of ["_d3_despertar_recusa(bigint)", "d1_d3_espera_ciclo()"]) { const b = await novo({ molde: CENARIO, janela: null });
    b.run(`do $x$ begin execute replace(pg_get_functiondef('pts_hml.${f}'::regprocedure), 'declare ', E'-- versão mais nova\\ndeclare '); end $x$`); const a = foto(b), m = recusa(() => sqlF(b, "e1_d3_fila_volta.sql")); r[f] = { parou: /PARAR: .*não é a versão/.test(m), intacta: foto(b) === a && cronE1(b) === 1 }; }
  const s = await novo({ molde: CENARIO + "_2g", janela: null }), a = foto(s); r.ausente = { parou: /PARAR: .*não existe/.test(recusa(() => sqlF(s, "e1_d3_fila_volta.sql"))), intacta: foto(s) === a };
  const b = await novo({ molde: CENARIO, janela: null }); r.certa = [cronE1(b), recusa(() => sqlF(b, "e1_d3_fila_volta.sql")), cronE1(b)];
  diz("GS-35", r); for (const k of ["_d3_despertar_recusa(bigint)", "d1_d3_espera_ciclo()", "ausente"]) assert.deepEqual(r[k], { parou: true, intacta: true }, k); assert.deepEqual(r.certa, [1, null, 0]);
});
test("GS-36 E1-5 a volta do despertar com a E-1 instalada é recusada inteira; E-1 primeiro, depois o despertar, e o ciclo da Central segue (c5af8ac: aceita, e o ciclo passa a dar erro)", async () => {
  const r = {}, roda = (b) => ciclo(b).then(() => "segue", (e) => (/_d3_despertar_recusa|d1_d3_recusa/.test(e.message) ? "PARADA: função ausente" : e.message));
  const cena = async (suf) => { const b = await pronto(suf, { [D3]: 2 }), x = await emitir(b, { texto: "[finalidade: auditoria-1] audite" }); passar(b, 21); marcar(b); assert.equal(marca(b, x), true); await b.jan("encerrar", { motivo: "volta (lab)" }); return b; };
  const v = await cena("_82d"); r.c5af8ac = { volta_do_despertar: recusa(() => v.arq("d3_despertar_volta.sql")) ?? "aceita", central: await roda(v) };
  const b = await cena(""), a = foto(b), m = recusa(() => b.arq("d3_despertar_volta.sql")); r.fora_de_ordem = { recusada: /cannot drop function .*_d3_despertar_recusa/.test(m), intacta: foto(b) === a && b.run("select pts_hml.cfg('d3_despertar') is not null") === "t" };
  r.na_ordem = [recusa(() => sqlF(b, "e1_d3_fila_volta.sql")), recusa(() => b.arq("d3_despertar_volta.sql")), await roda(b)];
  const c = await cena(""); c.run("drop function pts_hml._d3_despertar_recusa(bigint) cascade"); r.tirada_a_forca = await roda(c); c.run("select pts_hml.d1_d3_espera_ciclo()");
  diz("GS-36", r); assert.deepEqual(r, { c5af8ac: { volta_do_despertar: "aceita", central: "PARADA: função ausente" }, fora_de_ordem: { recusada: true, intacta: true }, na_ordem: [null, null, "segue"], tirada_a_forca: "segue" });
});

// Guarda de simultaneidade (D1, parecer D5 nota 66): PN-05 (duas ordens acionadas juntas para o mesmo desenvolvedor) e PN-10 (duas sessões
// efetivas na mesma ordem). Cada caso roda ANTES (banco sem a guarda: *_sem) e DEPOIS (com a guarda). Central, travas, S20 e guardas reais.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
const { X, RITMO, PSQL, G } = process.env, [cmd, ...arg] = PSQL.split(" ");
const { novo, abrir, emitir, ciclo, passar, rotinaD3, prep, est, D3, TSK, saidas } = await import(X + "/apoio.mjs");
const D1 = "dev1-claude", PARECER = "PARECER: APROVADO (laboratório)";
const sqlF = (b, f, dir) => execFileSync(cmd, [...arg, "-d", b.db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", `${dir}/${f}`], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const pronto = async (com, janela = { [D1]: 6 }, ritmo = false) => { prep(); const b = await novo({ molde: (ritmo ? "ritmo" : "molde") + (com ? "" : "_sem"), janela: null });
  if (ritmo) sqlF(b, "ligar.sql", RITMO); const r = await abrir(b, janela, [TSK]); assert.equal(r.status, 201, JSON.stringify(r)); return b; };
const exe = (b, n) => emitir(b, { para: D1, tipo: "executar", texto: `[finalidade: entrega-${n}] faça` });
const aud = (b, n) => emitir(b, { texto: `[finalidade: auditoria-${n}] audite` });
const fase = async (b, emissor, codigo, f, sessao, detalhe = "") => { try { return await b.central("fase", { emissor, codigo, fase: f, detalhe, sessao }); } catch (e) { return { status: "erro", erro: e.message }; } };
const ativas = (b, ag) => b.run(`select coalesce(string_agg(ordem_id || ':' || estado, ',' order by id), '') from pts_hml.ordens where para = '${ag}' and tipo <> 'controle' and estado in ('acionada','recebida','em_execucao')`).split(",").filter(Boolean);
const n = (b, cod, f) => Number(b.run(`select count(*) from pts_hml.ordem_atividade a join pts_hml.ordens o on o.id = a.ordem where o.ordem_id = '${cod}' and a.fase = '${f}' and a.por <> 'central'`));
const nac = (b, cod) => Number(b.run(`select count(*) from pts_hml.acionamentos_central x join pts_hml.ordens o on o.id = x.ordem where o.ordem_id = '${cod}'`));
const diz = (k, o) => console.log(k + " " + JSON.stringify(o));
const ok = (r) => r?.status === 201 || r?.status === 200;

// PN-05: a ordem X ficou sem sessão; a Central marcou a retomada automática (X pendente, reacionar). Nesse intervalo a Joana emite Y (outra finalidade).
async function pn05(com) {
  const b = await pronto(com), x = await exe(b, 1); assert.equal(x.ac?.acionado, true); passar(b, 21); b.run("select pts_hml.central_ciclo()");
  assert.equal(est(b, x.codigo), "pendente"); const y = await exe(b, 2); const re = await ciclo(b);
  return { b, x, y, y_acionada: y.ac?.acionado === true, motivo_y: y.ac?.motivo ?? y.sem_acionamento ?? null, x_reacionada: re.some((r) => r.acionado), ativas: ativas(b, D1), estado_y: est(b, y.codigo), estado_x: est(b, x.codigo) };
}
test("GS-01 PN-05 retomada pendente: ANTES a Central aciona a 2ª finalidade e depois reaciona a 1ª (duas acionadas juntas); DEPOIS a 2ª fica pendente sem impedimento e só a 1ª é reacionada", async () => {
  const a = await pn05(false), d = await pn05(true);
  diz("GS-01", { antes: { y_acionada: a.y_acionada, ativas: a.ativas }, depois: { y_acionada: d.y_acionada, motivo_y: d.motivo_y, ativas: d.ativas, estado_y: d.estado_y, x_reacionada: d.x_reacionada } });
  assert.equal(a.ativas.length, 2, "o defeito do D5 reproduzido antes"); assert.equal(d.y_acionada, false); assert.match(String(d.motivo_y), /ocupado/);
  assert.equal(d.x_reacionada, true, "a retomada automática continua"); assert.deepEqual(d.ativas, [d.x.codigo + ":acionada"]); assert.equal(d.estado_y, "pendente");
});
test("GS-02 PN-05 depois: concluída a 1ª, a 2ª (pendente) sai pela retomada segura; nada fica preso", async () => {
  const d = await pn05(true), b = d.b; for (const f of ["recebida", "execucao"]) assert.ok(ok(await fase(b, D1, d.x.codigo, f, "run/1")));
  assert.ok(ok(await fase(b, D1, d.x.codigo, "conclusao", "run/2", `feito\nENTREGA: repo=rf-sistemas/solutions-estudio ramo=entrega/${d.x.codigo.toLowerCase()} commit=${"a".repeat(40)}`)));
  passar(b, 11); const r = await b.d4("acionar_retomada", { id: d.y.id, quem: "joana" }); diz("GS-02", r); assert.equal(r.acionar, true, JSON.stringify(r)); assert.deepEqual(ativas(b, D1), [d.y.codigo + ":acionada"]);
});
test("GS-03 F-1 concorrência: duas ordens pendentes do mesmo agente retomadas AO MESMO TEMPO — sai uma só (antes e depois)", async () => {
  const r = {};
  for (const com of [false, true]) { const b = await pronto(com), x = await exe(b, 1); for (const f of ["recebida", "execucao", "conclusao"]) await fase(b, D1, x.codigo, f, "run/x", f === "conclusao" ? `feito\nENTREGA: repo=rf-sistemas/solutions-estudio ramo=entrega/${x.codigo.toLowerCase()} commit=${"a".repeat(40)}` : "");
    const y1 = await exe(b, 2), y2 = await exe(b, 3); passar(b, 11);
    const s = await Promise.all([y1, y2].map((y) => b.d4("acionar_retomada", { id: y.id, quem: "joana" }).catch((e) => ({ erro: e.message }))));
    r[com ? "depois" : "antes"] = { acionadas: s.filter((z) => z.acionar).length, ativas: ativas(b, D1).length }; assert.equal(ativas(b, D1).length, 1); }
  diz("GS-03", r);
});
// PN-10: a 1ª sessão atrasou; a retomada reacionou a mesma ordem; as duas sessões tentam receber.
async function pn10(com) {
  const b = await pronto(com), x = await exe(b, 1); passar(b, 21); const re = await ciclo(b); assert.equal(re[0]?.acionado, true); assert.equal(nac(b, x.codigo), 2);
  const r1 = await fase(b, D1, x.codigo, "recebida", "https://exemplo/actions/runs/1", "ordem conferida"), r2 = await fase(b, D1, x.codigo, "recebida", "https://exemplo/actions/runs/2", "ordem conferida");
  const s1 = await fase(b, D1, x.codigo, "sessao_iniciada", "https://exemplo/actions/runs/3", "sessão A"), s2 = await fase(b, D1, x.codigo, "sessao_iniciada", "https://exemplo/actions/runs/4", "sessão B");
  const s1b = await fase(b, D1, x.codigo, "sessao_iniciada", "https://exemplo/actions/runs/5", "sessão A"), e1 = await fase(b, D1, x.codigo, "execucao", "https://exemplo/actions/runs/6", "início");
  return { r1: r1.status, r2: r2.status, s1: s1.status, s2: s2.status, repeticao_sessao_A_outro_run: s1b.status, execucao_novo_run: e1.status, recebidas: n(b, x.codigo, "recebida"), sessoes: n(b, x.codigo, "sessao_iniciada"), estado: est(b, x.codigo), erro2: r2.erro };
}
test("GS-04 PN-10 D1: ANTES duas recebidas e duas sessões na mesma ordem; DEPOIS a 2ª recebida e a 2ª sessão são recusadas, e o D1 segue mudando o número do run (mesma sessão)", async () => {
  const a = await pn10(false), d = await pn10(true); diz("GS-04", { antes: a, depois: d });
  assert.equal(a.recebidas, 2, "o defeito reproduzido antes"); assert.equal(a.sessoes >= 2, true);
  assert.equal(d.r1, 201); assert.equal(d.r2, "erro"); assert.match(d.erro2, /central: a ordem já foi recebida por outra sessão/); assert.equal(d.s2, "erro");
  assert.equal(d.repeticao_sessao_A_outro_run, 201); assert.equal(d.execucao_novo_run, 201); assert.equal(d.recebidas, 1); assert.equal(d.estado, "em_execucao");
});
test("GS-05 PN-10 D3 (sessão estável): o canal direto do D3 já recusa outra sessão (antes = depois); para sessão estável fora do canal, a guarda recusa fase de outra sessão e a dona segue", async () => {
  const r = {};
  for (const com of [false, true]) { const b = await pronto(com, { [D3]: 6 }, true), x = await aud(b, 1); assert.equal(x.ac?.acionado, true);
    const s1 = await rotinaD3(b, x.codigo, { ate: "sessao_iniciada", sessao: "s-1" }), s2 = await rotinaD3(b, x.codigo, { ate: "recebida", sessao: "s-2" });
    const [id, por, ses] = b.run(`select o.id || '|' || a.por || '|' || a.sessao from pts_hml.ordem_atividade a join pts_hml.ordens o on o.id = a.ordem where o.ordem_id = '${x.codigo}' and a.fase = 'recebida'`).split("|");
    const grava = (f, sessao, det = "") => { try { b.run(`select pts_hml._fase(${id}, '${D3}', '${f}', '${det}', '${sessao}', '${por}')`); return 201; } catch (e) { return (/ERROR:\s+(central: [^\n]*)/.exec(e.stderr) || [, "erro"])[1]; } };
    const rec2 = grava("recebida", "outra-sessao"), imp = grava("impedimento", "outra-sessao", "intruso"), rep = grava("recebida", ses), exe2 = grava("execucao", ses);
    r[com ? "depois" : "antes"] = { canal_s1: s1.st, canal_s2: s2.st, banco_recebida_outra: rec2, banco_impedimento_outra: imp, dona_repete: rep, dona_execucao: exe2, estado: est(b, x.codigo), recebidas: n(b, x.codigo, "recebida") }; }
  // agente de sessão estável fora do canal (simulado com o D1 gravando sempre a mesma sessão): a guarda nova cobre
  for (const com of [false, true]) { const b = await pronto(com), x = await exe(b, 1);
    for (const f of ["recebida", "sessao_iniciada"]) assert.equal((await fase(b, D1, x.codigo, f, "S", "sessão S")).status, 201);
    const intruso = await fase(b, D1, x.codigo, "impedimento", "T", "intruso"), dona = await fase(b, D1, x.codigo, "execucao", "S", "início");
    r[(com ? "depois" : "antes") + "_estavel"] = { impedimento_outra: intruso.status === "erro" ? intruso.erro : intruso.status, execucao_dona: dona.status, estado: est(b, x.codigo) }; }
  diz("GS-05", r);
  assert.deepEqual(r.depois.canal_s2, [403]); const sim = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, /^central: /.test(String(v)) ? "recusada" : v]));
  assert.deepEqual(sim(r.depois), sim(r.antes), "a proteção do canal direto do D3 já existia e segue igual (só a mensagem pode ser a da guarda, que roda antes)");
  assert.equal(r.antes_estavel.impedimento_outra, 201, "antes, outra sessão gravava impedimento na ordem em curso");
  assert.match(String(r.depois_estavel.impedimento_outra), /^central: fase de outra sessão/); assert.equal(r.depois_estavel.execucao_dona, 201); assert.equal(r.depois_estavel.estado, "em_execucao");
});
test("GS-06 reabertura de ordem impedida começa outro ciclo: a nova sessão recebe normalmente", async () => {
  const b = await pronto(true), x = await exe(b, 1); assert.ok(ok(await fase(b, D1, x.codigo, "recebida", "run/1", "ordem conferida")));
  b.run(`select pts_hml._fase(id, para, 'impedimento', 'falta X', null, 'dev1-claude') from pts_hml.ordens where ordem_id = '${x.codigo}'`);
  b.run(`select pts_hml._fase(id, para, 'retomada', 'reaberta pelo Renato (lab)', null, 'renato.couto') from pts_hml.ordens where ordem_id = '${x.codigo}'`);
  const r = await fase(b, D1, x.codigo, "recebida", "run/9", "ordem conferida"); diz("GS-06", { recebida_depois_da_reabertura: r.status }); assert.equal(r.status, 201);
});
test("GS-07 retomada automática preservada: sem sessão em 20 min a mesma ordem é reacionada uma vez; sem sessão de novo, impedimento e decisão (antes e depois iguais)", async () => {
  const r = {};
  for (const com of [false, true]) { const b = await pronto(com), x = await exe(b, 1); passar(b, 21); const c1 = await ciclo(b); passar(b, 21); await ciclo(b);
    r[com ? "depois" : "antes"] = { reacionada: c1.some((z) => z.acionado), acionamentos: nac(b, x.codigo), estado: est(b, x.codigo),
      decisao: b.run(`select count(*) from pts_hml.decisoes where motivo = 'agente_parado' and decidido_em is null`) }; }
  diz("GS-07", r); assert.deepEqual(r.depois, r.antes); assert.equal(r.depois.reacionada, true); assert.equal(r.depois.estado, "impedida");
});
test("GS-08 volta: os 2 gatilhos e as 2 funções saem e o banco fica idêntico ao de antes; reinstalar por cima é recusado", async () => {
  const foto = (b) => b.run(`select md5(string_agg(x, '|' order by x)) from (select pg_get_functiondef(p.oid) || coalesce(p.proacl::text, '') x from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('pts_hml','public') and p.prokind = 'f'
    union all select pg_get_triggerdef(oid) || tgenabled::text from pg_trigger where not tgisinternal) t`);
  prep(); const sem = await novo({ molde: "molde_sem", janela: null }), com = await novo({ molde: "molde", janela: null }); assert.notEqual(foto(com), foto(sem));
  assert.throws(() => sqlF(com, "guarda.sql", G)); sqlF(com, "guarda_volta.sql", G); assert.equal(foto(com), foto(sem));
});

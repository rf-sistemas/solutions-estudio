// P-1 + ritmo + correções: central.ts, travas do D4, S20, guardas e canal direto REAIS num PG16 descartável (bancada do ritmo, ad4908c).
// 'antes' reproduz os achados do D5 (nota 17); 'cj' tem a correção. Simulados: /fire, rotinas, GitHub das chaves e o tempo.
import { test } from "node:test"; import assert from "node:assert/strict"; import { execFile, execFileSync, spawn } from "node:child_process";
const { X, CJ, P1, RITMO, PSQL, Y } = process.env, [cmd, ...arg] = PSQL.split(" "), MOLDE = process.env.MOLDE_CJ || "cj";
const { novo, abrir, emitir, ciclo, passar, rotinaD3, prep, est, fases, C, K, D3, TSK, centralComTravas, iso, joPem, saidas } = await import(X + "/apoio.mjs");
const D1 = "dev1-claude", PARECER = "PARECER: APROVADO (laboratório)", espera = (ms) => new Promise((r) => setTimeout(r, ms));
const arq = (b, f, opc = "") => execFileSync(cmd, [...arg, "-d", b.db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", f], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PGOPTIONS: opc } });
const pronto = async ({ molde = MOLDE, janela = { [D1]: 6, [D3]: 6 }, ligar = true, reabertura = false } = {}) => { prep(); const b = await novo({ molde, janela: null }); if (ligar) arq(b, RITMO + "/ligar.sql");
  if (reabertura) b.run("update pts_hml.config set valor = 'true' where chave = 'd1_impedida_exige_reabertura'"); if (janela) { const r = await abrir(b, janela, [TSK]); assert.equal(r.status, 201, JSON.stringify(r)); } return b; };
const exe = (b, n, mais = {}) => emitir(b, { para: D1, tipo: "executar", texto: `[finalidade: entrega-${n}] faça`, ...mais }), aud = (b, n) => emitir(b, { texto: `[finalidade: auditoria-${n}] audite` });
const linha = (c) => `feito\nENTREGA: repo=rf-sistemas/solutions-estudio ramo=entrega/${c.toLowerCase()} commit=${"a".repeat(40)}`;
const fase = (b, c, f, detalhe = f === "conclusao" ? linha(c) : f === "impedimento" ? "falta acesso" : "") => b.central("fase", { emissor: D1, codigo: c, fase: f, detalhe });
const faz = async (b, c, ...fs) => { for (const f of fs) assert.equal((await fase(b, c, f)).status, 201, f); };
const vence = (b, c, min) => b.run(`update pts_hml.ordens set expira_em = now() - interval '${min} min' where ordem_id = '${c}'`);
const vigia = (b) => Number(b.run("set lock_timeout = '3s'; select pts_hml.d1_vencida_ciclo()")), parada = (b) => Number(b.run("set lock_timeout = '3s'; select pts_hml.d3_parada_ciclo()"));
const retomar = (b, r) => b.d4("acionar_retomada", { id: r.id, quem: "joana" }), alertas = (b, t) => Number(b.run(`select count(*) from pts_hml.alertas where tipo = '${t}'`));
const conta = (b, c, f) => Number(b.run(`select count(*) from pts_hml.ordem_atividade a join pts_hml.ordens o on o.id = a.ordem where o.ordem_id = '${c}' and a.fase = '${f}'`));
const integra = async (b, c) => assert.equal((await b.v57("conferir_fases", { codigo: c })).integra, true, "cadeia de fases íntegra");
const foto = (b) => b.run(["ordens", "ordem_atividade", "caixa", "tarefas", "eventos", "alertas", "decisoes", "acionamentos_central"].map((t) => `select '${t}', count(*), md5(coalesce(string_agg(x::text, '|' order by x::text), '')) from pts_hml.${t} x`).join(" union all ") + " order by 1");
const catalogo = (b) => b.run(`select md5(string_agg(x, '|' order by x)) from (select pg_get_functiondef(p.oid) || coalesce(p.proacl::text, '') x from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('pts_hml','public') and p.prokind = 'f' and p.prolang in (select oid from pg_language where lanname in ('sql','plpgsql'))
  union all select pg_get_triggerdef(oid) || tgenabled::text from pg_trigger where not tgisinternal union all select chave || valor::text from pts_hml.config union all select jobname || schedule || command from cron.job union all select c::text from pts_hml.canais c) t`);
async function controle(b, classe, ref) {   // ordem assinada de reabrir ou cancelar, pela rota da Joana
  const t = Date.now(), ord = { versao: "ORD/1", ordem_id: K.novoIdOrdem(), emissor: "joana", chave_id: "j1", classe, tarefa: TSK, referencia: ref, texto: classe, emitida_em: iso(t), expira_em: iso(t + 3600e3) }, assinatura = await K.assinarEd25519(ord, joPem);
  assert.equal((await K.conferirOrdem(ord, assinatura, await C.contexto())).ok, true); const ct = centralComTravas(b.central, b.d4), e = await ct("emitir", { ord, assinatura, conferida: true, origem: "joana_mcp", humano: "joana" }); assert.equal(e.status, 201, JSON.stringify(e));
  return classe === "reabrir" ? C.acionar(ct, e.id_referida) : e;
}
const lado = (b, q) => new Promise((ok) => execFile(cmd, [...arg, "-d", b.db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-c", q], (e, o) => ok({ erro: e ? String(e.stderr || e.message) : null, saida: String(o).trim() })));
/** transação aberta numa sessão à parte: devolve o commit */
async function segura(b, q) { const p = spawn(cmd, [...arg, "-d", b.db, "-At", "-q", "-v", "ON_ERROR_STOP=1"]); let s = ""; p.stdout.on("data", (d) => s += d); p.stdin.write(`begin; ${q}; select 'PRESO';\n`); for (let i = 0; i < 250 && !s.includes("PRESO"); i++) await espera(20); assert.match(s, /PRESO/);
  return (fim) => new Promise((ok) => { p.on("close", ok); p.stdin.end(fim + ";\n"); }); }
const presos = async (b, n) => { for (let i = 0; i < 250; i++) { if (Number(b.run("select count(*) from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'")) >= n) return; await espera(20); } assert.fail(`esperava ${n} sessões paradas em trava`); };
const auditando = async (b) => { const r = await aud(b, 1); assert.equal(r.ac?.acionado, true); await rotinaD3(b, r.codigo, { ate: "execucao", sessao: "s-1" }); passar(b, 46); return r; };
/** o encontro do CJ-18, com a ordem dos fatos fixada: a parada segura a ordem, a conclusão chega, e só então a parada termina */
async function encontro(b, r) {
  const solta = await segura(b, `insert into pts_hml.alertas (chave, tipo, agente, ordem, detalhe) values ('d3parada:${r.id}:0', 'x', '${D3}', ${r.id}, 'x')`), p = lado(b, "select pts_hml.d3_parada_ciclo()"); await presos(b, 1);
  const f = rotinaD3Fase(b, r.codigo); await presos(b, 2); await solta("rollback"); return { p: await p, f: await f };
}
const rotinaD3Fase = async (b, c) => { const cab = (await b.pd3("publico")).cabeca, { randomBytes, createHash, sign } = await import("node:crypto"), h = (x) => createHash("sha256").update(x).digest(), u = (x) => Buffer.from(x).toString("base64url");
  const corpo = JSON.stringify({ ordem: c, sessao: "s-1", fase: "conclusao", detalhe: PARECER }), n = cab.n + 1, mensagem = ["LAB-D3/1", c, n, cab.hash, h(corpo).toString("hex")].join("\n");   // o SQL confere estrutura e estado; a assinatura é da Edge
  return b.pd3("executar", { chave_id: "d3lab", criado_em: new Date().toISOString(), n, anterior: cab.hash, nonce: u(randomBytes(16)), hash: h(mensagem).toString("hex"), mensagem, assinatura: u(randomBytes(64)), corpo_hex: Buffer.from(corpo).toString("hex"),
    rota: `/pts/v1/ordens/${c}/fase`, ordem: c, sessao: h("s-1").toString("hex").slice(0, 32), op: "fase", args: { fase: "conclusao", detalhe: PARECER, sessao: "s-1" } }); };

test("CP-01 A-1 reproduzido: D1 vencido segura o agente para sempre; conclusão recusada e a próxima ordem não sai", async () => {
  const b = await pronto({ molde: "antes" }), r = await exe(b, 1); await faz(b, r.codigo, "recebida", "execucao"); vence(b, r.codigo, 60); passar(b, 300); await ciclo(b); parada(b);
  await assert.rejects(fase(b, r.codigo, "conclusao"), /P-1.*venceu/); assert.equal(est(b, r.codigo), "em_execucao"); const y = await exe(b, 2); assert.equal(y.adiada, true); assert.match((await retomar(b, y)).motivo, /sessão em curso/); assert.equal(saidas(), 1);
});
test("CP-02 A-1 corrigido: recebida ou em execução, vencida há 10 min, vira um impedimento só; a próxima sai", async () => {
  for (const ate of [["recebida"], ["recebida", "sessao_iniciada"], ["recebida", "execucao"]]) { const b = await pronto(), r = await exe(b, 1); await faz(b, r.codigo, ...ate); const y = await exe(b, 2); vence(b, r.codigo, 11); passar(b, 30);
    assert.equal(vigia(b), 1); for (let i = 0; i < 3; i++) assert.equal(vigia(b), 0); assert.equal(est(b, r.codigo), "impedida"); assert.equal(conta(b, r.codigo, "impedimento"), 1); assert.equal(conta(b, r.codigo, "conclusao"), 0); assert.equal(alertas(b, "d1_ordem_vencida"), 1); await integra(b, r.codigo);
    assert.equal((await retomar(b, y)).acionar, true); await faz(b, y.codigo, "recebida", "conclusao"); assert.equal(est(b, y.codigo), "concluida"); }
});
test("CP-03 A-1 espera de recuperação: nada antes de vencer nem nos 10 min seguintes; liberado, o intervalo do último disparo ainda vale", async () => {
  const b = await pronto(), r = await exe(b, 1); await faz(b, r.codigo, "recebida", "execucao"); assert.equal(vigia(b), 0, "na validade"); for (const m of [0, 5, 9]) { vence(b, r.codigo, m); assert.equal(vigia(b), 0, m + " min"); }
  vence(b, r.codigo, 11); assert.equal(vigia(b), 1); const y = await exe(b, 2); assert.equal(y.adiada, true); assert.match((await retomar(b, y)).motivo, /intervalo/); assert.equal(saidas(), 1); passar(b, 11); assert.equal((await retomar(b, y)).acionar, true);
});
test("CP-04 A-1 conclusão vencida nunca entra: antes e depois do ciclo, recebendo de novo ou reaberta com assinatura", async () => {
  const b = await pronto(), r = await exe(b, 1); await faz(b, r.codigo, "recebida", "execucao"); vence(b, r.codigo, 11); await assert.rejects(fase(b, r.codigo, "conclusao"), /P-1.*venceu/); assert.equal(vigia(b), 1); await assert.rejects(fase(b, r.codigo, "conclusao"), /P-1/);
  await fase(b, r.codigo, "recebida"); await assert.rejects(fase(b, r.codigo, "conclusao"), /P-1.*venceu/); assert.equal(vigia(b), 1, "recebida de novo não prende o agente"); assert.equal(alertas(b, "d1_ordem_vencida"), 1);
  const v = await controle(b, "reabrir", r.codigo); assert.equal(v.acionado, false); assert.equal(conta(b, r.codigo, "conclusao"), 0); assert.equal(saidas(), 1);
});
test("CP-05 A-1 só toca o que deve: D3, pendente, acionada, impedida, concluída, cancelada e sem validade ficam iguais; vale a menor validade", async () => {
  const b = await pronto(), a = await aud(b, 1); await rotinaD3(b, a.codigo, { ate: "execucao" }); vence(b, a.codigo, 60); const r = await exe(b, 1); vence(b, r.codigo, 60); let f = foto(b); assert.equal(est(b, r.codigo), "acionada"); assert.equal(vigia(b), 0); assert.equal(foto(b), f);
  const y = await exe(b, 2); vence(b, y.codigo, 60); f = foto(b); assert.equal(vigia(b), 0); assert.equal(foto(b), f, "pendente"); await faz(b, r.codigo, "recebida");
  b.run(`update pts_hml.ordens set expira_em = null, ord = ord - 'expira_em' where ordem_id = '${r.codigo}'`); assert.equal(vigia(b), 0, "sem validade"); b.run(`update pts_hml.ordens set expira_em = now() + interval '1 day', ord = ord || jsonb_build_object('expira_em', now() - interval '11 min') where ordem_id = '${r.codigo}'`); assert.equal(vigia(b), 1, "vale a do texto assinado");
  const c = await pronto(), k = await exe(c, 1); await faz(c, k.codigo, "recebida", "conclusao"); const x = await exe(c, 2); await controle(c, "cancelar", x.codigo); for (const o of [k, x]) vence(c, o.codigo, 60); f = foto(c); assert.equal(vigia(c), 0); assert.equal(foto(c), f);
});
test("CP-06 A-1 duas rodadas do ciclo juntas gravam um impedimento; ordem ocupada fica para a próxima, sem espera", async () => {
  const b = await pronto(), r = await exe(b, 1); await faz(b, r.codigo, "recebida"); vence(b, r.codigo, 11); const solta = await segura(b, `select 1 from pts_hml.ordens where id = ${r.id} for update`); assert.equal(vigia(b), 0); await solta("commit");
  const v = await Promise.all(Array.from({ length: 6 }, () => lado(b, "select pts_hml.d1_vencida_ciclo()"))); for (const x of v) assert.equal(x.erro, null); assert.equal(v.reduce((s, x) => s + Number(x.saida), 0), 1); assert.equal(conta(b, r.codigo, "impedimento"), 1); await integra(b, r.codigo);
});
test("CP-07 A-1 mesma finalidade: a impedida continua viva para o S20; só o cancelamento assinado abre lugar para a nova", async () => {
  const b = await pronto(), r = await exe(b, 1); await faz(b, r.codigo, "recebida"); vence(b, r.codigo, 11); passar(b, 30); assert.equal(vigia(b), 1); assert.equal((await exe(b, 1)).status, 409); await controle(b, "cancelar", r.codigo); assert.equal((await exe(b, 1)).ac?.acionado, true);
});
test("CP-08 A-2 reproduzido: parada e conclusão do D3 no mesmo instante dão deadlock", async () => {
  const b = await pronto({ molde: "antes" }), r = await auditando(b), { p, f } = await encontro(b, r); assert.match(`${p.erro} ${JSON.stringify(f)}`, /deadlock detected/); assert.ok(["impedida", "concluida"].includes(est(b, r.codigo)));
});
test("CP-09 A-2 corrigido: no mesmo encontro ninguém recebe erro técnico; a conclusão que perde é recusada com o motivo", async () => {
  const b = await pronto(), r = await auditando(b), { p, f } = await encontro(b, r); assert.equal(p.erro, null); assert.equal(p.saida, "1"); assert.equal(f.status, 422, JSON.stringify(f)); assert.match(f.corpo.erro, /CONCLUSÃO RECUSADA \(P-1\).*nesta rodada/);
  assert.equal(est(b, r.codigo), "impedida"); assert.equal(conta(b, r.codigo, "impedimento"), 1); assert.equal(conta(b, r.codigo, "conclusao"), 0); await integra(b, r.codigo);
});
test("CP-10 A-2 ordem inversa: com a conclusão no meio, a parada não espera nem impede; a conclusão entra", async () => {
  const b = await pronto(), r = await auditando(b), solta = await segura(b, `select 1 from pts_hml.ordens where id = ${r.id} for update`), f = rotinaD3Fase(b, r.codigo); await presos(b, 1); const t = Date.now(); assert.equal(parada(b), 0); assert.ok(Date.now() - t < 1500, "não esperou");
  await solta("commit"); assert.equal((await f).status, 201); assert.equal(est(b, r.codigo), "concluida"); assert.equal(parada(b), 0); assert.equal(conta(b, r.codigo, "impedimento"), 0);
});
test("CP-11 A-2 sem ordem fixada, 10 vezes: sempre um fim só, sem deadlock e com a cadeia íntegra", async () => {
  const fins = []; for (let i = 0; i < 10; i++) { const b = await pronto(), r = await auditando(b), at = (ms, f) => espera(ms).then(f), [p, f] = await Promise.all([at(i % 5 * 8, () => lado(b, "select pts_hml.d3_parada_ciclo()")), at((i + 2) % 5 * 8, () => rotinaD3Fase(b, r.codigo))]);
    assert.equal(p.erro, null); assert.ok([201, 409, 422].includes(f.status)); assert.doesNotMatch(JSON.stringify(f), /deadlock/); const e = est(b, r.codigo); assert.equal(e, f.status === 201 ? "concluida" : "impedida"); assert.equal(conta(b, r.codigo, "conclusao") + conta(b, r.codigo, "impedimento"), 1); await integra(b, r.codigo); fins.push(e); }
});
test("CP-12 A-2 a parada continua igual no resto: prazo, alerta, decisão única, sem novo disparo; reabrir assinado recupera", async () => {
  const b = await pronto(), r = await aud(b, 1); await rotinaD3(b, r.codigo, { ate: "recebida", sessao: "s-1" }); passar(b, 40); assert.equal(parada(b), 0); passar(b, 6); assert.equal(parada(b), 1); assert.equal(parada(b), 0); assert.equal(est(b, r.codigo), "impedida"); assert.equal(alertas(b, "d3_ordem_parada"), 1);
  assert.equal(b.run("select count(*) from pts_hml.decisoes where motivo = 'agente_parado' and decidido_em is null"), "1"); assert.equal(saidas(), 1); assert.equal((await controle(b, "reabrir", r.codigo)).acionado, true); assert.deepEqual((await rotinaD3(b, r.codigo, { conclusao: PARECER, sessao: "s-2" })).st, [201, 201, 201, 201]);
});
test("CP-13 A-3 reproduzido: impedida, recebida de novo sem reabertura e concluída, a próxima sai sem intervalo", async () => {
  const b = await pronto({ molde: "antes" }), r = await exe(b, 1); await faz(b, r.codigo, "recebida", "impedimento", "recebida", "conclusao"); assert.equal(conta(b, r.codigo, "retomada"), 0); assert.equal((await exe(b, 2)).ac?.acionado, true); assert.equal(saidas(), 2);
});
test("CP-14 A-3a: com impedimento no caminho o intervalo volta a valer, mesmo com o interruptor da reabertura desligado; sem impedimento, sai na hora", async () => {
  const b = await pronto(), r = await exe(b, 1); await faz(b, r.codigo, "recebida", "impedimento", "recebida", "conclusao"); const y = await exe(b, 2); assert.equal(y.adiada, true); assert.match((await retomar(b, y)).motivo, /intervalo/); assert.equal(saidas(), 1); passar(b, 11); assert.equal((await retomar(b, y)).acionar, true);
  const c = await pronto(); for (let i = 1; i <= 3; i++) { const o = await exe(c, i); assert.equal(o.ac?.acionado, true); await faz(c, o.codigo, "recebida", "execucao", "conclusao"); } assert.equal(saidas(), 3);
});
test("CP-15 A-3b ligado: recebida, sessao_iniciada e execucao em ordem impedida são recusadas e nada muda", async () => {
  const b = await pronto({ reabertura: true }), r = await exe(b, 1); await faz(b, r.codigo, "recebida", "impedimento"); const f = foto(b); for (const x of ["recebida", "sessao_iniciada", "execucao"]) await assert.rejects(fase(b, r.codigo, x), /RECEBIMENTO RECUSADO \(A-3\).*reabertura assinada/); await assert.rejects(fase(b, r.codigo, "conclusao"), /P-1/); assert.equal(foto(b), f);
  await b.run(`select pts_hml._fase(${r.id}, '${D1}', 'impedimento', 'mais detalhe', null, '${D1}')`); assert.equal(est(b, r.codigo), "impedida");
});
test("CP-16 A-3b ligado, caminhos lícitos: reabertura assinada e retomada automática da Central recebem e concluem; o intervalo fica depois do reenvio", async () => {
  const b = await pronto({ reabertura: true }), r = await exe(b, 1); await faz(b, r.codigo, "recebida", "impedimento"); passar(b, 11); assert.equal((await controle(b, "reabrir", r.codigo)).acionado, true); await faz(b, r.codigo, "recebida", "sessao_iniciada", "execucao", "conclusao"); assert.equal(est(b, r.codigo), "concluida"); assert.equal((await exe(b, 2)).adiada, true); await integra(b, r.codigo);
  const c = await pronto({ reabertura: true }), x = await exe(c, 1); passar(c, 25); assert.equal((await ciclo(c))[0].acionado, true); assert.equal(conta(c, x.codigo, "retomada"), 1); await faz(c, x.codigo, "recebida", "conclusao");
});
test("CP-17 A-3b impedimento e recebimento ao mesmo tempo: o recebimento espera, vê o impedimento e é recusado; D3 não passa pela guarda", async () => {
  const b = await pronto({ reabertura: true }), r = await exe(b, 1); await faz(b, r.codigo, "recebida"); const solta = await segura(b, `select pts_hml._fase(${r.id}, '${D1}', 'impedimento', 'x', null, '${D1}')`), t = assert.rejects(fase(b, r.codigo, "execucao"), /A-3/); await presos(b, 1); await solta("commit"); await t; assert.equal(est(b, r.codigo), "impedida");
  const a = await aud(b, 1); assert.deepEqual((await rotinaD3(b, a.codigo, { conclusao: PARECER })).st, [201, 201, 201, 201]);
});
test("CP-18 I-1: P-1 depois do ritmo é recusada sem efeito; esta peça exige as duas, na ordem, e sem janela aberta", async () => {
  const r = await pronto({ molde: "ritmo", ligar: false, janela: null }); let f = catalogo(r); assert.throws(() => arq(r, P1), /P-1 NÃO INSTALADO/); assert.equal(catalogo(r), f); assert.throws(() => arq(r, CJ + "/conjunto.sql"), /falta a P-1/); assert.equal(catalogo(r), f);
  const p = await pronto({ molde: "p1so", ligar: false, janela: null }); assert.throws(() => arq(p, CJ + "/conjunto.sql"), /falta o ritmo/); arq(p, RITMO + "/ritmo.sql"); arq(p, CJ + "/conjunto.sql"); assert.throws(() => arq(p, CJ + "/conjunto.sql"), /já instalado/);
  const j = await pronto({ molde: "antes", ligar: false, janela: { [D1]: 1 } }); f = catalogo(j); assert.throws(() => arq(j, CJ + "/conjunto.sql"), /janela aberta/); assert.equal(catalogo(j), f);
  const d = await pronto({ molde: "antes", ligar: false, janela: null }); d.run("do $x$ begin execute replace(pg_get_functiondef('pts_hml.d3_parada_ciclo()'::regprocedure), ', 45)', ', 44)'); end $x$"); f = catalogo(d); assert.throws(() => arq(d, CJ + "/conjunto.sql"), /d3_parada_ciclo não é a conferida/); assert.equal(catalogo(d), f);
});
test("CP-19 volta: banco idêntico ao de P-1 + ritmo, com o ritmo ligado ou não; a sequência inteira volta ao começo", async () => {
  for (const ligar of [false, true]) { const b = await pronto({ molde: "antes", ligar, janela: null }), f = catalogo(b), d = foto(b); arq(b, CJ + "/conjunto.sql"); assert.notEqual(catalogo(b), f); assert.equal(foto(b), d, "instalar não toca dado"); arq(b, CJ + "/conjunto_volta.sql"); assert.equal(catalogo(b), f); assert.throws(() => arq(b, CJ + "/conjunto_volta.sql"), /não está instalado/); }
  const z = await pronto({ molde: "p1so", ligar: false, janela: null }), f = catalogo(z); for (const x of [RITMO + "/ritmo.sql", CJ + "/conjunto.sql", CJ + "/conjunto_volta.sql", RITMO + "/ritmo_volta.sql"]) arq(z, x); assert.equal(catalogo(z), f);
});
test("CP-20 conferência só lê, aponta a etapa e lista as ordens afetadas; o interruptor nasce desligado; as funções novas são fechadas", async () => {
  const b = await pronto({ molde: "antes", ligar: false, janela: null }), ler = () => Object.fromEntries(arq(b, CJ + "/conferir.sql", "-c default_transaction_read_only=on").trim().split("\n").map((l) => { const c = l.split("|"); return [c[0], c]; })); let r = ler(); for (const i of [1, 2, 3, 4, 5]) assert.equal(r[i].at(-1), "t", "item " + i); assert.equal(r[8].at(-1), "f");
  await abrir(b, { [D1]: 2 }, [TSK]); const o = await exe(b, 1); await faz(b, o.codigo, "recebida", "impedimento", "recebida"); vence(b, o.codigo, 1); r = ler(); assert.equal(r[6][2], o.codigo); assert.equal(r[7][2], o.codigo); assert.equal(r[4].at(-1), "f"); await b.jan("encerrar"); arq(b, CJ + "/conjunto.sql"); r = ler(); assert.equal(r[8].at(-1), "t"); assert.equal(r[9][2], "false");
  for (const fn of ["d1_vencida_ciclo()", "d3_parada_ciclo()", "d1_recebimento_guarda()"]) for (const papel of ["anon", "authenticated", "service_role"]) assert.equal(b.run(`select has_function_privilege('${papel}', 'pts_hml.${fn}', 'execute')`), "f", papel + " " + fn);
});

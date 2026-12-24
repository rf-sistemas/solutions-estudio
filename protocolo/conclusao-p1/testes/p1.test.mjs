// D1 · P-1 (ORD-20261224-2FA4K3P5). Cada negativa tem a contraprova no banco de hoje (p1_antes): lá o defeito aparece.
import { test } from "node:test"; import assert from "node:assert/strict"; import { execSync } from "node:child_process"; import fs from "node:fs";
import { novo, item, D } from "../../../coordenacao-d4/testes/lab.mjs"; import { banco as liga, agente } from "../../../acionamento-d4/laboratorio/lab.mjs";
const PARTE = Number(process.env.P1_PARTE ?? 0), PARTES = Number(process.env.P1_PARTES ?? 1), TAR = "TSK-20261213-DEV102", SQL = "protocolo/conclusao-p1/sql/";
let nt = 0, nb = 0, no = 0; const caso = (nome, f) => { if (nt++ % PARTES === PARTE) test(nome, { timeout: 60000 }, f); };
const psql = (d, arq) => execSync(`${process.env.D4_PSQL} -d ${d} -q -At -F '|' -v ON_ERROR_STOP=1 -f ${arq}`, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const P1 = process.env.P1_SQL ?? SQL + "p1_conclusao_guarda.sql", VOLTA = SQL + "p1_conclusao_guarda_volta.sql";
const espera = (ms) => new Promise((f) => setTimeout(f, ms));
function lab(molde = process.env.P1_MOLDE ?? "p1") {
  const db = `p1_${process.pid}_${++nb}`; execSync(`${process.env.D4_PSQL} -q -c "create database ${db} template ${molde}"`);
  const b = liga(db), L = Object.assign(b, { db,
    emitir: async (o = {}) => { const t = new Date(), id = "ORD-20261224-" + String(PARTE) + String(++no).padStart(7, "0"), ord = { versao: "ORD/1", ordem_id: id, emissor: "joana", chave_id: "j1", classe: "hml_baixo_risco", para: D(1), tipo: "executar", tarefa: TAR,
        texto: `[finalidade: p1-${no}] x`, emitida_em: t.toISOString(), expira_em: new Date(+t + (o.seg ?? 3600) * 1e3).toISOString(), ...o.ord };
      const r = await b.rpc("pts_central", "emitir", { conferida: true, origem: o.origem ?? "joana_mcp", humano: ord.emissor, assinatura: {}, ord }); assert.equal(r.status, 201, JSON.stringify(r)); return id; },
    fase: (codigo, fase, x = {}) => b.rpc("pts_central", "fase", { codigo, emissor: "dev1-claude", fase, detalhe: "ok", sessao: "s-" + fase, ...x }),
    vence: (c) => b.run(`update pts_hml.ordens set expira_em = now() - interval '1 second' where ordem_id = '${c}'`),
    /** tudo o que uma recusa não pode mexer: ordens, atividade, caixa, tarefas, eventos, alertas */
    foto: () => b.run(["ordens", "ordem_atividade", "caixa", "tarefas", "eventos", "alertas", "acionamentos_central"].map((t) => `select '${t}', count(*), md5(coalesce(string_agg(x::text, '|' order by x::text), '')) from pts_hml.${t} x`).join(" union all ") + " order by 1"),
    estado: (c) => b.run(`select estado from pts_hml.ordens where ordem_id = '${c}'`),
    linhas: async (c, f = "conclusao") => Number(await b.run(`select count(*) from pts_hml.ordem_atividade a join pts_hml.ordens o on o.id = a.ordem where o.ordem_id = '${c}' and a.fase = '${f}'`)),
    integra: async (c) => (await b.rpc("pts_central_v57", "conferir_fases", { codigo: c })).integra });
  return L;
}
/** recusa com o motivo, sem mudar nada no banco */
async function recusa(l, f, motivo) { const antes = await l.foto(); await assert.rejects(f, (e) => { assert.match(e.message, /CONCLUSÃO RECUSADA \(P-1\)/); assert.match(e.message, motivo); return true; }); assert.equal(await l.foto(), antes, "a recusa mudou o banco"); }
const conclui = (l, c, x) => () => l.fase(c, "conclusao", x);

caso("P1-01 sem recebimento é recusada: ordem pendente, acionada e só com 'execucao'; nada muda", async () => {
  const l = lab(), a = await l.emitir(); await recusa(l, conclui(l, a), /não tem recebimento/);
  await l.run(`select pts_hml._fase(id, para, 'acionamento', 'canal', null, 'central') from pts_hml.ordens where ordem_id = '${a}'`); assert.equal(await l.estado(a), "acionada"); await recusa(l, conclui(l, a), /não tem recebimento/);
  assert.equal((await l.fase(a, "execucao")).status, 201); assert.equal(await l.estado(a), "em_execucao"); await recusa(l, conclui(l, a), /não tem recebimento/);
  assert.equal((await l.fase(a, "recebida")).status, 201); assert.equal((await l.fase(a, "conclusao")).status, 201); assert.equal(await l.estado(a), "concluida"); });
caso("P1-01' contraprova: hoje as três são aceitas", async () => {
  const l = lab("p1_antes"); for (const antes of [[], ["execucao"]]) { const a = await l.emitir(); for (const f of antes) await l.fase(a, f); assert.equal((await l.fase(a, "conclusao")).status, 201); assert.equal(await l.estado(a), "concluida"); } });
caso("P1-02 fora da validade é recusada mesmo recebida e em execução; vale a menor entre a coluna e o texto assinado; sem validade também", async () => {
  const l = lab(), a = await l.emitir(); for (const f of ["recebida", "sessao_iniciada", "execucao"]) await l.fase(a, f); await l.vence(a); await recusa(l, conclui(l, a), /venceu às .*nova ordem assinada/);
  const b = await l.emitir({ seg: 2 }); await l.fase(b, "recebida"); await l.run(`update pts_hml.ordens set expira_em = now() + interval '1 day' where ordem_id = '${b}'`); await espera(2300); await recusa(l, conclui(l, b), /venceu às/);
  const c = await l.emitir(); await l.fase(c, "recebida"); await l.run(`update pts_hml.ordens set expira_em = null, ord = ord - 'expira_em' where ordem_id = '${c}'`); await recusa(l, conclui(l, c), /não tem validade/); });
caso("P1-02' contraprova: hoje a vencida é aceita", async () => { const l = lab("p1_antes"), a = await l.emitir(); await l.fase(a, "recebida"); await l.vence(a); assert.equal((await l.fase(a, "conclusao")).status, 201); });
caso("P1-03 recebimento de outro emissor ou da Central não serve; conclusão em nome de outro agente é recusada", async () => {
  const l = lab(), a = await l.emitir(), grava = (f, por, ag = D(1)) => l.run(`select pts_hml._fase(id, '${ag}', '${f}', 'x', 's', '${por}') from pts_hml.ordens where ordem_id = '${a}'`);
  for (const por of ["central", "d3-hml"]) { await grava("recebida", por); await recusa(l, conclui(l, a), /não tem recebimento/); }
  await l.fase(a, "recebida"); await recusa(l, () => grava("conclusao", "dev1-claude", D(3)), /outro agente/); await recusa(l, () => grava("conclusao", "d3-hml"), /não tem recebimento/);
  assert.equal((await l.fase(a, "conclusao", { emissor: "d3-hml" })).status, 404); assert.equal((await l.fase(a, "conclusao")).status, 201); });
caso("P1-04 recebimento de antes da retomada ou do impedimento não vale; recebida de novo, conclui", async () => {
  const l = lab(); for (const f of ["retomada", "impedimento"]) { const a = await l.emitir(); await l.fase(a, "recebida"); await l.run(`select pts_hml._fase(id, para, '${f}', 'x', null, 'central') from pts_hml.ordens where ordem_id = '${a}'`);
    await recusa(l, conclui(l, a), /nesta rodada/); await l.fase(a, "recebida"); assert.equal((await l.fase(a, "conclusao")).status, 201); } });
caso("P1-05 fluxos lícitos: só recebida, só sessao_iniciada, completo; executar, informar, parar; painel e agente; cadeia íntegra", async () => {
  const l = lab(); for (const [fs_, tipo, origem] of [[["recebida"], "informar", "joana_mcp"], [["sessao_iniciada"], "executar", "painel"], [["recebida", "sessao_iniciada", "execucao"], "executar", "agente"], [["recebida", "execucao"], "parar", "joana_mcp"]]) {
    const a = await l.emitir({ origem, ord: { tipo } }); for (const f of fs_) assert.equal((await l.fase(a, f)).status, 201); assert.equal((await l.fase(a, "conclusao")).status, 201); assert.equal(await l.estado(a), "concluida"); assert.equal(await l.integra(a), true); } });
caso("P1-06 repetir a conclusão: 409 pela Central, recusa pela função interna, sempre uma linha só", async () => {
  const l = lab(), a = await l.emitir(); await l.fase(a, "recebida"); assert.equal((await l.fase(a, "conclusao")).status, 201); const f = await l.foto();
  for (const d of ["ok", "outro"]) assert.equal((await l.fase(a, "conclusao", { detalhe: d })).status, 409); assert.equal(await l.foto(), f);
  await recusa(l, () => l.run(`select pts_hml._fase(id, para, 'conclusao', 'x', 's', 'dev1-claude') from pts_hml.ordens where ordem_id = '${a}'`), /já está encerrada \(concluida\)/); assert.equal(await l.linhas(a), 1); });
/** segura a linha da ordem por `ms` e solta tudo o que esperava ao mesmo tempo */
const segura = (l, c, ms) => l.run(`begin; select 1 from pts_hml.ordens where ordem_id = '${c}' for update; select pg_sleep(${ms / 1000}); commit;`);
caso("P1-07 vinte conclusões ao mesmo tempo: entra uma só, a cadeia fica íntegra", async () => {
  const l = lab(), a = await l.emitir(); await l.fase(a, "recebida"); const t = segura(l, a, 1500); await espera(300);
  const r = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => l.fase(a, "conclusao", { detalhe: "n" + i }))); await t;
  const ok = r.filter((x) => x.value?.status === 201).length; assert.equal(ok, 1); for (const x of r) if (x.reason) assert.match(x.reason.message, /já está encerrada/); else assert.ok([201, 409].includes(x.value.status));
  assert.equal(await l.linhas(a), 1); assert.equal(await l.integra(a), true); });
caso("P1-07' contraprova: hoje as conclusões simultâneas entram repetidas", async () => {
  const l = lab("p1_antes"), a = await l.emitir(); await l.fase(a, "recebida"); const t = segura(l, a, 1500); await espera(300); await Promise.allSettled(Array.from({ length: 8 }, () => l.fase(a, "conclusao"))); await t; assert.ok(await l.linhas(a) > 1); });
caso("P1-08 cancelamento e conclusão ao mesmo tempo, 12 vezes: nunca há conclusão gravada depois do cancelamento, nem impasse (deadlock)", async () => {
  const l = lab(); await Promise.all(Array.from({ length: 12 }, async (_, i) => { const a = await l.emitir(); await l.fase(a, "recebida"); const t = segura(l, a, 500); await espera(150);
    const canc = async () => { await espera(i % 3 * 20); return l.emitir({ ord: { classe: "cancelar", referencia: a, texto: "cancelar" } }); }, fim = async () => { await espera((i + 1) % 3 * 20); return l.fase(a, "conclusao"); };
    const rs = await Promise.allSettled([canc(), fim()]); await t; for (const x of rs) assert.doesNotMatch(String(x.reason?.message), /deadlock/); const seq = (await l.run(`select a.fase from pts_hml.ordem_atividade a join pts_hml.ordens o on o.id = a.ordem where o.ordem_id = '${a}' order by a.id`)).split("\n");
    if (seq.includes("cancelada") && seq.includes("conclusao")) assert.ok(seq.indexOf("conclusao") < seq.indexOf("cancelada"), seq.join()); assert.ok(["concluida", "cancelada"].includes(await l.estado(a)), `${await l.estado(a)} ${seq} ${JSON.stringify(rs.map((x) => x.reason?.message ?? x.value))}`); })); });
caso("P1-09 a ordem que vence enquanto a conclusão espera a trava é recusada", async () => {
  const l = lab(), a = await l.emitir({ seg: 2 }); await l.fase(a, "recebida"); const t = segura(l, a, 2600); await espera(300); await assert.rejects(conclui(l, a), /venceu às/); await t; assert.equal(await l.linhas(a), 0); assert.equal(await l.estado(a), "recebida"); });
caso("P1-10 recuperação autorizada: impedida → reabrir assinado → recebida → concluída; vencida → cancelar → nova ordem → concluída; retomada automática", async () => {
  const l = lab(), a = await l.emitir(); await l.fase(a, "recebida"); await l.fase(a, "impedimento", { detalhe: "falta acesso" }); await recusa(l, conclui(l, a), /nesta rodada/);
  await l.emitir({ ord: { classe: "reabrir", referencia: a, texto: "pode seguir" } }); assert.equal(await l.estado(a), "pendente"); await recusa(l, conclui(l, a), /nesta rodada/); await l.fase(a, "recebida"); assert.equal((await l.fase(a, "conclusao")).status, 201); assert.equal(await l.integra(a), true);
  const txt = "[finalidade: mesma-chave] x", b = await l.emitir({ ord: { texto: txt } }); await l.fase(b, "recebida"); await l.vence(b); await recusa(l, conclui(l, b), /venceu/);
  await l.emitir({ ord: { classe: "cancelar", referencia: b, texto: "venceu" } }); const c = await l.emitir({ ord: { texto: txt } }); await l.fase(c, "recebida"); assert.equal((await l.fase(c, "conclusao")).status, 201);
  const d = await l.emitir(); await l.run(`select pts_hml._fase(id, para, 'acionamento', 'x', null, 'central') from pts_hml.ordens where ordem_id = '${d}'; update pts_hml.ordens set atualizada_em = now() - interval '2 hours' where ordem_id = '${d}'; select pts_hml.central_ciclo();`);
  assert.equal(await l.linhas(d, "retomada"), 1); await l.fase(d, "recebida"); assert.equal((await l.fase(d, "conclusao")).status, 201); });
caso("P1-11 entrega de credencial pela Central continua; a mesma porta não conclui ordem comum nem credencial vencida", async () => {
  const l = lab(), reg = (c) => l.rpc("pts_central_v57", "credencial_registrar", { codigo: c, para: D(1), emissor: "dev1-claude", chave_id: "k2", cifra: "{}" }), nova = (x) => l.emitir({ origem: "painel", ord: { classe: "credencial", emissor: "renato.couto", ...x } });
  const a = await nova(); assert.equal((await reg(a)).status, 201); assert.equal(await l.estado(a), "concluida"); await recusa(l, () => reg(a), /já está encerrada/);
  const b = await l.emitir(); await recusa(l, () => reg(b), /não tem recebimento/); const c = await nova(); await l.vence(c); await recusa(l, () => reg(c), /venceu/);
  const d = await nova(); await recusa(l, conclui(l, d), /não tem recebimento/); });
caso("P1-12 canal Ed25519 do D3: sem recebimento o pedido é registrado como recusado e a ordem fica aberta; recebendo, conclui", async () => {
  process.env.CO_BASE = "p1"; const l = await novo(); const c = await l.pronto([item(1)]); await l.rodar(); await l.janela(c.prp); await l.rodar(); const o = (await l.ordens(c.prp))[0];
  for (const f of ["recebida", "execucao"]) await l.fase(o.codigo, "dev1-claude", "ok", f); assert.equal((await l.fase(o.codigo, "dev1-claude", `ENTREGA: repo=rf-sistemas/solutions-estudio ramo=entrega/${o.codigo.toLowerCase()} commit=${"a".repeat(40)}`)).status, 201);
  await l.passar(30); await l.rodar(); const a = (await l.ordens(c.prp)).find((x) => x.para === D(3)); assert.ok(a, "auditoria emitida");
  const cab = () => l.run("select pts_hml.d3_cabeca_valida('d3-hml')").then((x) => JSON.parse(x).n), n0 = await cab(), r = await l.direto(a.codigo, "PARECER");
  assert.equal(r.status, 422, JSON.stringify(r)); assert.match(r.corpo.erro, /P-1.*recebimento/); assert.equal(await cab(), n0 + 1, "a recusa fica na cadeia do D3");
  assert.equal(await l.conta(`pts_hml.ordem_atividade a join pts_hml.ordens o on o.id = a.ordem where o.ordem_id = '${a.codigo}' and a.fase = 'conclusao'`), 0);
  assert.equal((await l.direto(a.codigo, "ok", "recebida")).status, 201); assert.equal((await l.direto(a.codigo, `PARECER: APROVADO ordem=${a.codigo} commit=${"a".repeat(40)} parecer=rf-sistemas/solutions-tests@${"e".repeat(40)}/p.md sha256=${"b".repeat(64)}`)).status, 201);
  await l.rot.fechar(); });
caso("P1-13 acionamento D4–D8: conclui normal; vencida na sessão é recusada inteira, a sessão ainda pode registrar impedimento", async () => {
  process.env.CO_BASE = "p1"; const l = await novo(), c = await l.pronto([item(6)]); await l.rodar(); await l.janela(c.prp); await l.rodar(); const a = agente(l, l.rot.recebidos[0]); assert.equal((await a.receber()).status, 201);
  await l.run(`update pts_hml.ordens set expira_em = now() - interval '1 second' where ordem_id = '${a.codigo}'`); await assert.rejects(a.concluir("Feito.\n" + a.entrega()), /P-1.*venceu/);
  assert.equal(await l.run("select estado from pts_hml.d4_ac_execucoes"), "em_curso"); await l.run(`update pts_hml.ordens set expira_em = now() + interval '1 hour' where ordem_id = '${a.codigo}'`); assert.equal((await a.concluir("Feito.\n" + a.entrega())).status, 201);
  const q = await l.pedir("Outro pedido: ajustar o rodapé da tela de teste."); await l.responde(q.prot); assert.equal((await l.propor(q, [item(8, "Ajustar o rodapé")])).status, 201); assert.equal((await l.autorizar(q.prot)).status, 201); const d = { prp: await l.run("select codigo from pts_hml.d4_co_propostas order by criada_em desc limit 1") }; await l.rodar(); await l.run("select public.pts_central_janela('encerrar','{}')"); await l.janela(d.prp); await l.passar(15); await l.rodar(); const b = agente(l, l.rot.recebidos.at(-1)); assert.notEqual(b.codigo, a.codigo); assert.equal((await b.receber()).status, 201);
  await l.run(`update pts_hml.ordens set expira_em = now() - interval '1 second' where ordem_id = '${b.codigo}'`); assert.equal((await b.impedir("a ordem venceu")).status, 201); await l.rot.fechar(); });
caso("P1-14 as outras fases não são julgadas: receber, executar e impedir em ordem vencida seguem como hoje", async () => {
  for (const m of ["p1_antes", undefined]) { const l = lab(m), a = await l.emitir(); await l.vence(a); for (const f of ["recebida", "sessao_iniciada", "execucao", "impedimento"]) assert.equal((await l.fase(a, f)).status, 201, f); assert.equal(await l.estado(a), "impedida"); } });
const CAT = `select n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') '||md5(pg_get_functiondef(p.oid))||' '||coalesce(p.proacl::text,'-') from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname !~ '^pg_|information' and p.prokind = 'f'
  union all select tgrelid::regclass||' '||tgname||' '||tgenabled::text||' '||pg_get_triggerdef(oid) from pg_trigger where not tgisinternal order by 1`;
caso("P1-15 instalar duas vezes só acrescenta 1 função e 1 gatilho, com dados antigos intactos; a volta devolve o catálogo idêntico", async () => {
  const l = lab("p1_antes"), a = await l.emitir(); await l.fase(a, "conclusao"); const b = await l.emitir(); await l.fase(b, "execucao"); const f = await l.foto(), k = await l.run(CAT);
  for (let i = 0; i < 2; i++) psql(l.db, P1); const mais = (await l.run(CAT)).split("\n").filter((x) => !k.split("\n").includes(x)); assert.equal(mais.length, 2, mais.join("\n")); assert.equal(await l.foto(), f);
  await assert.rejects(conclui(l, b), /P-1/); for (let i = 0; i < 2; i++) psql(l.db, VOLTA); assert.equal(await l.run(CAT), k); assert.equal(await l.foto(), f); assert.equal((await l.fase(b, "conclusao")).status, 201); });
caso("P1-16 fora da base conferida a instalação se recusa e não deixa nada", async () => {
  const l = lab("p1_antes"); await l.run("do $x$ begin execute replace(pg_get_functiondef('pts_hml._fase(bigint,text,text,text,text,text)'::regprocedure), 'left(p_detalhe, 2000)', 'left(p_detalhe, 1999)'); end $x$"); const k = await l.run(CAT);
  assert.throws(() => psql(l.db, P1), /P-1 NÃO INSTALADO/); assert.equal(await l.run(CAT), k); });
caso("P1-17 a conferência prévia só lê e lista as ordens abertas que a guarda recusaria", async () => {
  const l = lab("p1_antes"), sem = await l.emitir(), boa = await l.emitir(), velha = await l.emitir(); await l.fase(sem, "execucao"); await l.fase(boa, "recebida"); await l.fase(velha, "recebida"); await l.vence(velha);
  const f = await l.foto(), r = psql(l.db, SQL + "conferir_antes.sql").split("\n"); assert.equal(await l.foto(), f); const ab = r.filter((x) => x.startsWith("ordem aberta")); assert.equal(ab.length, 2, ab.join("\n"));
  assert.match(ab.find((x) => x.includes(sem)), /\|f\|sem recebimento/); assert.match(ab.find((x) => x.includes(velha)), /\|f\|vencida/); assert.equal(r.filter((x) => /^(função|gatilho)/.test(x) && x.includes("|f|")).length, 0, r.join("\n"));
  await l.fase(velha, "conclusao"); await l.fase(boa, "conclusao"); await l.fase(sem, "conclusao"); assert.match(psql(l.db, SQL + "conferir_antes.sql"), /conclusões de dev1-claude em 14 dias\|f\|3 no total; 1 sem recebimento; 1 fora da validade/);
  assert.doesNotMatch(fs.readFileSync(SQL + "conferir_antes.sql", "utf8").replace(/--.*/g, ""), /\b(insert|update|delete|create|drop|alter|grant|lock)\b/i); });
caso("P1-18 PIL-03: conclusão aceita aparece no aviso imediato; a recusada não gera aviso", async () => {
  const l = lab("p1_pil03"), a = await l.emitir(), avisos = async () => Number(await l.run(`select count(*) from pts_hml.ordem_atividade where fase = 'conclusao'`)), sinais = () => l.run(process.env.P1_SINAIS);
  const s0 = await sinais(); await recusa(l, conclui(l, a), /recebimento/); assert.equal(await sinais(), s0); await l.fase(a, "recebida"); const s1 = await sinais(); assert.equal((await l.fase(a, "conclusao")).status, 201); assert.equal(await avisos(), 1); assert.notEqual(await sinais(), s1); });
caso("P1-19 retomada pela Central em curso no mesmo instante: a conclusão espera, vê a retomada e é recusada", async () => {
  const l = lab(), a = await l.emitir(); await l.fase(a, "recebida"); const t = l.run(`begin; select pts_hml._fase(id, para, 'retomada', 'x', null, 'central') from pts_hml.ordens where ordem_id = '${a}'; select pg_sleep(1.2); commit;`); await espera(400);
  await assert.rejects(conclui(l, a), /nesta rodada/); await t; assert.equal(await l.linhas(a), 0); assert.equal(await l.estado(a), "pendente"); });

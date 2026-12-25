// Identidade de sessão (D1): retomada automática, reabertura e execução duplicada distinguidas pela A8 de referência (a consulta oficial do D8; ver a8_referencia.test.mjs).
// Cada caso roda no banco SEM guarda (molde_sem: o registro aceita tudo, como o HML hoje) e COM PN-05b + PN-10 + E-1 (molde).
import { test } from "node:test"; import assert from "node:assert/strict"; import { execFileSync } from "node:child_process"; import { readFileSync, existsSync } from "node:fs";
const { X, PSQL, A8, A8_D5 } = process.env, [cmd, ...arg] = PSQL.split(" ");
const { novo, abrir, emitir, ciclo, passar, rotinaD3, prep, est, D3, TSK } = await import(X + "/apoio.mjs");
const D1 = "dev1-claude", U1 = "4de8b804-8e6c-5b7e-b480-3b0443c3a8ef", U2 = "5791cc39-e21a-54d8-a213-77ab49cf0b4d", RUN = (n) => `https://github.com/rf-sistemas/solutions-estudio/actions/runs/5172${n}`;
const a8 = (b, f = A8) => Object.fromEntries(execFileSync(cmd, [...arg, "-d", b.db, "-At", "-F", "|", "-q", "-v", "ON_ERROR_STOP=1", "-f", f], { encoding: "utf8" }).trim().split("\n").filter(Boolean)
  .map((l) => l.split("|")).map((c) => [c[0], f === A8 ? { aceitos: +c[4], retomadas_auto: +c[5], reaberturas: +c[6], chaves: +c[7], fases_sem_sessao: +c[8], veredito: c[9] } : { veredito: c.at(-1) }]));
const pronto = async (suf, janela = { [D1]: 6 }) => { prep(); const b = await novo({ molde: "molde" + suf, janela: null }); assert.equal((await abrir(b, janela, [TSK])).status, 201); return b; };
const exe = async (b, n) => { const x = await emitir(b, { para: D1, tipo: "executar", texto: `[finalidade: entrega-${n}] faça` }); assert.equal(x.ac?.acionado, true); return x; };
const fase = async (b, c, f, sessao, detalhe = "") => { try { return (await b.central("fase", { emissor: D1, codigo: c, fase: f, detalhe, sessao })).status; } catch (e) { return e.message.startsWith("central: ") ? "recusada" : e.message.slice(0, 80); } };
const entrega = (c) => `feito\nENTREGA: repo=rf-sistemas/solutions-estudio ramo=entrega/${c.toLowerCase()} commit=${"a".repeat(40)}`;
const reabrir = (b, c) => b.run(`select pts_hml._fase(id, para, 'retomada', 'reaberta pelo Renato (lab)', null, 'renato.couto') from pts_hml.ordens where ordem_id = '${c}'`);
const diz = (k, o) => console.log(`${k} ${JSON.stringify(o)}`);
const d5 = (b) => (A8_D5 && existsSync(A8_D5) ? Object.fromEntries(Object.entries(a8(b, A8_D5)).map(([k, v]) => [k, v.veredito])) : null);

const casos = {
  async retomada(b) { const x = await exe(b, 1); passar(b, 21); const r = await ciclo(b); assert.equal(r[0]?.acionado, true);   // 1ª sessão nunca veio; a retomada liberou outro acionamento
    for (const [f, d] of [["recebida", "ok"], ["sessao_iniciada", "início"], ["execucao", "x"]]) await fase(b, x.codigo, f, U2, d); await fase(b, x.codigo, "conclusao", U2, entrega(x.codigo)); return x.codigo; },
  async reabertura(b) { const x = await exe(b, 1); await fase(b, x.codigo, "recebida", U1, "ok"); await fase(b, x.codigo, "impedimento", U1, "falta X"); reabrir(b, x.codigo);
    await fase(b, x.codigo, "recebida", U2, "ok"); await fase(b, x.codigo, "conclusao", U2, entrega(x.codigo)); return x.codigo; },
  async duplicada(b) { const x = await exe(b, 1); const s = [await fase(b, x.codigo, "recebida", U1, "ok"), await fase(b, x.codigo, "sessao_iniciada", U1, "início"),
      await fase(b, x.codigo, "recebida", U2, "ok"), await fase(b, x.codigo, "execucao", U2, "x"), await fase(b, x.codigo, "conclusao", U2, entrega(x.codigo))]; return [x.codigo, s]; },
  async ponte_antiga(b) { const x = await exe(b, 1); await fase(b, x.codigo, "recebida", RUN(1), "ordem conferida pela ponte"); await fase(b, x.codigo, "sessao_iniciada", RUN(2), "sessão " + U1);
    const e = await fase(b, x.codigo, "execucao", RUN(3), "ramo entrega/x"); await fase(b, x.codigo, "conclusao", RUN(4), "Sessão " + U1 + ". " + entrega(x.codigo)); return [x.codigo, e]; },
  async so_recebida(b) { const x = await exe(b, 1); await fase(b, x.codigo, "recebida", RUN(1), "ordem conferida pela ponte"); return x.codigo; },
};
test("IS-01 retomada automática: a 1ª sessão não veio, a Central reaciona e a 2ª sessão é a única — ok, retomadas_auto 1, reaberturas 0 (sem e com guarda)", async () => {
  for (const suf of ["_sem", ""]) { const b = await pronto(suf), c = await casos.retomada(b), r = a8(b)[c]; diz("IS-01" + suf, { a8: r, d5: d5(b)?.[c] ?? null });
    assert.deepEqual(r, { aceitos: 2, retomadas_auto: 1, reaberturas: 0, chaves: 1, fases_sem_sessao: 0, veredito: "ok" }); }
});
test("IS-02 reabertura: sessão A impede, o Renato reabre, a sessão B conclui — ok, 1 chave por ciclo, reaberturas 1 (sem e com guarda)", async () => {
  for (const suf of ["_sem", ""]) { const b = await pronto(suf), c = await casos.reabertura(b), r = a8(b)[c]; diz("IS-02" + suf, { a8: r, d5: d5(b)?.[c] ?? null });
    assert.equal(r.veredito, "ok"); assert.equal(r.reaberturas, 1); assert.equal(r.chaves, 1); }
});
test("IS-03 execução duplicada: duas sessões no mesmo ciclo — sem guarda o registro aceita e a A8 acusa SESSÃO A MAIS; com a PN-10 a 2ª é recusada e fica ok", async () => {
  const b0 = await pronto("_sem"), [c0, s0] = await casos.duplicada(b0), b1 = await pronto(""), [c1, s1] = await casos.duplicada(b1);
  diz("IS-03", { sem: { gravou: s0, a8: a8(b0)[c0], d5: d5(b0)?.[c0] ?? null }, com: { gravou: s1, a8: a8(b1)[c1] } });
  assert.equal(a8(b0)[c0].veredito, "SESSÃO A MAIS"); assert.deepEqual(s1, [201, 201, "recusada", "recusada", "recusada"]); assert.notEqual(a8(b1)[c1].veredito, "SESSÃO A MAIS");
});
test("IS-04 ponte de hoje (execução do GitHub no campo, sessão só no detalhe de algumas fases): conferir: sessão não identificada — nunca ok; com a PN-10, a execução sem sessão é recusada", async () => {
  const b0 = await pronto("_sem"), [c0, e0] = await casos.ponte_antiga(b0), b1 = await pronto(""), [c1, e1] = await casos.ponte_antiga(b1);
  diz("IS-04", { sem: { execucao: e0, a8: a8(b0)[c0], d5: d5(b0)?.[c0] ?? null }, com: { execucao: e1, a8: a8(b1)[c1] } });
  assert.equal(e0, 201); assert.equal(a8(b0)[c0].veredito, "conferir: sessão não identificada"); assert.equal(e1, "recusada");
});
test("IS-05 só a recebida, sem sessão em nenhuma fase: conferir: sessão não identificada — nunca ok", async () => {
  const b = await pronto("_sem"), c = await casos.so_recebida(b), r = a8(b)[c]; diz("IS-05", { a8: r, d5: d5(b)?.[c] ?? null }); assert.equal(r.veredito, "conferir: sessão não identificada");
});
test("IS-06 D3 pelo canal direto (sessão estável no campo): ok, a mesma chave em todas as fases", async () => {
  const b = await pronto("", { [D3]: 1 }), x = await emitir(b, { texto: "[finalidade: auditoria-1] audite" }); await rotinaD3(b, x.codigo, { sessao: "s-1", conclusao: "PARECER: APROVADO (laboratório)" });
  const r = a8(b)[x.codigo]; diz("IS-06", { a8: r }); assert.equal(est(b, x.codigo), "concluida"); assert.equal(r.veredito, "ok"); assert.equal(r.chaves, 1);
});
test("IS-07 a A8 de referência é só leitura e não depende da PN-10 instalada (roda igual em banco sem guarda)", async () => {
  const b = await pronto("_sem"), sql = readFileSync(A8, "utf8"); assert.doesNotMatch(sql, /\b(insert|update|delete|create|alter|drop|grant|truncate)\b/i); assert.doesNotMatch(sql, /d1_sessao_chave|d1_sessao_efetiva/);
  execFileSync(cmd, [...arg, "-d", b.db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-c", "set default_transaction_read_only = on", "-f", A8]);
});
test("IS-08 contrato: a A8 de referência usa a MESMA chave da PN-10 (regex e regra da execução do GitHub) e a ponte nova só manda formatos que essa chave aceita", async () => {
  const pn10 = readFileSync(new URL("../../guarda-simultaneidade/sql/pn10.sql", import.meta.url), "utf8"), a = readFileSync(A8, "utf8");
  const re = "(?:^|[^[:alpha:]])[Ss]ess[ãa]o:?[[:space:]]+([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}|session_[A-Za-z0-9]+|cse_[A-Za-z0-9]+)", run = "!~* '/actions/runs/'", num = "!~ '^(gha-)?[0-9]+$'", pre = "'^(session|cse)_', '')";
  for (const t of [pn10, a]) { assert.ok(t.includes(re)); assert.ok(t.includes(run)); assert.ok(t.includes(num)); assert.ok(t.includes(pre)); }
  const { sessaoReal } = await import(new URL("../../ponte/v2/sessao.mjs", import.meta.url)), b = await pronto("");
  for (const s of ["5791cc39-e21a-54d8-a213-77ab49cf0b4d", "session_01ABCdef", "cse_019f95wBKAubPgZJF7N61DPF"]) { assert.equal(sessaoReal(s), s); assert.equal(b.run(`select pts_hml.d1_sessao_chave('${s}', '')`), s.replace(/^(session|cse)_/, "")); }
});

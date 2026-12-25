// PN-10 × A8 do D8 (e3ecde0), ORD-20261225-82DWY2KC. A chave e os 22 casos do D8 são lidos do git por SHA, sem cópia nem edição.
// Cada caso do D8 é gravado, fase por fase, num banco com a PN-10 (ANTES = 2ac9cda; AGORA = este commit) e conferido com a A8 do D8.
import { test } from "node:test"; import assert from "node:assert/strict"; import { execFileSync } from "node:child_process"; import { readFileSync, writeFileSync } from "node:fs";
const { PSQL, PN10, PN10_ANTES, D8_SQL, D8_CASOS, T } = process.env, [cmd, ...arg] = PSQL.split(" ");
const run = (db, ...a) => execFileSync(cmd, [...arg, "-d", db, "-At", "-F", "|", "-q", "-v", "ON_ERROR_STOP=1", ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim().split("\n").filter(Boolean);
const d8 = readFileSync(D8_SQL, "utf8"), A8 = d8.slice(d8.indexOf("-- A8. "), d8.indexOf("-- A9. ")).split("\n").filter((l) => !/^ *--/.test(l)).join("\n");
const chaveD8 = /(regexp_replace\(case[\s\S]*?'\^\(session\|cse\)_', ''\)) as sid/.exec(A8)[1];
const casos = readFileSync(D8_CASOS, "utf8"), corte = casos.indexOf("-- nova ponte do D1"), esquema = casos.slice(0, corte), fatos = casos.slice(corte);
const ins = "insert into pts_hml.ordem_atividade (ordem, fase, por, sessao, detalhe, em) values (o, p[1], case p[2] when 'ag' then 'dev1-claude' else p[2] end, s, d, t);";
assert.equal(esquema.split(ins).length, 2);
const uuid = "5791cc39-e21a-54d8-a213-77ab49cf0b4d", RUN = "https://github.com/x/y/actions/runs/111";
function banco(nome, guarda) {
  run("postgres", "-c", `create database ${nome} template template0`); const f = `${T}/${nome}.sql`;
  writeFileSync(f, esquema.replace(ins, `begin ${ins} exception when raise_exception then if sqlerrm not like 'central: %' then raise; end if; insert into recusas values (p_id, p[1]); end;`).replace("create table esperado", "create table recusas (ordem_id text, fase text);\ncreate table esperado"));
  run(nome, "-f", f); if (guarda) run(nome, "-f", guarda); writeFileSync(f, fatos); run(nome, "-f", f);
  writeFileSync(f, A8); const v = Object.fromEntries(run(nome, "-f", f).map((l) => l.split("|")).map((c) => [c[0], c.at(-1)])), rec = {};
  for (const [c, x] of run(nome, "-c", "select ordem_id, fase from recusas").map((l) => l.split("|"))) (rec[c] ??= []).push(x);
  return { v, rec, quer: Object.fromEntries(run(nome, "-c", "select ordem_id, veredito from esperado").map((l) => l.split("|"))) };
}
const al = {}; const de = (k) => (al[k] ??= banco("al_" + k, { sem: null, antes: PN10_ANTES, agora: PN10 }[k]));
const S = ["session_019f95wXyZ", "cse_019f95wXyZ", uuid, uuid.toUpperCase(), "s-1", "dev3-rotina 25/12 14:30", "49339969067", "gha-49339969067", " 49339969067 ", "GHA-1", "gha-", "12ab", RUN, " " + RUN, "github.com/x/y/actions/runs/1", "/actions/runs/1", "execução " + RUN, "", "  ", null, "session_", "cse_session_x"];
const DET = ["", "nada", "sessão " + uuid, "Sessão: session_019f95wXyZ", "sessao cse_019f95wXyZ", "possessão " + uuid, "sessão desconhecida", null];

test("AL-01 a chave da PN-10 é igual à da A8 do D8 em todas as combinações de campo e detalhe (antes: diferente nos três pontos)", () => {
  const lit = (x) => (x === null ? "null" : `'${x}'`), vals = S.flatMap((s) => DET.map((d) => `(${lit(s)}, ${lit(d)})`)).join(","), dif = {};
  for (const k of ["antes", "agora"]) { de(k); dif[k] = run("al_" + k, "-c", `select distinct coalesce(sessao, 'NULO') from (values ${vals}) a(sessao, detalhe) where pts_hml.d1_sessao_chave(sessao, detalhe) is distinct from ${chaveD8}`); }
  console.log(`AL-01 ${JSON.stringify({ combinacoes: S.length * DET.length, campos_diferentes: dif })}`);
  assert.deepEqual(dif.agora, []); for (const s of ["cse_019f95wXyZ", "49339969067", "gha-49339969067", "github.com/x/y/actions/runs/1"]) assert.ok(dif.antes.includes(s), s);
});
// escrito a partir da regra: só é recusada a fase de outra sessão, a sem sessão depois do vínculo e a recebida repetida sem ser a dona
const RECUSA = { N3: ["recebida", "sessao_iniciada"], N5: ["execucao"], N6: ["sessao_iniciada", "conclusao"], N7: ["conclusao"], H1: ["sessao_iniciada"], H3: ["sessao_iniciada"], H5: ["recebida"] };
test("AL-02 os 22 casos do D8 com a PN-10: recusa só o que a regra manda (antes: recusava a mesma sessão em N9 e tratava o número da execução como dona em H5)", () => {
  const a = de("antes"), g = de("agora"); console.log(`AL-02 ${JSON.stringify({ antes: a.rec, agora: g.rec })}`);
  assert.equal(Object.keys(g.quer).length, 22); assert.deepEqual(g.rec, RECUSA); assert.deepEqual(a.rec.N9, ["sessao_iniciada"]); assert.deepEqual(a.rec.H5, ["recebida", "sessao_iniciada"]);
});
test("AL-03 sem a PN-10 a A8 do D8 dá os 22 vereditos esperados; com ela, todo SESSÃO A MAIS teve recusa e nenhum sobra; os que ela não recusa ficam com o veredito do D8", () => {
  const s = de("sem"), g = de("agora"); assert.deepEqual(s.v, s.quer);
  const mais = Object.keys(s.v).filter((c) => s.v[c] === "SESSÃO A MAIS"); assert.equal(mais.length, 5); for (const c of mais) assert.ok(g.rec[c], c);
  assert.ok(!Object.values(g.v).includes("SESSÃO A MAIS")); for (const c in g.v) if (!g.rec[c]) assert.equal(g.v[c], g.quer[c], c);
  console.log(`AL-03 ${JSON.stringify({ sessao_a_mais_sem_guarda: mais, com_guarda: Object.fromEntries(Object.keys(g.rec).map((c) => [c, g.v[c]])) })}`);
});
test("AL-04 reabertura: o ciclo da PN-10 abre exatamente nas mesmas linhas que a A8 do D8 chama de reabertura (N4 e N5; nunca a retomada da Central nem o impedimento sozinho)", () => {
  de("sem"); const f = `${T}/al4.sql`; writeFileSync(f, A8.slice(0, A8.indexOf("\nk as (")).replace(/,\s*$/, "") + " select o.ordem_id, g.id from g join o on o.id = g.ordem where g.reabre order by 2");
  const doD8 = run("al_sem", "-f", f), limite = /select max\(r\.id\) into lim from ordem_atividade r where ([\s\S]*?);\n/.exec(readFileSync(PN10, "utf8"))[1].replaceAll("ordem_atividade", "pts_hml.ordem_atividade").replaceAll("new.ordem", "x.id");
  const daPN10 = run("al_sem", "-c", `select x.ordem_id, r.id from pts_hml.ordens x, pts_hml.ordem_atividade r where ${limite} order by 2`);
  console.log(`AL-04 ${JSON.stringify(doD8)}`); assert.deepEqual(daPN10, doD8); assert.deepEqual(doD8.map((l) => l.split("|")[0]), ["N4", "N5"]);
});

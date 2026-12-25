// A8 de referência × A8 oficial do D8 (d67957a), ORD-20261225-0T6EDG6T. A consulta, os 22 casos e a referência anterior (459e44e) são lidos do git por SHA.
// Os fatos ficam num banco só; cada versão da consulta roda sobre os mesmos fatos.
import { test } from "node:test"; import assert from "node:assert/strict"; import { execFileSync } from "node:child_process"; import { readFileSync, writeFileSync } from "node:fs";
const { PSQL, A8, A8_ANTES, D8_SQL, D8_OFICIAL, D8_CASOS, T } = process.env, [cmd, ...arg] = PSQL.split(" ");
const run = (db, ...a) => execFileSync(cmd, [...arg, "-d", db, "-At", "-F", "|", "-q", "-v", "ON_ERROR_STOP=1", ...a], { encoding: "utf8" }).trim().split("\n").filter(Boolean);
const limpa = (s) => s.split("\n").filter((l) => !/^ *--/.test(l)).join("\n").trim(), bloco = (f) => { const s = readFileSync(f, "utf8"); return limpa(s.slice(s.indexOf("-- A8. "), s.indexOf("-- A9. "))); };
const ref = limpa(readFileSync(A8, "utf8")), oficial = bloco(D8_OFICIAL), FALSOS = ["A3", "A4", "A5", "A6", "H4"];
run("postgres", "-c", "create database a8ref template template0"); run("a8ref", "-f", D8_CASOS);
const quer = Object.fromEntries(run("a8ref", "-c", "select ordem_id, veredito from esperado order by 1").map((l) => l.split("|")));
let n = 0; const julga = (sql) => { const f = `${T}/a8ref${n++}.sql`; writeFileSync(f, sql); return Object.fromEntries(run("a8ref", "-f", f).map((l) => l.split("|")).map((c) => [c[0], c.at(-1)])); };
const falsoOk = (v) => Object.keys(quer).filter((c) => v[c] === "ok" && quer[c] !== "ok");

test("AR-01 a consulta da referência é a A8 oficial do D8 (d67957a), letra por letra, e a de e3ecde0 é a mesma", () => {
  assert.ok(oficial.startsWith("with p as (") && oficial.endsWith("from r order by id;")); assert.equal(ref, oficial); assert.equal(bloco(D8_SQL), oficial);
});
test("AR-02 os 22 casos do D8: a referência dá os 22 vereditos esperados e nenhum 'ok' indevido; a anterior (459e44e) dava 'ok' em H4, A3, A4, A5 e A6", () => {
  const antes = julga(readFileSync(A8_ANTES, "utf8")), agora = julga(ref); assert.equal(Object.keys(quer).length, 22);
  console.log(`AR-02 ${JSON.stringify(Object.fromEntries(FALSOS.map((c) => [c, { antes: antes[c], agora: agora[c] }])))}`);
  assert.deepEqual(falsoOk(antes), FALSOS); assert.deepEqual(falsoOk(agora), []); assert.deepEqual(agora, quer);
});
// cada defeito anula na consulta a regra de UM dos casos: o 'ok' indevido precisa voltar nele
// (A3: a regra passa a dizer 'ok'; só tirá-la não basta, porque 'aceita sem sessão' ainda segura o caso)
const DEFEITOS = [["H4", "sum(k.sem_nome)", "sum(k.sem_nome) filter (where k.sessoes = 0)"], ["A3", "'sem acionamento aceito'", "'ok'"],
  ["A4", "when fases = 0 and ultimo < now() - interval '20 minutes' then 'aceita sem sessão'\n       when fases = 0 then 'acionada, aguardando a sessão'", ""],
  ["A5", "when fases = 0 then 'acionada, aguardando a sessão'", ""], ["A6", "when aceitos = 0 and fases > 0 then 'conferir: sessão sem acionamento registrado'\n       when aceitos = 0 then", "when aceitos = 0 and fases = 0 then"]];
test("AR-03 contraprovas: sem a regra de cada um dos cinco casos, o 'ok' indevido volta nele e a prova percebe", () => {
  const r = {}; for (const [c, de, para] of DEFEITOS) { assert.equal(ref.split(de).length, 2, c); r[c] = falsoOk(julga(ref.replace(de, para))); assert.ok(r[c].includes(c), c); }
  console.log(`AR-03 ${JSON.stringify(r)}`);
});

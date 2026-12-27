// node --test laboratorio/inventario-d1-d2/testes/conferir.test.mjs
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path";
import { conferir, disputadas, funcoes } from "../conferir.mjs";
const A = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "../afirmacoes.json"), "utf8"));
const TXT = fs.readFileSync(path.join(import.meta.dirname, "../INVENTARIO.md"), "utf8");
test("IN-01 toda afirmação confere no commit citado", () => { for (const a of A) assert.equal(conferir(a), null, a.id); });
test("IN-02 afirmação invertida é acusada, uma a uma", () => { for (const a of A) assert.notEqual(conferir({ ...a, deve_existir: !a.deve_existir }), null, a.id); });
test("IN-03 commit que não está no clone é falta de prova, nunca 'não existe'", () => { assert.match(conferir({ ...A.find((a) => !a.deve_existir), commit: "0".repeat(40) }), /fora deste clone/); });
test("IN-04 arquivo ausente não vale como 'trecho não existe'", () => { const a = A.find((x) => !x.deve_existir && x.padrao); assert.equal(conferir({ ...a, arquivo: "nao/existe" }), "arquivo ausente"); });
test("IN-05 disputa de função: acha com outra caixa e outro arquivo; função nova e função alheia não contam", () => {
  const d = disputadas("CREATE OR REPLACE FUNCTION a.f(x int) create function a.nova() create or replace function a.g()", [{ ramo: "r1", sql: "create or replace function A.F (y text)" }, { ramo: "r2", sql: "create or replace function a.h()" }]);
  assert.deepEqual(d, { total: 2, disputadas: { "a.f": ["r1"] } }); assert.equal(funcoes("").size, 0);
});
test("IN-06 o inventário e as afirmações citam os mesmos códigos", () => {
  const doc = new Set([...TXT.matchAll(/\b(E\d\d|L\d[a-e])\b/g)].map((m) => m[1])); assert.deepEqual([...doc].sort(), A.map((a) => a.id).sort());
});

import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawnSync } from "node:child_process";
import { gerar, conferir, trocar, validar, ErroEscala } from "../escala.mjs";
const D = path.dirname(import.meta.dirname), exemplo = () => JSON.parse(fs.readFileSync(D + "/exemplo.json", "utf8"));
const cfg = (o = {}) => ({ inicio: "2027-01-04", dias: 1, turnos: [{ id: "d", inicio: "07:00", horas: 12, vagas: 1 }], pessoas: [{ id: "a" }, { id: "b" }], ...o });
const esc = (c, linhas, horas) => { const vaga = (t) => c.turnos.find((x) => x.id === t).vagas, atribuicoes = linhas.map(([data, turno, ...pessoas]) => ({ data, turno, pessoas }));
  const faltas = atribuicoes.filter((x) => x.pessoas.length < vaga(x.turno)).map((x) => ({ data: x.data, turno: x.turno, vagas: vaga(x.turno) - x.pessoas.length }));
  return { versao: "escala-exemplo/1", completa: !faltas.length, atribuicoes, faltas, horas }; };
const quebra = (c, e, re) => { const r = conferir(c, e); assert.equal(r.ok, false); assert.match(r.problemas.join("\n"), re); };

test("E-01 exemplo: completo, sem regra quebrada e com as horas certas", () => {
  const c = exemplo(), e = gerar(c); assert.deepEqual(conferir(c, e), { ok: true, problemas: [] }); assert.equal(e.completa, true); assert.equal(e.atribuicoes.length, 28);
  assert.equal(Object.values(e.horas).reduce((a, b) => a + b), 14 * 36);
});
test("E-02 mesma entrada, mesma saída, sem mexer na entrada", () => { const c = exemplo(), copia = structuredClone(c); assert.deepEqual(gerar(c), gerar(c)); assert.deepEqual(c, copia); });
test("E-03 divide as horas: a diferença no exemplo é de no máximo um turno", () => { const h = Object.values(gerar(exemplo()).horas); assert.ok(Math.max(...h) - Math.min(...h) <= 12, h.join()); });
test("E-04 descanso: exatamente no limite pode, uma hora a menos não", () => {
  const c = (d) => cfg({ dias: 2, pessoas: [{ id: "a" }], regras: { descansoHoras: d } });
  assert.equal(gerar(c(12)).completa, true); assert.deepEqual(gerar(c(13)).faltas, [{ data: "2027-01-05", turno: "d", vagas: 1 }]);
  quebra(c(13), esc(c(13), [["2027-01-04", "d", "a"], ["2027-01-05", "d", "a"]], { a: 24 }), /menos de 13 h de descanso/);
});
test("E-05 7 dias corridos: o 8º dia abre janela nova, e o limite exato pode", () => {
  const c = cfg({ dias: 8, pessoas: [{ id: "a" }], regras: { maxHoras7Dias: 72 } }), e = gerar(c);
  assert.deepEqual(e.faltas.map((f) => f.data), ["2027-01-10"]); assert.equal(e.horas.a, 84); assert.equal(conferir(c, e).ok, true);
  const dias = Array.from({ length: 8 }, (_, i) => [`2027-01-${String(4 + i).padStart(2, "0")}`, "d", "a"]); quebra(c, esc(c, dias, { a: 96 }), /84 h em 7 dias \(máximo 72\)/);
});
test("E-06 ausência vale também para a noite que entra no dia da ausência", () => {
  const c = cfg({ turnos: [{ id: "n", inicio: "19:00", horas: 12, vagas: 1 }], pessoas: [{ id: "a", ausencias: ["2027-01-05"] }, { id: "b" }] });
  assert.deepEqual(gerar(c).atribuicoes[0].pessoas, ["b"]); quebra(c, esc(c, [["2027-01-04", "n", "a"]], { a: 12, b: 0 }), /a está ausente/);
  c.turnos[0].horas = 5; assert.deepEqual(gerar(c).atribuicoes[0].pessoas, ["a"], "termina à meia-noite: não toca o dia seguinte");
});
test("E-07 falta gente: deixa a vaga aberta e avisa, nunca quebra regra", () => {
  const c = cfg({ turnos: [{ id: "d", inicio: "07:00", horas: 12, vagas: 3 }] }), e = gerar(c);
  assert.equal(e.completa, false); assert.deepEqual(e.faltas, [{ data: "2027-01-04", turno: "d", vagas: 1 }]); assert.equal(conferir(c, e).ok, true);
});
test("E-08 vira mês, ano e 29 de fevereiro", () => {
  assert.deepEqual(gerar(cfg({ inicio: "2027-12-31", dias: 2 })).atribuicoes.map((a) => a.data), ["2027-12-31", "2028-01-01"]);
  assert.deepEqual(gerar(cfg({ inicio: "2028-02-28", dias: 3 })).atribuicoes.map((a) => a.data), ["2028-02-28", "2028-02-29", "2028-03-01"]);
});
test("E-09 configuração errada é recusada com o motivo", () => {
  const t = cfg().turnos[0];
  for (const [o, re] of [[{ inicio: "2027-02-29" }, /inicio/], [{ dias: 0 }, /dias/], [{ dias: 1.5 }, /dias/], [{ dias: 367 }, /dias/], [{ turnos: [] }, /turnos/], [{ pessoas: null }, /pessoas/], [{ turnos: [t, t] }, /repetido/],
    [{ pessoas: [{ id: "a" }, { id: "a" }] }, /repetido/], [{ pessoas: [{ id: "__proto__ x" }] }, /id/], [{ turnos: [{ ...t, inicio: "24:00" }] }, /HH:MM/], [{ turnos: [{ ...t, horas: 25 }] }, /horas/], [{ turnos: [{ ...t, vagas: 0 }] }, /vagas/],
    [{ pessoas: [{ id: "a", ausencias: ["ontem"] }] }, /ausencias/], [{ regras: { descanso: 1 } }, /desconhecida/], [{ regras: { maxHoras7Dias: "48" } }, /maxHoras7Dias/], [{ regras: [] }, /regras/]])
    assert.throws(() => gerar(cfg(o)), (e) => e instanceof ErroEscala && re.test(e.message), JSON.stringify(o));
  for (const x of [null, undefined, [], "x"]) assert.equal(validar(x).length, 1);
});
test("E-10 conferir pega escala adulterada", () => {
  const c = exemplo(), boa = gerar(c), com = (f) => { const e = structuredClone(boa); f(e); return e; };
  for (const [f, re] of [[(e) => e.horas["pessoa-1"]++, /horas de pessoa-1/], [(e) => e.atribuicoes.pop(), /sem registro/], [(e) => e.atribuicoes.push(e.atribuicoes[0]), /turno repetido/], [(e) => { e.atribuicoes[0].pessoas[0] = "intruso"; }, /desconhecida intruso/],
    [(e) => { e.atribuicoes[0].pessoas[1] = e.atribuicoes[0].pessoas[0]; }, /pessoa repetida/], [(e) => e.atribuicoes[0].pessoas.push("pessoa-7"), /mais pessoas que vagas/], [(e) => e.atribuicoes[0].pessoas.pop(), /faltas declaradas/],
    [(e) => { e.completa = false; }, /completa não bate/], [(e) => { e.atribuicoes[0].data = "2030-01-01"; }, /fora da configuração/], [(e) => { e.horas.intruso = 0; }, /horas de pessoa desconhecida/], [(e) => { e.versao = "2"; }, /versão/]]) quebra(c, com(f), re);
  for (const x of [null, {}, []]) assert.equal(conferir(c, x).ok, false);
});
test("E-11 troca: vale quando cabe; recusada não altera nada", () => {
  const c = cfg({ dias: 2, regras: { descansoHoras: 13 } }), e = gerar(c), copia = structuredClone(e); assert.deepEqual(e.atribuicoes.map((a) => a.pessoas[0]), ["a", "b"]);
  assert.throws(() => trocar(c, e, { data: "2027-01-04", turno: "d", sai: "a", entra: "b" }), /descanso/);
  assert.throws(() => trocar(c, e, { data: "2027-01-04", turno: "d", sai: "b", entra: "a" }), /não está/);
  assert.throws(() => trocar(c, e, { data: "2027-01-04", turno: "d", sai: "a", entra: "z" }), /desconhecida z/);
  assert.throws(() => trocar(c, e, { data: "2027-01-09", turno: "d", sai: "a", entra: "b" }), /não existe/); assert.throws(() => trocar(c, e), ErroEscala);
  assert.throws(() => trocar(c, { ...e, completa: false }, { data: "2027-01-04", turno: "d", sai: "a", entra: "b" }), /partida/);
  const c2 = cfg(), n = trocar(c2, gerar(c2), { data: "2027-01-04", turno: "d", sai: "a", entra: "b" }); assert.deepEqual(n.horas, { a: 0, b: 12 }); assert.equal(conferir(c2, n).ok, true); assert.deepEqual(e, copia);
});
test("E-12 400 configurações variadas: nunca quebra regra, e vaga aberta só quando ninguém cabia", () => {
  let s = 20261229, comFalta = 0, completas = 0; const n = (a, b) => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return a + ((s >>> 8) % (b - a + 1)); };
  for (let i = 0; i < 400; i++) {
    const c = { inicio: "2027-02-20", dias: n(1, 16), regras: { descansoHoras: n(0, 24), maxHoras7Dias: n(12, 72) },
      turnos: Array.from({ length: n(1, 3) }, (_, k) => ({ id: "t" + k, inicio: `${String(n(0, 23)).padStart(2, "0")}:${n(0, 1) ? "30" : "00"}`, horas: n(1, 24), vagas: n(1, 3) })),
      pessoas: Array.from({ length: n(1, 9) }, (_, k) => ({ id: "p" + k, ausencias: Array.from({ length: n(0, 2) }, () => `2027-02-${n(20, 28)}`) })) };
    const e = gerar(c), r = conferir(c, e); assert.deepEqual(r.problemas, [], `caso ${i}`); e.completa ? completas++ : comFalta++;
    for (const f of e.faltas) for (const { id } of c.pessoas) {
      const x = structuredClone(e), a = x.atribuicoes.find((y) => y.data === f.data && y.turno === f.turno); if (a.pessoas.includes(id)) continue;
      a.pessoas.push(id); assert.match(conferir(c, x).problemas.join("\n"), /ausente|descanso|em 7 dias/, `caso ${i}: ${id} cabia em ${f.data} ${f.turno}`);
    }
  }
  assert.ok(comFalta > 30 && completas > 30, `amostra desequilibrada: ${completas} completas, ${comFalta} com falta`);
});
test("E-13 linha de comando: resultado e código de saída", () => {
  const d = fs.mkdtempSync(os.tmpdir() + "/escala-"), roda = (...a) => spawnSync(process.execPath, [D + "/cli.mjs", ...a], { encoding: "utf8" }), g = (nome, x) => { fs.writeFileSync(`${d}/${nome}`, typeof x === "string" ? x : JSON.stringify(x)); return `${d}/${nome}`; };
  try {
    const r = roda("gerar", D + "/exemplo.json"); assert.equal(r.status, 0); const e = JSON.parse(r.stdout);
    assert.equal(roda("conferir", D + "/exemplo.json", g("e.json", e)).status, 0); e.horas["pessoa-1"]++; assert.equal(roda("conferir", D + "/exemplo.json", g("ruim.json", e)).status, 1);
    const c = cfg({ pessoas: [{ id: "a", ausencias: ["2027-01-04"] }] }); assert.equal(roda("gerar", g("c.json", c)).status, 3); assert.equal(roda("conferir", g("c.json", c), g("f.json", gerar(c))).status, 3);
    for (const a of [[], ["gerar"], ["gerar", d + "/nao-existe"], ["gerar", g("x.json", "{")], ["gerar", g("y.json", {})]]) { const x = roda(...a); assert.equal(x.status, 2); assert.equal(x.stdout, ""); }
  } finally { fs.rmSync(d, { recursive: true }); }
});

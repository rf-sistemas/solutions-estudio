import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawnSync } from "node:child_process";
import { nova, adicionar, alterar, remover, doMes, proximos, conferir, ErroAniversario } from "../aniversarios.mjs";
const D = path.dirname(import.meta.dirname), exemplo = () => JSON.parse(fs.readFileSync(D + "/exemplo.json", "utf8"));
const recusa = (f, re) => assert.throws(f, (e) => e instanceof ErroAniversario && re.test(e.message), String(re));
const so = (nascimento, nome = "A") => adicionar(nova(), { nome, nascimento }).lista, datas = (l, hoje, dias) => proximos(l, hoje, dias).map((a) => [a.data, a.faltam, a.idade]);

test("A-01 exemplo confere, e a lista nova começa vazia", () => { assert.deepEqual(conferir(exemplo()), { ok: true, problemas: [] }); assert.equal(conferir(nova()).ok, true); assert.deepEqual(proximos(nova(), "2026-12-29"), []); assert.deepEqual(doMes(nova(), 1), []); });
test("A-02 adicionar arruma o nome e não altera a lista original", () => {
  const l = exemplo(), r = adicionar(l, { nome: "  Davi   Novo ", nascimento: "2010-03-15" });
  assert.deepEqual(r.pessoa, { id: 7, nome: "Davi Novo", nascimento: "2010-03-15" }); assert.equal(r.lista.proximo, 8); assert.equal(r.lista.pessoas.length, 6);
  assert.deepEqual(l, exemplo()); assert.equal(conferir(r.lista).ok, true); r.pessoa.nome = "X"; assert.equal(r.lista.pessoas[5].nome, "Davi Novo");
});
test("A-03 nascimento: só data que existe, com ou sem o ano", () => {
  for (const x of ["1900-01-01", "2999-12-31", "2000-02-29", "2024-02-29", "--02-29", "--12-31", "2026-04-30"]) assert.equal(so(x).pessoas[0].nascimento, x);
  for (const x of ["2023-02-29", "1900-02-29", "2026-02-30", "2026-04-31", "--04-31", "--02-30", "2026-13-01", "2026-00-10", "2026-01-00", "1899-12-31", "3000-01-01", "2026-1-5", "05/01/2026", "2026-01-05T00:00", " 2026-01-05", "-01-05", "", null, undefined, 20260105]) recusa(() => so(x), /nascimento: data que exista/);
});
test("A-04 recusa dizendo todos os motivos de uma vez", () => {
  recusa(() => adicionar(nova(), { nome: " ", apelido: "x" }), /apelido: campo desconhecido; nome: obrigatório, em texto; nascimento: /);
  recusa(() => so("--01-01", 5), /nome: obrigatório/); recusa(() => so("--01-01", "n".repeat(121)), /no máximo 120/); assert.equal(so("--01-01", "n".repeat(120)).pessoas.length, 1);
  recusa(() => adicionar(nova(), { id: 9, nome: "A", nascimento: "--01-01" }), /id: campo desconhecido/);
  for (const x of [null, undefined, [], "x"]) recusa(() => adicionar(nova(), x), /esperado um objeto/);
});
test("A-05 repetido é o mesmo nome com o mesmo nascimento; homônimo com outra data pode", () => {
  recusa(() => adicionar(exemplo(), { nome: "ZELIA exemplo", nascimento: "1980-01-05" }), /da pessoa 1 \(Zélia Exemplo\)/); recusa(() => alterar(exemplo(), 2, { nome: "Zélia Exemplo", nascimento: "1980-01-05" }), /pessoa 1/);
  assert.equal(adicionar(exemplo(), { nome: "Zélia Exemplo", nascimento: "1981-01-05" }).pessoa.id, 7); assert.equal(adicionar(exemplo(), { nome: "Gêmeo", nascimento: "1980-01-05" }).pessoa.id, 7);
});
test("A-06 alterar: muda só o pedido, e a própria pessoa não conta como repetida", () => {
  const l = exemplo(), r = alterar(l, 1, { nome: "ZÉLIA EXEMPLO" }); assert.deepEqual(r.pessoa, { id: 1, nome: "ZÉLIA EXEMPLO", nascimento: "1980-01-05" }); assert.deepEqual(l, exemplo()); assert.equal(conferir(r.lista).ok, true);
  assert.equal(alterar(l, 4, { nascimento: "1999-01-05" }).pessoa.nome, "ana Amostra");
  recusa(() => alterar(l, 1, { nome: "" }), /nome: obrigatório/); recusa(() => alterar(l, 1, { nascimento: null }), /nascimento/); recusa(() => alterar(l, 1, { id: 8 }), /id: campo desconhecido/); recusa(() => alterar(l, 5, {}), /pessoa 5 não existe/); recusa(() => alterar(l, 1, null), /mudanças/);
});
test("A-07 remover: sai só quem foi pedido e o id não é reaproveitado", () => {
  const l = exemplo(), r = remover(l, 6); assert.equal(r.pessoa.nome, "Caio Fictício"); assert.deepEqual(r.lista.pessoas.map((c) => c.id), [1, 2, 3, 4]); assert.deepEqual(l, exemplo());
  assert.equal(adicionar(r.lista, { nome: "N", nascimento: "--01-01" }).pessoa.id, 7); for (const id of [5, "1", undefined]) recusa(() => remover(l, id), /não existe/);
});
test("A-08 lista do mês: por dia e, no mesmo dia, por nome sem ligar para acento nem maiúscula", () => {
  const l = adicionar(adicionar(exemplo(), { nome: "Érica", nascimento: "2005-01-05" }).lista, { nome: "Yuri", nascimento: "2011-01-02" }).lista;
  assert.deepEqual(doMes(l, 1).map((c) => c.nome), ["Yuri", "ana Amostra", "Érica", "Zélia Exemplo"]); assert.deepEqual(doMes(l, 2).map((c) => c.id), [3]); assert.deepEqual(doMes(l, 3), []);
  for (const m of [0, 13, 1.5, "1", NaN, undefined]) recusa(() => doMes(l, m), /mês: número de 1 a 12/);
});
test("A-09 próximos: hoje conta, vira o ano, a ordem é a da data e a idade é a que a pessoa faz", () => {
  assert.deepEqual(proximos(exemplo(), "2026-12-29"), [
    { id: 2, nome: "Álvaro Modelo", data: "2026-12-29", faltam: 0, idade: 34 }, { id: 4, nome: "ana Amostra", data: "2027-01-05", faltam: 7, idade: null }, { id: 1, nome: "Zélia Exemplo", data: "2027-01-05", faltam: 7, idade: 47 }]);
  assert.deepEqual(datas(so("1992-12-29"), "2026-12-30", 365), [["2027-12-29", 364, 35]], "quem fez ontem só volta no ano que vem");
});
test("A-10 próximos: o limite de dias é inclusivo", () => {
  const l = so("1980-01-05"); assert.equal(proximos(l, "2026-12-29", 7).length, 1); assert.equal(proximos(l, "2026-12-29", 6).length, 0); assert.equal(proximos(l, "2027-01-05", 0).length, 1); assert.equal(proximos(l, "2027-01-04", 0).length, 0);
  assert.equal(proximos(exemplo(), "2026-12-29", 365).length, 5, "cada pessoa aparece uma vez só");
  recusa(() => proximos(l, "2026-02-30", -1), /hoje: data que exista.*; dias: /); for (const d of [366, 1.5, "7", NaN, null]) recusa(() => proximos(l, "2026-12-29", d), /dias: /); for (const h of ["--12-29", "29/12/2026", undefined, new Date(0)]) recusa(() => proximos(l, h), /hoje: /);
});
test("A-11 nascido em 29/02: dia 29 no ano bissexto, dia 28 no ano comum", () => {
  const l = so("2000-02-29"); assert.deepEqual(datas(l, "2027-02-27", 5), [["2027-02-28", 1, 27]]); assert.deepEqual(datas(l, "2028-02-28", 5), [["2028-02-29", 1, 28]]); assert.deepEqual(datas(l, "2027-03-01", 365), [["2028-02-29", 365, 28]]);
  assert.deepEqual(datas(so("--02-29"), "2100-02-28", 0), [["2100-02-28", 0, null]], "2100 não é bissexto"); assert.equal(doMes(l, 2).length, 1);
});
test("A-12 o dia do nascimento não é aniversário, e quem ainda não nasceu não aparece", () => {
  const l = so("2026-12-29"); assert.deepEqual(datas(l, "2026-12-29", 364), []); assert.deepEqual(datas(l, "2026-12-29", 365), [["2027-12-29", 365, 1]]); assert.deepEqual(datas(l, "2025-01-01", 365), []); assert.deepEqual(datas(l, "2024-12-29", 365), []);
});
test("A-13 conferir pega lista adulterada, e nenhuma função trabalha sobre ela", () => {
  for (const [f, re] of [[(l) => { l.versao = "2"; }, /versão/], [(l) => { l.pessoas = {}; }, /formato/], [(l) => { l.pessoas[1].id = 1; }, /id repetido 1/], [(l) => { l.pessoas[0].id = "1"; }, /id inválido/], [(l) => { l.proximo = 6; }, /proximo/], [(l) => { delete l.proximo; }, /proximo/],
    [(l) => { l.pessoas[1] = { ...l.pessoas[0], id: 2 }; }, /pessoas\[1\]: mesmo nome e nascimento da pessoa 1/], [(l) => { l.pessoas[0].nome = " Z"; }, /nome fora do padrão/], [(l) => { l.pessoas[2].nascimento = "2001-02-29"; }, /pessoas\[2\]: nascimento/],
    [(l) => { l.pessoas[0].cpf = "1"; }, /cpf: campo desconhecido/], [(l) => { l.pessoas[0] = null; }, /esperado um objeto/]]) {
    const l = exemplo(); f(l); const r = conferir(l); assert.equal(r.ok, false); assert.match(r.problemas.join("\n"), re);
    for (const g of [() => adicionar(l, { nome: "N", nascimento: "--01-01" }), () => alterar(l, 1, {}), () => remover(l, 1), () => doMes(l, 1), () => proximos(l, "2026-12-29")]) recusa(g, /partida não confere/);
  }
  for (const x of [null, undefined, [], "x"]) assert.equal(conferir(x).ok, false);
});
test("A-14 próximos bate com uma contagem dia a dia no calendário (nove anos de partida, 366 nascimentos)", () => {
  // Outro caminho: anda um dia de cada vez e olha quem faz anos, sem usar a conta do módulo.
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10), DIA = 86400000; let l = nova();
  for (let t = Date.UTC(2000, 0, 1); t < Date.UTC(2001, 0, 1); t += DIA) l.pessoas.push({ id: l.proximo++, nome: "P" + l.proximo, nascimento: iso(t) });
  assert.equal(l.pessoas.length, 366);
  for (const hoje of ["2023-03-01", "2024-01-01", "2024-02-28", "2024-02-29", "2025-02-28", "2026-12-29", "2027-12-31", "2099-06-15", "2100-02-27"]) {
    const espera = new Map(), t0 = Date.parse(hoje);
    for (let k = 0; k <= 365; k++) { const d = iso(t0 + k * DIA), amanha = iso(t0 + (k + 1) * DIA).slice(5); for (const c of l.pessoas) { const m = c.nascimento.slice(5); if (!espera.has(c.id) && (m === d.slice(5) || (m === "02-29" && d.slice(5) === "02-28" && amanha === "03-01"))) espera.set(c.id, `${d} ${k} ${d.slice(0, 4) - 2000}`); } }
    const r = proximos(l, hoje, 365); assert.deepEqual(new Map(r.map((a) => [a.id, `${a.data} ${a.faltam} ${a.idade}`]).sort((a, b) => a[0] - b[0])), new Map([...espera].sort((a, b) => a[0] - b[0])), hoje);
    assert.ok(r.every((a, i) => !i || r[i - 1].faltam <= a.faltam)); assert.deepEqual(proximos(l, hoje, 40), r.filter((a) => a.faltam <= 40));
  }
});
test("A-15 linha de comando: resultado, código de saída e nenhum arquivo alterado", () => {
  const d = fs.mkdtempSync(os.tmpdir() + "/aniversarios-"), roda = (...a) => spawnSync(process.execPath, [D + "/cli.mjs", ...a], { encoding: "utf8" }), g = (nome, x) => { fs.writeFileSync(`${d}/${nome}`, typeof x === "string" ? x : JSON.stringify(x)); return `${d}/${nome}`; };
  try {
    const l = g("l.json", exemplo()), novo = g("n.json", { nome: "Novo", nascimento: "--12-30" }), antes = fs.readFileSync(l, "utf8");
    let r = roda("proximos", l, "2026-12-29"); assert.equal(r.status, 0); assert.equal(r.stdout, "29/12/2026 | hoje | Álvaro Modelo | faz 34\n05/01/2027 | em 7 dias | ana Amostra | idade não informada\n05/01/2027 | em 7 dias | Zélia Exemplo | faz 47\n");
    assert.equal(roda("proximos", l, "2027-01-04", "1").stdout.split("\n")[0], "05/01/2027 | amanhã | ana Amostra | idade não informada"); assert.equal(roda("mes", l, "1").stdout, "05/01 | ana Amostra\n05/01 | Zélia Exemplo\n");
    r = roda("adicionar", l, novo); assert.equal(r.status, 0); assert.equal(JSON.parse(r.stdout).pessoas.at(-1).id, 7); assert.equal(JSON.parse(roda("alterar", l, "2", novo).stdout).pessoas[1].nome, "Novo"); assert.equal(JSON.parse(roda("remover", l, "1").stdout).pessoas.length, 4);
    assert.equal(roda("conferir", l).status, 0); assert.equal(roda("conferir", g("ruim.json", { ...exemplo(), proximo: 1 })).status, 1);
    for (const a of [["remover", l, "5"], ["remover", l, "x"], ["mes", l, "13"], ["proximos", l, "hoje"], ["proximos", l, "2026-12-29", "-1"], ["adicionar", l, g("s.json", {})]]) { r = roda(...a); assert.equal(r.status, 1, a.join()); assert.equal(r.stdout, ""); assert.match(r.stderr, /^ERRO: /); }
    for (const a of [[], ["mes"], ["apagar", l], ["proximos", l], ["mes", d + "/nao-existe", "1"], ["mes", g("x.json", "{"), "1"]]) { r = roda(...a); assert.equal(r.status, 2, a.join()); assert.equal(r.stdout, ""); }
    assert.equal(fs.readFileSync(l, "utf8"), antes);
  } finally { fs.rmSync(d, { recursive: true }); }
});

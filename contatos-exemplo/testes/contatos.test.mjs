import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawnSync } from "node:child_process";
import { nova, adicionar, alterar, remover, buscar, conferir, formatarTelefone, ErroContato } from "../contatos.mjs";
const D = path.dirname(import.meta.dirname), exemplo = () => JSON.parse(fs.readFileSync(D + "/exemplo.json", "utf8"));
const recusa = (f, re) => assert.throws(f, (e) => e instanceof ErroContato && re.test(e.message), String(re));
const nomes = (l, t) => buscar(l, t).map((c) => c.nome), tel = (telefone) => adicionar(nova(), { nome: "A", telefone }).contato.telefone;

test("C-01 exemplo confere, e a lista nova começa vazia", () => { assert.deepEqual(conferir(exemplo()), { ok: true, problemas: [] }); assert.equal(conferir(nova()).ok, true); assert.deepEqual(buscar(nova()), []); });
test("C-02 adicionar arruma os dados e não altera a lista original", () => {
  const l = exemplo(), r = adicionar(l, { nome: "  Caio   Novo ", telefone: "+55 (10) 90000-0009", email: " Caio@Example.COM ", empresa: "" });
  assert.deepEqual(r.contato, { id: 6, nome: "Caio Novo", telefone: "10900000009", email: "caio@example.com" }); assert.equal(r.lista.proximo, 7); assert.equal(r.lista.contatos.length, 5);
  assert.deepEqual(l, exemplo()); assert.equal(conferir(r.lista).ok, true); r.contato.nome = "X"; assert.equal(r.lista.contatos[4].nome, "Caio Novo");
});
test("C-03 telefone: aceita os formatos comuns e recusa o resto", () => {
  for (const x of ["10900000001", "(10) 90000-0001", "10 90000 0001", "+5510900000001", "55 10 90000-0001"]) assert.equal(tel(x), "10900000001", x);
  assert.equal(tel("(10) 2000-0005"), "1020000005"); assert.equal(tel("55 90000-0001"), "55900000001", "DDD 55 não é o código do país"); assert.equal(tel("55 2000-0001"), "5520000001");
  for (const x of ["900000001", "109000000012", "01900000001", "10800000001", "1090000001", "10 9000O-0001", "+1 202 000 0000", "+10900000001", "()"]) recusa(() => tel(x), /telefone: DDD/);
});
test("C-04 email: formato básico", () => {
  for (const x of ["a@b.co", "a.b+c@sub.example.com"]) assert.equal(adicionar(nova(), { nome: "A", email: x }).contato.email, x);
  for (const x of ["a", "a@b", "@b.co", "a b@c.co", "a@b..co", "a@b@c.co", "a@b.co,c@d.co", "a".repeat(250) + "@b.co"]) recusa(() => adicionar(nova(), { nome: "A", email: x }), /email: formato/);
});
test("C-05 recusa dizendo todos os motivos de uma vez", () => {
  recusa(() => adicionar(nova(), { nome: " ", apelido: "x" }), /apelido: campo desconhecido; nome: obrigatório; informe telefone ou email/);
  recusa(() => adicionar(nova(), { nome: 5, email: "a@b.co" }), /nome: esperado texto/); recusa(() => adicionar(nova(), { nome: "n".repeat(121), email: "a@b.co" }), /no máximo 120/);
  recusa(() => adicionar(nova(), { id: 9, nome: "A", email: "a@b.co" }), /id: campo desconhecido/);
  for (const x of [null, undefined, [], "x"]) recusa(() => adicionar(nova(), x), /esperado um objeto/);
});
test("C-06 telefone ou email repetido é recusado e diz de quem é; nome igual pode", () => {
  recusa(() => adicionar(exemplo(), { nome: "Outro", telefone: "+55 10 90000-0002" }), /telefone já está no contato 2 \(Álvaro Modelo\)/);
  recusa(() => adicionar(exemplo(), { nome: "Outro", email: "BRUNA@example.com" }), /email já está no contato 3/); recusa(() => alterar(exemplo(), 2, { email: "ana@example.com" }), /contato 5/);
  assert.equal(adicionar(exemplo(), { nome: "Bruna Teste", email: "outra@example.com" }).contato.id, 6);
});
test("C-07 alterar: muda só o pedido, null apaga e o próprio telefone não conta como repetido", () => {
  const l = exemplo(), r = alterar(l, 1, { nome: "Zélia Nova", telefone: "(10) 90000-0001", empresa: null });
  assert.deepEqual(r.contato, { id: 1, nome: "Zélia Nova", telefone: "10900000001", email: "zelia@example.com" }); assert.deepEqual(l, exemplo()); assert.equal(conferir(r.lista).ok, true);
  recusa(() => alterar(l, 2, { telefone: null }), /informe telefone ou email/); recusa(() => alterar(l, 1, { nome: "" }), /nome: obrigatório/); recusa(() => alterar(l, 1, { id: 8 }), /id: campo desconhecido/);
  recusa(() => alterar(l, 4, {}), /contato 4 não existe/); recusa(() => alterar(l, 1, null), /mudanças/);
});
test("C-08 remover: sai só quem foi pedido e o id não é reaproveitado", () => {
  const l = exemplo(), r = remover(l, 5); assert.equal(r.contato.nome, "ana Amostra"); assert.deepEqual(r.lista.contatos.map((c) => c.id), [1, 2, 3]); assert.deepEqual(l, exemplo());
  assert.equal(adicionar(r.lista, { nome: "N", telefone: "1020000005" }).contato.id, 6); for (const id of [4, "1", undefined]) recusa(() => remover(l, id), /não existe/);
});
test("C-09 ordem de nome sem ligar para acento nem maiúscula; empate pelo id", () => {
  assert.deepEqual(nomes(exemplo()), ["Álvaro Modelo", "ana Amostra", "Bruna Teste", "Zélia Exemplo"]);
  const l = adicionar(adicionar(exemplo(), { nome: "ALVARO MODELO", email: "x@example.com" }).lista, { nome: "Alvaro Modelo", email: "y@example.com" }).lista; assert.deepEqual(buscar(l, "alvaro").map((c) => c.id), [2, 6, 7]);
});
test("C-10 busca: acento, partes do nome, empresa, email e telefone", () => {
  const l = exemplo();
  for (const [t, ids] of [["ZELIA", [1]], ["zélia", [1]], ["exemplo zel", [1]], ["ficticia", [3, 1]], ["ana@", [5]], ["  ", [2, 5, 3, 1]], ["nada", []], ["zelia nada", []], ["(10) 90000-0002", [2]], ["+55 10 90000", [2, 1]], ["0005", [5]], ["+55 (10) 90000-0001", [1]], ["-", []]]) assert.deepEqual(buscar(l, t).map((c) => c.id), ids, t);
  assert.deepEqual(nomes(l, ".*"), []); buscar(l)[0].nome = "X"; assert.deepEqual(l, exemplo(), "o resultado é cópia");
});
test("C-11 conferir pega lista adulterada, e nenhuma função trabalha sobre ela", () => {
  for (const [f, re] of [[(l) => { l.versao = "2"; }, /versão/], [(l) => { l.contatos = {}; }, /formato/], [(l) => { l.contatos[1].id = 1; }, /id repetido 1/], [(l) => { l.contatos[0].id = "1"; }, /id inválido/], [(l) => { l.proximo = 5; }, /proximo/], [(l) => { delete l.proximo; }, /proximo/],
    [(l) => { l.contatos[1].telefone = "10900000001"; }, /contatos\[1\]: telefone já está no contato 1/], [(l) => { l.contatos[0].telefone = "(10) 90000-0001"; }, /telefone fora do padrão/], [(l) => { l.contatos[0].nome = " Z"; }, /nome fora do padrão/],
    [(l) => { l.contatos[2].email = "x"; }, /email: formato/], [(l) => { l.contatos[0].cpf = "1"; }, /cpf: campo desconhecido/], [(l) => { l.contatos[0] = null; }, /esperado um objeto/], [(l) => { l.contatos[1].email = null; }, /email fora do padrão/]]) {
    const l = exemplo(); f(l); const r = conferir(l); assert.equal(r.ok, false); assert.match(r.problemas.join("\n"), re);
    for (const g of [() => adicionar(l, { nome: "N", email: "n@example.com" }), () => alterar(l, 1, {}), () => remover(l, 1), () => buscar(l)]) recusa(g, /partida não confere/);
  }
  for (const x of [null, undefined, [], "x"]) assert.equal(conferir(x).ok, false);
});
test("C-12 300 operações variadas: a lista confere sempre e bate com um modelo simples", () => {
  let s = 20261229, l = nova(), feitas = 0, recusadas = 0; const n = (a) => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) % a; }, m = new Map(), usados = new Set();
  for (let i = 0; i < 300; i++) {
    const antes = structuredClone(l), op = n(5), telefone = "109000000" + String(n(40)).padStart(2, "0"), id = 1 + n(l.proximo), dono = [...m].find(([, t]) => t === telefone)?.[0];
    const cabe = op < 3 ? dono === undefined : op === 3 ? m.has(id) && (dono === undefined || dono === id) : m.has(id);
    const f = () => (op < 3 ? adicionar(l, { nome: "P" + i, telefone }) : op === 3 ? alterar(l, id, { telefone }) : remover(l, id));
    if (!cabe) { recusa(f, /já está|não existe/); recusadas++; assert.deepEqual(l, antes); continue; }
    const r = f(); assert.deepEqual(l, antes); l = r.lista; feitas++;
    if (op < 3) { assert.ok(!usados.has(r.contato.id)); usados.add(r.contato.id); } op === 4 ? m.delete(id) : m.set(r.contato.id, telefone);
    assert.deepEqual(conferir(l).problemas, []); assert.deepEqual(new Map(l.contatos.map((c) => [c.id, c.telefone])), m);
  }
  assert.ok(feitas > 60 && recusadas > 60, `amostra desequilibrada: ${feitas} feitas, ${recusadas} recusadas`);
});
test("C-13 linha de comando: resultado, código de saída e nenhum arquivo alterado", () => {
  const d = fs.mkdtempSync(os.tmpdir() + "/contatos-"), roda = (...a) => spawnSync(process.execPath, [D + "/cli.mjs", ...a], { encoding: "utf8" }), g = (nome, x) => { fs.writeFileSync(`${d}/${nome}`, typeof x === "string" ? x : JSON.stringify(x)); return `${d}/${nome}`; };
  try {
    const l = g("l.json", exemplo()), novo = g("n.json", { nome: "Novo", telefone: "10 90000-0009" }), antes = fs.readFileSync(l, "utf8");
    let r = roda("listar", l, "ana"); assert.equal(r.status, 0); assert.equal(r.stdout, "5 | ana Amostra | (10) 2000-0005 | ana@example.com | \n"); assert.equal(roda("listar", l).stdout.trim().split("\n").length, 4);
    r = roda("adicionar", l, novo); assert.equal(r.status, 0); assert.equal(JSON.parse(r.stdout).contatos.at(-1).id, 6); assert.equal(JSON.parse(roda("alterar", l, "2", novo).stdout).contatos[1].nome, "Novo"); assert.equal(JSON.parse(roda("remover", l, "1").stdout).contatos.length, 3);
    assert.equal(roda("conferir", l).status, 0); assert.equal(roda("conferir", g("ruim.json", { ...exemplo(), proximo: 1 })).status, 1);
    for (const a of [["remover", l, "4"], ["remover", l, "x"], ["adicionar", l, g("s.json", {})]]) { r = roda(...a); assert.equal(r.status, 1); assert.equal(r.stdout, ""); assert.match(r.stderr, /^ERRO: /); }
    for (const a of [[], ["listar"], ["apagar", l], ["remover", l], ["listar", d + "/nao-existe"], ["listar", g("x.json", "{")]]) { r = roda(...a); assert.equal(r.status, 2, a.join()); assert.equal(r.stdout, ""); }
    assert.equal(fs.readFileSync(l, "utf8"), antes);
  } finally { fs.rmSync(d, { recursive: true }); }
});
test("C-14 telefone na tela", () => { assert.equal(formatarTelefone("10900000001"), "(10) 90000-0001"); assert.equal(formatarTelefone("1020000005"), "(10) 2000-0005"); assert.equal(formatarTelefone(undefined), ""); });

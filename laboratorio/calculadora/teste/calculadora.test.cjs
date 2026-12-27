// Testes no navegador da prévia da calculadora (laboratório). Uso: node --test laboratorio/calculadora/teste/calculadora.test.cjs
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const URL_PREVIA = pathToFileURL(path.join(__dirname, "..", "index.html")).href;
let navegador;
before(async () => { navegador = await chromium.launch(); });
after(async () => { await navegador?.close(); });

async function comPagina(fn, opcoes = {}) {
  const contexto = await navegador.newContext(opcoes);
  try {
    const p = await contexto.newPage();
    const erros = [], externos = [];
    p.on("pageerror", (e) => erros.push(e.message));
    p.on("console", (m) => { if (m.type() === "error") erros.push(m.text()); });
    p.on("request", (r) => { if (!/^(file|data):/.test(r.url())) externos.push(r.url()); });
    await p.goto(URL_PREVIA);
    await fn(p);
    assert.deepEqual(erros, [], "sem erro no console");
    assert.deepEqual(externos, [], "sem acesso à rede");
  } finally { await contexto.close(); }
}
const visor = (p) => p.locator("#visor").textContent();
const clicar = async (p, teclas) => { for (const t of teclas.split(" ")) await p.click(`[data-tecla="${t}"]`); };
// Cada caso começa com C, na mesma página.
async function casos(p, lista) {
  for (const [teclas, esperado] of lista) { await clicar(p, "C " + teclas); assert.equal(await visor(p), esperado, teclas); }
}

test("as quatro operações", () => comPagina((p) => casos(p, [
  ["1 2 + 3 0 =", "42"], ["5 − 8 =", "-3"], ["7 × 6 =", "42"], ["9 ÷ 4 =", "2,25"],
])));
test("decimais sem sobra de arredondamento", () => comPagina((p) => casos(p, [
  ["0 , 1 + 0 , 2 =", "0,3"], ["1 ÷ 3 × 3 =", "1"], [", 5 + , 5 =", "1"], ["1 , 2 , 3", "1,23"],
])));
test("contas exatas com vírgula (parecer ORD-20261227-JY0CV6SG)", () => comPagina((p) => casos(p, [
  ["0 , 3 − 0 , 2 − 0 , 1 =", "0"], ["5 0 − 4 9 , 9 − 0 , 1 =", "0"],
  ["1 0 0 0 0 0 0 , 1 − 1 0 0 0 0 0 0 =", "0,1"], ["1 2 3 4 5 6 7 , 8 9 − 1 2 3 4 5 6 7 =", "0,89"],
  ["0 , 1 + 0 , 2 − 0 , 3 =", "0"], ["0 , 1 − 0 , 3 + 0 , 2 =", "0"], ["1 , 1 × 1 , 1 − 1 , 2 1 =", "0"],
  ["1 ÷ 3 × 3 − 1 =", "0"], ["1 ÷ 3 − 0 , 3 3 3 3 3 3 3 3 3 3 3 =", "3,33333333333e-12"],
  ["9 9 9 9 9 9 9 9 9 9 9 9 + 0 , 0 0 0 0 0 0 0 0 0 0 1 − 9 9 9 9 9 9 9 9 9 9 9 9 =", "1e-11"],
])));
test("arredonda só ao mostrar, com 12 algarismos", () => comPagina((p) => casos(p, [
  ["2 ÷ 3 =", "0,666666666667"], ["2 ± ÷ 3 =", "-0,666666666667"], ["1 ÷ 8 =", "0,125"], ["9 9 9 9 9 9 9 9 9 9 9 9 + 0 , 5 =", "1000000000000"],
  ["9 9 9 9 9 9 9 9 9 9 9 9 × 9 9 9 9 9 9 9 9 9 9 9 9 =", "9,99999999998e+23"], ["1 ÷ 8 1 0 0 0 0 =", "0,00000123456790123"],
])));
test("zero nunca fica negativo depois do igual", () => comPagina((p) => casos(p, [
  ["0 ± =", "0"], ["0 ± , 0 =", "0"], ["5 − 5 = ±", "0"], ["0 ± × 5 =", "0"], ["5 ± =", "-5"],
])));
test("elevar ao quadrado muitas vezes não trava e avisa ao passar do limite", () => comPagina(async (p) => {
  // "× =" multiplica o resultado por ele mesmo: sem limite, os algarismos dobrariam a cada volta.
  for (const [inicio, esperado] of [["1 , 0 0 0 0 0 0 0 0 0 0 1", "Não dá para calcular"], ["0 , 9 9 9 9 9 9 9 9 9 9 9", "0"], ["2 ÷ 3 =", "0"]]) {
    await clicar(p, "C " + inicio);
    const r = await p.evaluate(() => {
      const t0 = performance.now(), v = document.getElementById("visor");
      for (let i = 0; i < 60 && v.textContent !== "Não dá para calcular"; i++) for (const t of ["×", "="]) document.querySelector(`[data-tecla="${t}"]`).click();
      return { texto: v.textContent, ms: performance.now() - t0 };
    });
    assert.equal(r.texto, esperado, inicio);
    assert.ok(r.ms < 3000, `${inicio}: ${r.ms} ms`);
  }
}));
test("contas em sequência, na ordem digitada", () => comPagina((p) => casos(p, [
  ["2 + 3 × 4 =", "20"], ["2 + 3 +", "5"], ["8 + − 3 =", "5"], ["2 + 3 = × 4 =", "20"], ["2 + 3 = 7", "7"], ["4 = =", "4"], ["6 + =", "12"],
])));
test("sinal, apagar e zeros à esquerda", () => comPagina((p) => casos(p, [
  ["5 ± + 2 =", "-3"], ["± 5", "-5"], ["9 × 2 ± =", "-18"], ["9 × ± 2 =", "-18"], ["5 ± ±", "5"], ["2 + 3 = ±", "-5"], ["1 2 3 ⌫", "12"], ["5 ± ⌫", "0"], ["2 + 3 = ⌫", "5"], ["0 0 7", "7"],
])));
test("mostra a conta feita", () => comPagina(async (p) => {
  await clicar(p, "9 ÷");
  assert.equal(await p.locator("#conta").textContent(), "9 ÷");
  assert.equal(await p.locator('[data-tecla="÷"]').getAttribute("aria-pressed"), "true");
  await clicar(p, "4 =");
  assert.equal(await p.locator("#conta").textContent(), "9 ÷ 4 =");
  assert.equal(await p.locator('[aria-pressed="true"]').count(), 0);
}));
test("divisão por zero avisa e a próxima tecla recomeça", () => comPagina((p) => casos(p, [
  ["8 ÷ 0 =", "Não dá para calcular"], ["0 ÷ 0 =", "Não dá para calcular"], ["8 ÷ 0 +", "Não dá para calcular"],
  ["8 ÷ 0 = 5 + 1 =", "6"], ["8 ÷ 0 + 5 + 1 =", "6"],
])));
test("para em 12 algarismos", () => comPagina((p) => casos(p, [["1 2 3 4 5 6 7 8 9 0 1 2 3", "123456789012"]])));
test("teclado: números, operadores, Enter, Backspace e Esc", () => comPagina(async (p) => {
  const teclar = async (...l) => { for (const t of l) await p.keyboard.press(t); };
  await teclar("1", "2", ".", "5", "*", "2", "Enter"); assert.equal(await visor(p), "25");
  await teclar("/", "5", "-", "1", "+", "3", "="); assert.equal(await visor(p), "7");
  await teclar("4", "2", "Backspace"); assert.equal(await visor(p), "4");
  await teclar("Escape"); assert.equal(await visor(p), "0");
}));
test("Enter vale igual depois de clicar em uma tecla", () => comPagina(async (p) => {
  await clicar(p, "2 + 3"); await p.keyboard.press("Enter");
  assert.equal(await visor(p), "5");
}));
test("Tab com Enter ou Espaço aciona a tecla em foco", () => comPagina(async (p) => {
  await p.focus('[data-tecla="7"]'); await p.keyboard.press("Enter");
  await p.keyboard.press("Tab"); await p.keyboard.press("Space");
  assert.equal(await visor(p), "78");
}));
test("celular de 320 px: sem rolagem lateral, teclas de toque e número longo dentro do visor", () => comPagina(async (p) => {
  // -1 ÷ 810000 = -0,00000123456790123: o texto mais longo sem expoente.
  for (const teclas of ["C 1 ± ÷ 8 1 0 0 0 0 =", "C 8 ÷ 0 =", "C 9 9 9 9 9 9 9 9 9 9 9 9 ±", "C 8 8 8 8 8 8 8 8 8 8 8 8", "C 8 8 8 8 8 8 8 8 8 8 8", "C 8 8 8 8 8 8 8 8 8 8"]) {
    await clicar(p, teclas);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById("visor").scrollWidth <= document.getElementById("visor").clientWidth), teclas);
  }
  const lados = await p.locator("button").evaluateAll((l) => l.map((b) => b.getBoundingClientRect()).map((r) => Math.min(r.width, r.height)));
  assert.ok(Math.min(...lados) >= 44, "teclas com pelo menos 44 px");
}, { viewport: { width: 320, height: 640 } }));

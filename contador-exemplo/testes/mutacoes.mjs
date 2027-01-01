// Defeitos plantados em cópias temporárias da página: cada um tem de ser pego pelo teste indicado. node contador-exemplo/testes/mutacoes.mjs
import { spawn } from "node:child_process"; import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs"; import { tmpdir } from "node:os"; import { dirname, join } from "node:path"; import { fileURLToPath } from "node:url";
const AQUI = dirname(fileURLToPath(import.meta.url)), html = readFileSync(join(AQUI, "../index.html"), "utf8"), T = mkdtempSync(join(tmpdir(), "contador-"));
const M = [
  ["começa em 1", '<output id="numero">0<', '<output id="numero">1<', "C-01"],
  ["botão Zerar com outro nome", ">Zerar<", ">Limpar<", "C-01"],
  ["soma de 2 em 2", "total + 1", "total + 2", "C-02"],
  ["Zerar muda só a tela", "() => mostrar(0)", '() => { numero.textContent = "0"; }', "C-03"],
  ["Zerar não faz nada", "() => mostrar(0)", "() => {}", "C-03"],
  ["clique repetido é ignorado", "() => mostrar(total + 1)", "(e) => e.detail > 1 || mostrar(total + 1)", "C-04"],
  ["Somar fora do teclado", 'id="somar">', 'id="somar" tabindex="-1">', "C-05"],
  ["número fora do meio", "main{width:100%;text-align:center}", "main{width:100%;text-align:left}", "C-06"],
  ["número não cabe na tela", "clamp(88px,26vmin,220px)", "220px", "C-06"],
  ["botões pequenos", "min-height:60px", "min-height:30px", "C-06"],
  ["guarda o número no aparelho", "numero.textContent = String(n);", 'numero.textContent = String(n); localStorage.setItem("n", n);', "C-07"],
  ["busca algo na rede", "let total = 0;", 'let total = 0; fetch("https://exemplo.invalid/");', "C-07"],
];
const um = ([nome, a, b, teste], i) => new Promise((ok) => {
  if (html.split(a).length !== 2) return ok([false, `${nome}: trecho não é único na página`]);
  const pagina = join(T, i + ".html"); writeFileSync(pagina, html.replace(a, () => b));
  const { NODE_TEST_CONTEXT, IMAGENS, ...env } = process.env, f = spawn(process.execPath, ["--test", "--test-reporter=tap", "--test-name-pattern=^" + teste, join(AQUI, "contador.test.mjs")], { env: { ...env, PAGINA: pagina } });
  let s = ""; f.stdout.on("data", (d) => s += d); f.on("close", (c) => { const pego = c !== 0 && new RegExp("^\\s*not ok \\d+ - " + teste, "m").test(s); ok([pego, `${nome}: ${pego ? "pego" : "NÃO PEGO"} por ${teste}`]); });
});
const fila = M.entries(), res = [];
await Promise.all([1, 2, 3].map(async () => { for (const [i, m] of fila) res[i] = await um(m, i); })); rmSync(T, { recursive: true });
for (const [p, t] of res) console.log((p ? "✔ " : "✖ ") + t);
const n = res.filter(([p]) => p).length; console.log(`defeitos: ${n} de ${M.length} pegos`); process.exitCode = n === M.length ? 0 : 1;

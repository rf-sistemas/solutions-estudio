// Defeitos plantados em cópias temporárias da página: cada um tem de ser pego pelo teste indicado. node relogio-exemplo/testes/mutacoes.mjs
import { spawn } from "node:child_process"; import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs"; import { tmpdir } from "node:os"; import { dirname, join } from "node:path"; import { fileURLToPath } from "node:url";
const AQUI = dirname(fileURLToPath(import.meta.url)), html = readFileSync(join(AQUI, "../index.html"), "utf8"), T = mkdtempSync(join(tmpdir(), "relogio-"));
const M = [
  ["cores dos ponteiros trocadas", "#horas{fill:#d81e1e}", "#horas{fill:#9bc53d}", "R-01"],
  ["minutos em outro verde", "#minutos{fill:#9bc53d", "#minutos{fill:#008000", "R-01"],
  ["centro sem branco", "#centro-branco{fill:#fff}", "#centro-branco{fill:#0d4bd1}", "R-01"],
  ["centro sem azul", "#centro-azul{fill:#0d4bd1}", "#centro-azul{fill:#fff}", "R-01"],
  ["ponteiro das horas parado entre as horas", " + m / 2 + s / 120", "", "R-02"],
  ["hora de Londres em vez da local", "d.getHours()", "d.getUTCHours()", "R-02"],
  ["ponteiro das horas comprido", 'y="110" width="14" height="100"', 'y="75" width="14" height="135"', "R-02"],
  ["ponteiro dos minutos cobre o número", 'y="72" width="8" height="140"', 'y="50" width="8" height="162"', "R-02"],
  ["gira fora do centro", "s / 10} 200 200", "s / 10} 200 180", "R-02"],
  ["relógio parado", "setInterval(acertar, 1000);", "", "R-03"],
  ["números fora do lugar", "h * Math.PI / 6", "(h + 1) * Math.PI / 6", "R-04"],
  ["faltam marcas", "i < 60", "i < 59", "R-04"],
  ["não cabe na tela", "width:min(90vmin,640px)", "width:640px", "R-05"],
  ["hora falada não muda", 'if (el("relogio").getAttribute("aria-label") !== rotulo)', 'if (el("relogio").getAttribute("aria-label") === "Relógio de ponteiro")', "R-06"],
  ["busca algo na rede", "acertar();\nsetInterval", 'acertar(); fetch("https://exemplo.invalid/");\nsetInterval', "R-07"],
];
const um = ([nome, a, b, teste], i) => new Promise((ok) => {
  if (html.split(a).length !== 2) return ok([false, `${nome}: trecho não é único na página`]);
  const pagina = join(T, i + ".html"); writeFileSync(pagina, html.replace(a, () => b));
  const { NODE_TEST_CONTEXT, IMAGENS, ...env } = process.env, f = spawn(process.execPath, ["--test", "--test-reporter=tap", "--test-name-pattern=^" + teste, join(AQUI, "relogio.test.mjs")], { env: { ...env, PAGINA: pagina } });
  let s = ""; f.stdout.on("data", (d) => s += d); f.on("close", (c) => { const pego = c !== 0 && new RegExp("^\\s*not ok \\d+ - " + teste, "m").test(s); ok([pego, `${nome}: ${pego ? "pego" : "NÃO PEGO"} por ${teste}`]); });
});
const fila = M.entries(), res = [];
await Promise.all([1, 2, 3].map(async () => { for (const [i, m] of fila) res[i] = await um(m, i); })); rmSync(T, { recursive: true });
for (const [p, t] of res) console.log((p ? "✔ " : "✖ ") + t);
const n = res.filter(([p]) => p).length; console.log(`defeitos: ${n} de ${M.length} pegos`); process.exitCode = n === M.length ? 0 : 1;

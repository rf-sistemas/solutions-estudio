// Defeitos plantados em cópias temporárias da página: cada um tem de ser pego pelo teste indicado. node cores-frases-exemplo/testes/mutacoes.mjs
import { spawn } from "node:child_process"; import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs"; import { tmpdir } from "node:os"; import { dirname, join } from "node:path"; import { fileURLToPath } from "node:url";
const AQUI = dirname(fileURLToPath(import.meta.url)), html = readFileSync(join(AQUI, "../index.html"), "utf8"), T = mkdtempSync(join(tmpdir(), "cores-"));
const M = [
  ["muda a cada 4 segundos", "INTERVALO = 5000", "INTERVALO = 4000", "C-01"],
  ["só 6 mudanças", "feitas < MUDANCAS.length)", "feitas < MUDANCAS.length - 1)", "C-01"],
  ["não para na sétima", "if (feitas < MUDANCAS.length) return", "if (true) return", "C-01"],
  ["a cor não muda", "m ? m.cor : \"\"", "\"\"", "C-01"],
  ["nome repetido", 'nome: "Davi"', 'nome: "Ana"', "C-02"],
  ["frase não aparece", "m ? m.frase :", "m ? \"\" :", "C-02"],
  ["cor clara demais para o texto", "#b45309", "#facc15", "C-02"],
  ["pausar não segura", "clearTimeout(relogio);\n    relogio = null;", "relogio = null;", "C-03"],
  ["continuar conta 5 segundos de novo", "esperar(resta)", "esperar(INTERVALO)", "C-03"],
  ["recomeçar deixa dois relógios", "clearTimeout(relogio);\n  feitas = 0;", "feitas = 0;", "C-04"],
  ["recomeçar não devolve o botão Pausar", 'el("pausar").hidden = false;', "", "C-04"],
  ["foco perdido no fim", 'if (document.activeElement === el("pausar")) el("recomecar").focus();', "", "C-05"],
  ["progresso falado parado", "`${feitas} de", "`0 de", "C-05"],
  ["nome não cabe na tela", "clamp(40px,11vmin,104px)", "104px", "C-06"],
  ["busca algo na rede", "comecar();\n</script>", 'comecar(); fetch("https://exemplo.invalid/");\n</script>', "C-07"],
];
const um = ([nome, a, b, teste], i) => new Promise((ok) => {
  if (html.split(a).length !== 2) return ok([false, `${nome}: trecho não é único na página`]);
  const pagina = join(T, i + ".html"); writeFileSync(pagina, html.replace(a, () => b));
  const { NODE_TEST_CONTEXT, IMAGENS, ...env } = process.env, f = spawn(process.execPath, ["--test", "--test-reporter=tap", "--test-name-pattern=^" + teste, join(AQUI, "cores.test.mjs")], { env: { ...env, PAGINA: pagina } });
  let s = ""; f.stdout.on("data", (d) => s += d); f.on("close", (c) => { const pego = c !== 0 && new RegExp("^\\s*not ok \\d+ - " + teste, "m").test(s); ok([pego, `${nome}: ${pego ? "pego" : "NÃO PEGO"} por ${teste}`]); });
});
const fila = M.entries(), res = [];
await Promise.all([1, 2, 3].map(async () => { for (const [i, m] of fila) res[i] = await um(m, i); })); rmSync(T, { recursive: true });
for (const [p, t] of res) console.log((p ? "✔ " : "✖ ") + t);
const n = res.filter(([p]) => p).length; console.log(`defeitos: ${n} de ${M.length} pegos`); process.exitCode = n === M.length ? 0 : 1;

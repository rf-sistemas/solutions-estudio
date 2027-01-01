// Defeitos plantados em cópias temporárias da página: cada um tem de ser pego pelo teste indicado. node lista-compras-exemplo/testes/mutacoes.mjs
import { spawn } from "node:child_process"; import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs"; import { tmpdir } from "node:os"; import { dirname, join } from "node:path"; import { fileURLToPath } from "node:url";
const AQUI = dirname(fileURLToPath(import.meta.url)), html = readFileSync(join(AQUI, "../index.html"), "utf8"), T = mkdtempSync(join(tmpdir(), "lista-"));
const M = [
  ["botão com outro nome", ">Adicionar<", ">Incluir<", "L-01"],
  ["item novo entra no começo", "lista.append(li)", "lista.prepend(li)", "L-02"],
  ["campo não é limpo", "campo.value = \"\";", "", "L-02"],
  ["campo perde o foco", "campo.focus();", "", "L-02"],
  ["aceita item vazio", "if (!nome) return;", "", "L-03"],
  ["espaços das pontas ficam", "campo.value.trim()", "(campo.value.trim() && campo.value)", "L-03"],
  ["marca mas não risca", "text-decoration:line-through;", "", "L-04"],
  ["não dá para desfazer", "rotulo.append(marca, texto);", "rotulo.append(marca, texto); marca.onchange = () => { marca.checked = true; };", "L-04"],
  ["adicionar tira os riscos", "lista.append(li);", "lista.append(li); lista.querySelectorAll(\"input\").forEach((x) => { x.checked = false; });", "L-05"],
  ["repetido é ignorado", "if (!nome) return;", "if (!nome || [...lista.children].some((x) => x.textContent === nome)) return;", "L-05"],
  ["marca fora do teclado", "marca.type = \"checkbox\";", "marca.type = \"checkbox\"; marca.tabIndex = -1;", "L-06"],
  ["texto vira código", "texto.textContent = nome", "texto.innerHTML = nome", "L-07"],
  ["texto longo não quebra", "overflow-wrap:anywhere", "white-space:nowrap", "L-08"],
  ["alvo pequeno", "gap:14px;min-height:52px;padding:10px 14px", "gap:14px;min-height:30px;padding:0 14px", "L-08"],
  ["item novo fica escondido", "li.scrollIntoView({ block: \"nearest\" });", "", "L-08"],
  ["guarda no aparelho", "lista.append(li);", "lista.append(li); localStorage.setItem(\"l\", nome);", "L-09"],
  ["busca algo na rede", "\"use strict\";", "\"use strict\"; fetch(\"https://exemplo.invalid/\");", "L-09"],
];
const um = ([nome, a, b, teste], i) => new Promise((ok) => {
  if (html.split(a).length !== 2) return ok([false, `${nome}: trecho não é único na página`]);
  const pagina = join(T, i + ".html"); writeFileSync(pagina, html.replace(a, () => b));
  const { NODE_TEST_CONTEXT, IMAGENS, ...env } = process.env, f = spawn(process.execPath, ["--test", "--test-reporter=tap", "--test-name-pattern=^" + teste, join(AQUI, "lista.test.mjs")], { env: { ...env, PAGINA: pagina } });
  let s = ""; f.stdout.on("data", (d) => s += d); f.on("close", (c) => { const pego = c !== 0 && new RegExp("^\\s*not ok \\d+ - " + teste, "m").test(s); ok([pego, `${nome}: ${pego ? "pego" : "NÃO PEGO"} por ${teste}`]); });
});
const fila = M.entries(), res = [];
await Promise.all([1, 2, 3].map(async () => { for (const [i, m] of fila) res[i] = await um(m, i); })); rmSync(T, { recursive: true });
for (const [p, t] of res) console.log((p ? "✔ " : "✖ ") + t);
const n = res.filter(([p]) => p).length; console.log(`defeitos: ${n} de ${M.length} pegos`); process.exitCode = n === M.length ? 0 : 1;

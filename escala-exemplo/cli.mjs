// node cli.mjs gerar <config.json> | conferir <config.json> <escala.json>      Só lê; o resultado sai na tela.
// Saída: 0 = certo e completo · 1 = regra quebrada · 2 = entrada inválida · 3 = certo, mas com vaga aberta
import fs from "node:fs";
import { gerar, conferir } from "./escala.mjs";
const [cmd, a, b] = process.argv.slice(2), ler = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
try {
  if (cmd === "gerar" && a) {
    const e = gerar(ler(a)); console.log(JSON.stringify(e, null, 1)); process.exitCode = e.completa ? 0 : 3;
  } else if (cmd === "conferir" && a && b) {
    const e = ler(b), r = conferir(ler(a), e); console.log(JSON.stringify(r, null, 1)); process.exitCode = !r.ok ? 1 : e.completa ? 0 : 3;
  } else { console.error("uso: gerar <config.json> | conferir <config.json> <escala.json>"); process.exitCode = 2; }
} catch (e) { console.error("ERRO: " + e.message); process.exitCode = 2; }

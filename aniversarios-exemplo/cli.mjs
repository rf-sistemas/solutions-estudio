// node cli.mjs proximos <lista.json> <hoje AAAA-MM-DD> [dias] | mes <lista.json> <1-12> | conferir <lista.json> | adicionar <lista.json> <dados.json> | alterar <lista.json> <id> <dados.json> | remover <lista.json> <id>
// Só lê: a lista nova sai na tela e nenhum arquivo é alterado. Saída: 0 = certo · 1 = recusado por uma regra · 2 = comando ou arquivo inválido
import fs from "node:fs";
import { adicionar, alterar, remover, doMes, proximos, conferir, ErroAniversario } from "./aniversarios.mjs";
const [cmd, arq, ...r] = process.argv.slice(2), ler = (f) => JSON.parse(fs.readFileSync(f, "utf8")), mostra = (x) => console.log(JSON.stringify(x, null, 1));
const num = (x) => (/^\d+$/.test(x) ? Number(x) : NaN), br = (d) => d.split("-").reverse().join("/");
const quando = (n) => (n === 0 ? "hoje" : n === 1 ? "amanhã" : `em ${n} dias`);
try {
  if (cmd === "proximos" && arq && (r.length === 1 || r.length === 2)) for (const a of proximos(ler(arq), r[0], r[1] === undefined ? undefined : num(r[1]))) console.log([br(a.data), quando(a.faltam), a.nome, a.idade === null ? "idade não informada" : `faz ${a.idade}`].join(" | "));
  else if (cmd === "mes" && arq && r.length === 1) for (const c of doMes(ler(arq), num(r[0]))) console.log([c.nascimento.slice(-2) + "/" + c.nascimento.slice(-5, -3), c.nome].join(" | "));
  else if (cmd === "conferir" && arq && !r.length) { const x = conferir(ler(arq)); mostra(x); process.exitCode = x.ok ? 0 : 1; }
  else if (cmd === "adicionar" && arq && r.length === 1) mostra(adicionar(ler(arq), ler(r[0])).lista);
  else if (cmd === "alterar" && arq && r.length === 2) mostra(alterar(ler(arq), num(r[0]), ler(r[1])).lista);
  else if (cmd === "remover" && arq && r.length === 1) mostra(remover(ler(arq), num(r[0])).lista);
  else { console.error("uso: proximos <lista> <hoje> [dias] | mes <lista> <1-12> | conferir <lista> | adicionar <lista> <dados> | alterar <lista> <id> <dados> | remover <lista> <id>"); process.exitCode = 2; }
} catch (e) { console.error("ERRO: " + e.message); process.exitCode = e instanceof ErroAniversario ? 1 : 2; }

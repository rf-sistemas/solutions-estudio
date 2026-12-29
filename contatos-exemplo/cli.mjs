// node cli.mjs listar <lista.json> [busca] | conferir <lista.json> | adicionar <lista.json> <dados.json> | alterar <lista.json> <id> <dados.json> | remover <lista.json> <id>
// Só lê: a lista nova sai na tela e nenhum arquivo é alterado. Saída: 0 = certo · 1 = recusado por uma regra · 2 = comando ou arquivo inválido
import fs from "node:fs";
import { adicionar, alterar, remover, buscar, conferir, formatarTelefone, ErroContato } from "./contatos.mjs";
const [cmd, arq, ...r] = process.argv.slice(2), ler = (f) => JSON.parse(fs.readFileSync(f, "utf8")), mostra = (x) => console.log(JSON.stringify(x, null, 1));
const id = (x) => (/^\d+$/.test(x) ? Number(x) : NaN);
try {
  if (cmd === "listar" && arq && r.length <= 1) for (const c of buscar(ler(arq), r[0])) console.log([c.id, c.nome, formatarTelefone(c.telefone), c.email ?? "", c.empresa ?? ""].join(" | "));
  else if (cmd === "conferir" && arq && !r.length) { const x = conferir(ler(arq)); mostra(x); process.exitCode = x.ok ? 0 : 1; }
  else if (cmd === "adicionar" && arq && r.length === 1) mostra(adicionar(ler(arq), ler(r[0])).lista);
  else if (cmd === "alterar" && arq && r.length === 2) mostra(alterar(ler(arq), id(r[0]), ler(r[1])).lista);
  else if (cmd === "remover" && arq && r.length === 1) mostra(remover(ler(arq), id(r[0])).lista);
  else { console.error("uso: listar <lista> [busca] | conferir <lista> | adicionar <lista> <dados> | alterar <lista> <id> <dados> | remover <lista> <id>"); process.exitCode = 2; }
} catch (e) { console.error("ERRO: " + e.message); process.exitCode = e instanceof ErroContato ? 1 : 2; }

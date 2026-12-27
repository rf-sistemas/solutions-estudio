// Aplica UM defeito plantado da lista: node mutar.mjs <lista> <n> <raiz do pacote> <saída sem extensão>. Imprime "<tipo> <filtro do teste>"
import fs from "node:fs";
const [, , lista, n, raiz, saida] = process.argv, [tipo, a, b, filtro] = fs.readFileSync(lista, "utf8").trim().split("\n")[n - 1].split("¦");
const origem = raiz + (tipo === "js" ? "/ferramenta/material.mjs" : "/sql/material.sql"), s = fs.readFileSync(origem, "utf8"), vezes = s.split(a).length - 1;
if (vezes !== 1) { console.error(`a âncora aparece ${vezes} vezes: ${a}`); process.exit(1); }
fs.writeFileSync(`${saida}.${tipo === "js" ? "mjs" : "sql"}`, s.replace(a, () => b), { mode: 0o644 }); console.log(tipo, filtro);

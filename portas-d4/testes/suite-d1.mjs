// A suíte coordenadora do D1 (de5fe8c) INTEIRA, trocando só os simulacros das portas do D4 pelos arquivos reais daqui. uso: node suite-d1.mjs <origem> <destino> <pasta sql>
import fs from "node:fs";
const [, , de, para, sql] = process.argv; let s = fs.readFileSync(de, "utf8");
const le = (n) => fs.readFileSync(`${sql}/${n}.sql`, "utf8"), ini = s.indexOf("  // D4: o contrato pedido"), fim = s.indexOf("\n};", ini);
if (ini < 0 || fim < 0) throw new Error("PARAR: a suíte do D1 mudou de forma");
const bloco = `  d4_contrato: ["select 1", "select 1"],\n` + [["d4_projeto_mr", 4], ["d4_executor_d3", 3], ["d4_vinculo", 6]].map(([k, n]) => `  ${k}: [${JSON.stringify(le("abrir_porta" + n))}, ${JSON.stringify(le("fechar_porta" + n))}],`).join("\n");
s = s.slice(0, ini) + bloco + s.slice(fim); fs.writeFileSync(para, s);

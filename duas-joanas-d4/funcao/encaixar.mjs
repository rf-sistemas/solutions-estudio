// Gera a função publicada + vínculo: copia a base byte a byte, acrescenta vinculo.mjs e muda SÓ duas linhas do index.ts. A base já tem de ter a continuidade.
//   node encaixar.mjs <pasta da função> <destino novo>     âncora ausente ou repetida = PARAR, nada é gravado
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const [base, destino] = process.argv.slice(2), aqui = path.dirname(fileURLToPath(import.meta.url)), parar = (m, c) => { console.error("PARAR: " + m); process.exit(c); };
if (!base || !destino) parar("uso: node encaixar.mjs <funcao> <destino novo>", 2); if (fs.existsSync(destino) && fs.readdirSync(destino).length) parar("o destino já tem arquivos", 3);
let t = fs.readFileSync(path.join(base, "index.ts"), "utf8"); if (t.includes("vinculo.mjs")) parar("a base já tem o vínculo", 5);
const M = "{ protocolo: m.protocolo, seq: m.seq }", A = /^import \{ comContinuidade \} from "\.\/continuidade\.mjs";.*$/gm, B = `comContinuidade(${M}, {`, re = /(comContinuidade\(\{ protocolo: m\.protocolo, seq: m\.seq \}, )(\{.*\})\)\)$/m;
if ((t.match(A) || []).length !== 1 || t.split(B).length !== 2 || !re.test(t)) parar("âncora ausente ou repetida no index.ts (a base tem a continuidade?)", 4);
t = t.replace(A, (l) => l + '\nimport { comVinculo } from "./vinculo.mjs";   // D4: os mesmos assuntos da Joana do ChatGPT (precisa de vinculo.sql; desligado, nada muda)');
t = t.replace(re, (_, a, d) => `${a}comVinculo(${M}, ${d})))`);
fs.mkdirSync(destino, { recursive: true }); for (const n of fs.readdirSync(base)) if (n !== "index.ts") fs.copyFileSync(path.join(base, n), path.join(destino, n));
fs.copyFileSync(path.join(aqui, "vinculo.mjs"), path.join(destino, "vinculo.mjs")); fs.writeFileSync(path.join(destino, "index.ts"), t); console.log("encaixado em " + destino);

// Gera a função publicada + continuidade: copia a base byte a byte, acrescenta continuidade.mjs e muda SÓ duas linhas do index.ts. Serve para qualquer base da nativa que chame atender() no index.ts, inclusive a que o D1 entregar.
//   node encaixar.mjs <pasta da função publicada> <destino novo>     âncora ausente ou repetida = PARAR, nada é gravado
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const [base, destino] = process.argv.slice(2), aqui = path.dirname(fileURLToPath(import.meta.url)), parar = (m, c) => { console.error("PARAR: " + m); process.exit(c); };
if (!base || !destino) parar("uso: node encaixar.mjs <funcao> <destino novo>", 2); if (fs.existsSync(destino) && fs.readdirSync(destino).length) parar("o destino já tem arquivos", 3);
let t = fs.readFileSync(path.join(base, "index.ts"), "utf8"); if (t.includes("continuidade.mjs")) parar("a base já tem a continuidade", 5);
const A = 'import { atender, VERSAO } from "./atender.mjs";', B = "atender({ protocolo: m.protocolo, seq: m.seq }, {", re = /atender\(\{ protocolo: m\.protocolo, seq: m\.seq \}, (\{.*\})\)$/m;
if (t.split(A).length !== 2 || t.split(B).length !== 2 || !re.test(t)) parar("âncora ausente ou repetida no index.ts", 4);
t = t.replace(A, () => A + '\nimport { comContinuidade } from "./continuidade.mjs";   // D4: conversa contínua e propostas de memória (precisa de continuidade.sql; desligada, nada muda)');
t = t.replace(re, (_, d) => `atender({ protocolo: m.protocolo, seq: m.seq }, comContinuidade({ protocolo: m.protocolo, seq: m.seq }, ${d}))`);
fs.mkdirSync(destino, { recursive: true }); for (const n of fs.readdirSync(base)) if (n !== "index.ts") fs.copyFileSync(path.join(base, n), path.join(destino, n));
fs.copyFileSync(path.join(aqui, "continuidade.mjs"), path.join(destino, "continuidade.mjs")); fs.writeFileSync(path.join(destino, "index.ts"), t); console.log("encaixado em " + destino);

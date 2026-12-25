// Gera a v31 = v30.1 (0f22eae, código ab6d159) + correção de operação do D8 (1dd9628, que substitui a 35d7eb0), sem editar nenhum dos dois.
// node composicao-v31/implantacao/gerar-v31.mjs     (escreve protocolo/joana-integral/v18/mcp-estudio-v31/{index,limite,validade,janela-leitura}.ts)
// 1) o encaixe do D8, como ele o entregou, troca um import; 2) cabeçalho e VERSAO; 3) cópia, byte a byte, dos três módulos que a v30.1 importa de "./".
import { readFileSync, writeFileSync, copyFileSync } from "node:fs"; import { execFileSync } from "node:child_process"; import { createHash } from "node:crypto";
const R = new URL("../..", import.meta.url).pathname, V = R + "protocolo/joana-integral/v18/mcp-estudio-", DE = V + "v30/", PARA = V + "v31/";
// entrada fixada: se qualquer um destes mudar, a composição é outra e precisa ser provada de novo
const FIXO = { "protocolo/joana-integral/v18/mcp-estudio-v30/index.ts": "12ea146122f35b9188757017e0f5b0621066fc06bad113013d3ac08142642d82", "protocolo/joana-integral/v18/mcp-estudio-v30/janela-leitura.ts": "36c8428a26bac3981c0345d024a8f6dcb939227e92e20b45bebbecda0c8cf9f2",
  "protocolo/joana-integral/v18/mcp-estudio-v30/limite.ts": "21c26171e7b221649abaa8d6883797c71f5d48de8db80551369f688b35edba62", "protocolo/joana-integral/v18/mcp-estudio-v30/validade.ts": "021154887a25ab24fc2ae16e10a94ef4974e9a7d6e46a7b2c305e274314099cc",
  "correcao-operacao/implantacao/encaixe.mjs": "161acc59426014c146d7a8fb031ea370a51cc7efa22629c707aa7abb45617587", "correcao-operacao/mcp/operacao.ts": "a3a1cdb0c9a8ac37ff96ba38bbe96af24532a1c8ba08c1fd230ba4128d74b0a7" };
for (const [f, h] of Object.entries(FIXO)) if (createHash("sha256").update(readFileSync(R + f)).digest("hex") !== h) throw new Error("PARAR: não é o arquivo fixado: " + f);
execFileSync(process.execPath, [R + "correcao-operacao/implantacao/encaixe.mjs", DE + "index.ts", PARA + "index.ts", "--repo"]);
let s = readFileSync(PARA + "index.ts", "utf8");
const trocar = (de, para) => { const n = s.split(de).length - 1; if (n !== 1) throw new Error(`trecho achado ${n} vezes: ${de.slice(0, 80)}`); s = s.replace(de, () => para); };
trocar("// mcp-estudio v30.1 (D1, 25/12/2026): v29", "// mcp-estudio v31 (D1, 25/12/2026, ORD-20261225-64CSUH6Z e ORD-20261225-XA77SL1B): v30.1 (0f22eae) SEM MUDANÇA + correção de operação do D8 (1dd9628) pelo encaixe dele.\n" +
  "// GERADO por composicao-v31/implantacao/gerar-v31.mjs: não editar à mão. Precisa, nesta ordem, de P-1, operacao.sql, validade.sql e correcao.sql no banco. PROPOSTA, NÃO IMPLANTADA.\n// mcp-estudio v30.1 (D1, 25/12/2026): v29");
trocar('const VERSAO = "mcp-estudio v30.1 (D1:', 'const VERSAO = "mcp-estudio v31 (D1: v30.1 + correção de operação do D8) sobre mcp-estudio v30.1 (D1:');
writeFileSync(PARA + "index.ts", s); for (const f of ["limite.ts", "validade.ts", "janela-leitura.ts"]) copyFileSync(DE + f, PARA + f);
console.log("v31 gerada");

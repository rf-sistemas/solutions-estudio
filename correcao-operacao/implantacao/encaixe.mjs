// Liga a correção num índice que já tem a identificação por operação (v29, v30 ou posterior), sem alterar o original: só troca o caminho de um import.
//   laboratório:  node correcao-operacao/implantacao/encaixe.mjs protocolo/joana-integral/v18/mcp-estudio-v30/index.ts /tmp/indice.ts
//   integração:   o mesmo, com --repo: escreve a versão nova dentro do repositório com os imports relativos (saída na mesma profundidade da origem)
// Troca que não acha exatamente um lugar para com erro.
import fs from "node:fs"; import path from "node:path"; const [, , origem, saida, modo] = process.argv, RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
let s = fs.readFileSync(origem, "utf8"); const DE = 'from "../../../../identificacao-operacao/mcp/operacao.ts"', n = s.split(DE).length - 1; if (n !== 1) throw new Error(`${n} lugares para: ${DE}`);
s = s.replace(DE, 'from "../../../../correcao-operacao/mcp/operacao.ts"');
if (modo !== "--repo") s = s.replace(/from "(\.\.?\/[^"]+)"/g, (_, p) => `from "file://${path.resolve(p.startsWith("../../../../") ? path.join(RAIZ, "protocolo/joana-integral/v18/x") : path.dirname(path.resolve(origem)), p)}"`);
fs.mkdirSync(path.dirname(path.resolve(saida)), { recursive: true }); fs.writeFileSync(saida, s);

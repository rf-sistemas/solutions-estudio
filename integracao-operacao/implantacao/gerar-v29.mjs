// Gera mcp-estudio-v29/index.ts e limite.ts a partir da v28 e do patch eb1124e, sem alterar nenhum dos dois. Usa o encaixe do D8 sem mudança e faz só o que o roteiro dele deixa "à mão".
//   node integracao-operacao/implantacao/gerar-v29.mjs [pasta de saída]     Cada troca tem de achar exatamente um lugar; senão, para com erro.
import fs from "node:fs"; import path from "node:path"; import { execFileSync } from "node:child_process";
const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../.."), SAIDA = path.resolve(process.argv[2] ?? path.join(RAIZ, "protocolo/joana-integral/v18/mcp-estudio-v29"));
const trocar = (s, L) => { for (const [a, b] of L) { const n = s.split(a).length - 1; if (n !== 1) throw new Error(`${n} lugares para: ${a.slice(0, 80)}`); s = s.replace(a, () => b); } return s; };
execFileSync("node", [path.join(RAIZ, "identificacao-operacao/implantacao/encaixe-v28.mjs"), path.join(SAIDA, "index.ts"), "--repo"]);
fs.writeFileSync(path.join(SAIDA, "index.ts"), trocar(fs.readFileSync(path.join(SAIDA, "index.ts"), "utf8"), [
  ["// mcp-estudio v28 (D1, 25/12/2026, ORD-20261225-Q7VSLTZL): ", `// mcp-estudio v29 (D1, 25/12/2026, ORD-20261225-0HD425HF): v28 + patch eb1124e SEM MUDANÇA + identificação por operação do D8 (901d284). GERADO por integracao-operacao/implantacao/gerar-v29.mjs: não editar à mão.
// Precisa de identificacao-operacao/sql/operacao.sql no banco ANTES. PROPOSTA, NÃO IMPLANTADA. Aplicar e voltar: integracao-operacao/LEIA-ME.md
// mcp-estudio v28 (D1, 25/12/2026, ORD-20261225-Q7VSLTZL): `],
  ['const VERSAO = "mcp-estudio v28 (', 'const VERSAO = "mcp-estudio v29 (D1: v28 + identificação por operação do D8) sobre mcp-estudio v28 ('],
  ['from "../../../../operacional-joana/mcp/limite.ts";', 'from "./limite.ts";'],
]));
// passo 3 do roteiro do D8, numa cópia própria da v29: assim o limite.ts do patch eb1124e, que a v28 usa, continua igual
fs.writeFileSync(path.join(SAIDA, "limite.ts"), trocar(fs.readFileSync(path.join(RAIZ, "operacional-joana/mcp/limite.ts"), "utf8"), [
  ["// Orçamento por hora do mcp-estudio (D1, v27).", "// GERADO de operacional-joana/mcp/limite.ts (eb1124e) por integracao-operacao/implantacao/gerar-v29.mjs: só mudam OUTRAS_ESCRITAS e REPETE_SEM_DUPLICAR.\n// Orçamento por hora do mcp-estudio (D1, v27)."],
  ['"memoria_propor", "memoria_transferir"];', '"memoria_propor", "memoria_transferir", "operacao_retomar"];'],
  ['export const REPETE_SEM_DUPLICAR = ["pts_comentar", "comentar_demanda"];   // ordem repetida já é barrada no banco pelo S20 (agente + tarefa + finalidade)',
    "export const REPETE_SEM_DUPLICAR: string[] = [];   // v29: quem segura repetição é a fila da operação (joana_op); a regra antiga responderia no lugar dela, sem a lista nem o código"],
]));

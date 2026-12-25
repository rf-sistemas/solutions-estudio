// Listas e delta da v29. MC-09 e MC-10 são os do operacional-joana, ajustados como pede o roteiro do D8; lá continuam valendo para a v28.
import { test } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { execFileSync } from "node:child_process";
const R = new URL("../..", import.meta.url).pathname, V = (process.env.PASTA_V29 || R + "protocolo/joana-integral/v18/mcp-estudio-v29") + "/", L = await import(V + "limite.ts"), git = (...a) => execFileSync("git", ["-C", R, ...a], { encoding: "utf8", maxBuffer: 9e6 }), ler = (f) => fs.readFileSync(f, "utf8");
const PROP = L.lerOrcamento('{"geral":60,"consolidada":120,"conexao_por_minuto":120,"escritas":60,"reserva_ordens":20,"reenvio_min":10}');
test("MC-09 (v29) nada é engolido: a mesma nota, igual e recente, não é tratada como já feita, com ou sem a proposta, e o registro nem é consultado", async () => {
  const semUso = { from() { assert.fail("consultou mcp_log"); } }; assert.deepEqual(L.REPETE_SEM_DUPLICAR, []); for (const o of [PROP, L.PADRAO]) for (const n of ["pts_comentar", "comentar_demanda", "ordem_emitir"]) assert.equal(await L.jaFeita(semUso, "u", n, { tarefa: "T", texto: "n" }, o), null);
});
test("MC-10 (v29) as listas de escrita conferem com o que o servidor registra como escrita: índice v29, módulos fixados e operacao.ts", () => {
  const A = "916b55facd3a19de0a9e8828d993780d8db20876", B = "824ca80ae7a6edfecc4d3edd79648b77dbb149cc", E = new Set();
  for (const s of [ler(V + "index.ts"), ler(R + "identificacao-operacao/mcp/operacao.ts"), git("show", `${A}:autonomia-d4/mcp/central-fila.ts`), git("show", "9c1c9fed12ad5cd3da9e955df64e080589a458a0:joana-estudio-d4/mcp/joana-estudio.ts"), git("show", `${B}:protocolo/joana-integral/v18/mcp-estudio-v26/busca-memoria.ts`), git("show", `${B}:protocolo/joana-integral/v17/mcp-estudio-v22/joana-continuidade.ts`)]) {
    const p = [...s.matchAll(/\breg\("(\w+)"/g)]; p.forEach((m, i) => { if (/,\s*true\);/.test(s.slice(m.index, p[i + 1]?.index))) E.add(m[1]); }); }
  assert.ok(E.has("operacao_retomar") && !E.has("operacoes_feitas")); assert.deepEqual([...E].sort(), [...L.ORDENS, ...L.OUTRAS_ESCRITAS].sort());
});
test("DL-01 a v29 publicada é exatamente o que o gerador produz; v28, patch e pacotes do D8 e da integração anterior estão intactos", () => {
  const D = fs.mkdtempSync(os.tmpdir() + "/v29-"); try { execFileSync("node", [R + "integracao-operacao/implantacao/gerar-v29.mjs", D]); for (const f of ["index.ts", "limite.ts"]) assert.equal(ler(path.join(D, f)), ler(V + f), f); } finally { fs.rmSync(D, { recursive: true }); }
  assert.equal(git("diff", "--name-only", "066d7a92b3c89e725963406ee69b05373dd90a4b", "--", "protocolo/joana-integral/v18/mcp-estudio-v28", "operacional-joana", "resposta-vinculada", "integracao-orcamento", "joana-estudio-d4", "supabase"), ""); assert.equal(git("diff", "--name-only", "901d284936d3cbb742f4a011ba19c9b1f5da6816", "--", "identificacao-operacao"), "");
});

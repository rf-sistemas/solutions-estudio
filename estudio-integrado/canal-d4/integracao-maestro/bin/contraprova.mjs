// D8 · contraprova da ponte: desliga UMA regra por vez numa cópia (fora do repositório) e confere que algum teste da ponte falha.
// Uso: bash bin/rodar-integracao.sh --contraprova   (precisa do Postgres descartável que o rodar-integracao.sh sobe)
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
const I = join(dirname(fileURLToPath(import.meta.url)), ".."), fonte = readFileSync(join(I, "ponte-maestro.mjs"), "utf8"), dir = mkdtempSync(join(tmpdir(), "d8-contraprova-"));
const MUTACOES = [
  ["M1 emite para quem NÃO está disponível (as duas travas: janela do distribuir e filtro final)", [["janela: disp, demandas", "janela: Object.fromEntries(agentes.map((a) => [a.id, true])), demandas"], ["r.sugestoes.filter((x) => disp[x.agente])", "r.sugestoes"]]],
  ["M2 aceita decisão de quem não é o Renato", [["if (!(await ehRenato(dm.protocolo)))", "if (false)"]]],
  ["M3 aceita APROVO de outra versão", [["if (!dm.aprovacao.commit.startsWith(m[1].toLowerCase()))", "if (false)"]]],
  ["M4 sem tarefa provisória única (dois pedidos novos colidem)", [["tarefa: item.protocolo /*", "tarefa: null /*"]]],
  ["M5 avisa 'na fila' mesmo com ordem já emitida", [["&& !imp.length && !emitida)", "&& !imp.length)"]]],
  ["M6 'APROVO' em pedido novo vira demanda", [["if (RE_DECISAO.test(it.texto || \"\"))", "if (false)"]]],
  ["M7 revisor da tarefa = auditor independente (R-PTS-09)", [["const REVISOR_PADRAO = \"revisor-auto\";", "const REVISOR_PADRAO = \"desenvolvedor-3\";"]]],
  ["M8 não avisa a pessoa quando ninguém está disponível", [["if (dm.situacao === \"pendente\" && imp.length) {", "if (false) {"]]],
  ["M9 decisão lida antes do aviso de aprovação (ignora o marco)", [["if (e.seq <= ag.seq || e.autor !== \"solicitante\") continue;", "if (e.autor !== \"solicitante\") continue;"], ["if (!ag) continue;", ""]]],
  ["M10 texto da ordem diferente do proposto pelo Maestro", [["s.ordem_proposta.texto)", "\"executar o pedido do Estúdio\")"]]],
];
const out = []; let pegas = 0;
for (const [nome, trocas] of MUTACOES) {
  let m = fonte; for (const [de, para] of trocas) { if (!m.includes(de)) throw new Error(`${nome}: trecho não encontrado: ${de}`); m = m.split(de).join(para); }
  const f = join(dir, nome.split(" ")[0] + ".mjs"); writeFileSync(f, m);
  const r = spawnSync("node", ["--no-warnings", "--test", "--test-concurrency=1", "--test-reporter=tap", join(I, "teste/ponte.test.mjs")], { env: { ...process.env, D8_PONTE_MODULO: "file://" + f }, encoding: "utf8", timeout: 300000 });
  const falhas = [...r.stdout.matchAll(/^not ok \d+ - (P-\d+)/gm)].map((x) => x[1]);
  if (falhas.length) pegas++;
  out.push(`${falhas.length ? "PEGA " : "SOLTA"} ${nome} → ${falhas.join(", ") || "nenhum teste falhou"}`);
  console.log(out.at(-1));
}
console.log(`# contraprova: ${pegas}/${MUTACOES.length} regras desligadas e pegas`);
process.exitCode = pegas === MUTACOES.length ? 0 : 1;

// D8 · contraprova da ponte: desliga UMA regra por vez numa cópia (fora do repositório) e confere que algum teste da ponte falha.
// Uso: bash bin/rodar-integracao.sh --contraprova   (precisa do Postgres descartável que o rodar-integracao.sh sobe)
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
const I = join(dirname(fileURLToPath(import.meta.url)), ".."), fonte = readFileSync(join(I, "ponte-maestro.mjs"), "utf8"), dir = mkdtempSync(join(tmpdir(), "d8-contraprova-"));
const MUTACOES = [
  ["M1 emite para quem NÃO está disponível (as duas travas)", [["janela: disp, demandas", "janela: Object.fromEntries(agentes.map((a) => [a.id, true])), demandas"], ["r.sugestoes.filter((x) => disp[x.agente])", "r.sugestoes"]]],
  ["M2 FS-9 desligado: decisão sem conferir a prova da PTS", [["verificarDecisao: M.verificarDecisaoPTS(linhasPTS)", "verificarDecisao: () => ({ ok: true, motivo: \"sem conferência\" })"]]],
  ["M3 decisão da PTS de qualquer motivo ou ainda não decidida", [["x.motivo === \"aprovacao\" && x.decidido_em && ", ""], ["resultado: l.decisao === \"aprovada\" ? \"aprovar\" : \"rejeitar\"", "resultado: \"aprovar\""]]],
  ["M4 sem tarefa provisória única", [["tarefa: item.protocolo /*", "tarefa: null /*"]]],
  ["M5 avisa 'na fila' mesmo com ordem já emitida", [["&& !imp.length && !emitida)", "&& !imp.length)"]]],
  ["M6 'APROVO' em pedido novo vira demanda", [["if (RE_DECISAO.test(it.texto || \"\"))", "if (false)"]]],
  ["M7 revisor da tarefa = auditor independente (R-PTS-09)", [["const REVISOR_PADRAO = \"revisor-auto\";", "const REVISOR_PADRAO = \"desenvolvedor-3\";"]]],
  ["M8 não avisa a pessoa quando ninguém está disponível", [["if (dm.situacao === \"pendente\" && imp.length) {", "if (false) {"]]],
  ["M9 FS-5 E-7 desligado: sem a evidência do git", [["const pontas = ler.pontas ? await ler.pontas() : undefined;", "const pontas = undefined;"]]],
  ["M10 texto da ordem diferente do proposto pelo Maestro", [["s.ordem_proposta.texto)", "\"executar o pedido do Estúdio\")"]]],
  ["M11 retomada sem religar a tarefa do D4", [["if (t === raiz.protocolo) {", "if (false) {"]]],
  ["M12 sem conferir a Central antes de emitir", [["if (dup.duplicaria) {", "if (false) {"]]],
  ["M13 queda de rede tratada como recusa do PTS", [["if (!/não devolveu a tarefa|\"status\":\\s*4\\d\\d/.test(String(e.message || e))) throw e;", ""]]],
  ["M14 sem a vez única (trava) entre pontes", [["const vez = fila.then(() => (arquivo.trava ? arquivo.trava(() => cicloUmaVez(opc)) : cicloUmaVez(opc)));", "const vez = cicloUmaVez(opc);"]]],
  ["M15 FS-6 sem o histórico da tarefa", [["if (!ler.historico) {", "if (true) {"]]],
  ["M16 'já encaminhado' do D4 lido só por .tarefa", [["const tarefaEnc = enc?.tarefa ?? [].concat(enc?.tarefas || []).map((x) => (typeof x === \"string\" ? x : x.tarefa || x.id)).filter(Boolean).pop();", "const tarefaEnc = enc?.tarefa ?? \"TSK-SEM\";"]]],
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

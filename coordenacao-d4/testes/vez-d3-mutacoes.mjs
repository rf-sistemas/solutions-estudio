// D4 · contraprova da correção da vez do D3: uma regra desligada por vez, em cópia temporária; vez-d3.test.mjs tem de acusar no caso indicado. Rodar: MUTACOES=1 bash coordenacao-d4/testes/vez-d3.sh
import fs from "node:fs"; import path from "node:path"; import { spawn } from "node:child_process";
const N = "coordenacao-d4/nucleo/coordenador.mjs", A = "acionamento-d4/nucleo/despachante.mjs", B = "acionamento-d4/nucleo/barradas.mjs";
const M = [["C0 controle (sem mudança; tem de passar)", N, "x", "x", "VD-01"],
  ["V1 comum volta a disputar a vez do D3", A, "if (fx?.semAutorizacao)", "if (false)", "VD-03"],
  ["V2 sem exame antes de ocupar a vez", A, "refazer = !!fx?.examinar", "refazer = false", "VD-02"],
  ["V3 exame não cobre proposta", N, "const { erro } = await conferida(d, ordem);", "if (RE_DEM.test(d.id)) return null; const { erro } = await conferida(d, ordem);", "VD-04"],
  ["V4 exame não cobre outro commit", N, 'if (d.commit_auditado && commitAuditado(e.texto) !== d.commit_auditado) return { erro: "a auditoria esperada é de outro commit" };', "", "VD-05"],
  ["V5 barrada guarda tarefa e finalidade", B, "f.solta ? {", "false ? {", "VD-03"],
  ["V6 finalidade não é devolvida", B, "if (finalidade.has(x.id)) x.finalidade = finalidade.get(x.id);", "", "VD-03"],
  ["V7 motivo não fica no estado", B, "x.espera = f.motivo;", "", "VD-01"],
  ["V8 motivo antigo não some", B, "delete x.espera;", "", "VD-04"],
  ["V9 motivo não vai para a rodada", A, "recusadas = bar.recusas();", "recusadas = [];", "VD-01"],
  ["V10 D1 volta a disputar demanda comum", N, "(D4D8.test(id) || id === D3 ? e.areas : [])", "e.areas", "VD-06"],
  ["V11 D3 aceita ordem comum", N, "return D4D8.test(ordem.para) ? ordem : { erro: SO_PROPOSTA };", "return ordem;", "VD-02"],
  ["V12 aberturas da rodada somem do relato", A, "{ ...calcular(), andamento }", "calcular()", "VD-02"],
  ["V13 nascida na rodada não é barrada", A, "nascidas.push(d);", "{}", "VD-02"]];
const T = process.env.CO_TMP, roda = ([id, arq, de, para, t], i) => new Promise((ok) => { const d = `${T}/m${i}`; for (const p of ["acionamento-d4/nucleo", "coordenacao-d4/nucleo", "autonomia-d4"]) fs.cpSync(p, `${d}/${p}`, { recursive: true });
  const f = path.join(d, arq), s = fs.readFileSync(f, "utf8"); if (!s.includes(de)) return ok([id, "TRECHO NÃO ENCONTRADO"]); fs.writeFileSync(f, s.replace(de, () => para));
  const p = spawn("node", ["--test", "--experimental-strip-types", "--no-warnings", "--test-reporter=tap", `--test-name-pattern=${t}`, "coordenacao-d4/testes/vez-d3.test.mjs"], { env: { ...process.env, PARTES: "1", PARTE: "0", CO_NUCLEO: `${d}/coordenacao-d4/nucleo` }, timeout: 120000 }); let o = ""; p.stdout.on("data", (x) => (o += x)); p.stderr.resume();
  p.on("close", () => { const m = o.match(/^\s*(not )?ok \d+ - VD-\d+/m); ok([id, !m ? "O CASO NÃO RODOU" : m[1] ? "pega" : "VIVA", t]); }); });
const fila = M.map((m, i) => [m, i]), res = []; await Promise.all([1, 2, 3, 4].map(async () => { for (let x; (x = fila.shift()); ) res[x[1]] = await roda(...x); })); for (const [id, r, t] of res) console.log(`${id}: ${r} (${t})`);
const m = res.slice(1), pegos = m.filter((r) => r[1] === "pega").length, vivo = res[0][1] === "VIVA"; console.log(`defeitos plantados: ${pegos}/${m.length} pegos; controle ${vivo ? "vivo" : "FALHOU"}`); process.exit(vivo && pegos === m.length ? 0 : 1);

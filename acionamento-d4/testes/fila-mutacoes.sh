#!/bin/bash
# D4 · contraprova da correção da fila: desliga uma regra por vez, numa cópia temporária, e exige que fila.test.mjs acuse. Uso (raiz): bash acionamento-d4/testes/fila-mutacoes.sh
export PORTA=${PORTA:-55652}; source "$(dirname "$0")/base.sh"; A=$(mktemp -d); trap 'rm -rf "$A"; parar_pg' EXIT; mkdir "$A/antes"; git archive 8712f73 acionamento-d4/nucleo autonomia-d4 | tar -x -C "$A/antes"; export D4_ANTES=$A/antes/acionamento-d4/nucleo FILA_TMP=$A
node - <<'J'
const fs = require("fs"), path = require("path"), { spawn } = require("child_process"), E = "encerradas.mjs", N = "despachante.mjs", A = process.env.FILA_TMP;
const M = [["C0 controle (sem mudança; tem de passar)", E, "x", "x", "FC-01|FC-05"],
  ["F1 cancelada volta a ser sugerida", E, 'new Set(["cancelada", "recusada"])', 'new Set(["recusada"])', "FC-01"],
  ["F2 cancelada segura tarefa e finalidade", E, 'const solta = f.situacao === "cancelada" &&', "const solta = false &&", "FC-05"],
  ["F3 cancelada sempre solta a finalidade", E, "&& dona.get(chave(x)).id !== x.id", "", "FC-06"],
  ["F4 cancelada libera quem depende dela", E, '{ situacao: "cancelada", motivo', '{ situacao: "encerrada", motivo', "FC-07"],
  ["F5 vencida na fila também sai", E, "!codigo || venceu_na_fila ||", "!codigo ||", "FC-08|FC-16"],
  ["F6 fora do painel volta a ser sugerida", E, "else if (!noPainel.has(codigo))", "else if (false)", "FC-09"],
  ["F7 marca gravada no estado salvo", N, "enc.desfazer(plano.demandas);", "", "FC-05|FC-13"],
  ["F8 finalidade não é devolvida", E, "if (finalidade.has(x.id)) x.finalidade = finalidade.get(x.id);", "", "FC-05"],
  ["F9 cancelamento gasta o dia", N, "painel: semGasto(painel, acomp.execucoes)", "painel", "FC-02|FC-14"],
  ["F10 ordem de cancelar conta como uso", E, 'o.tipo !== "controle" &&', "", "FC-02|FC-14"],
  ["F11 cancelada antes de sair conta como uso", E, "&& !nunca.has(o.codigo)", "", "FC-14"],
  ["F12 cancelada que gastou deixa de contar", E, '&& !x.acionamentos', "", "FC-15"]];
const roda = ([id, arq, de, para, t], i) => new Promise((ok) => { const d = `${A}/m${i}`; for (const p of ["acionamento-d4/nucleo", "autonomia-d4"]) fs.cpSync(p, `${d}/${p}`, { recursive: true });
  const f = `${d}/acionamento-d4/nucleo/${arq}`, s = fs.readFileSync(f, "utf8"); if (!s.includes(de)) return ok([id, "TRECHO NÃO ENCONTRADO"]); fs.writeFileSync(f, s.replace(de, para));
  const p = spawn("node", ["--test", `--test-name-pattern=${t}`, "acionamento-d4/testes/fila.test.mjs"], { env: { ...process.env, PARTES: "1", PARTE: "0", D4_NUCLEO: path.dirname(f) } }); let o = ""; p.stdout.on("data", (x) => (o += x)); p.stderr.resume();
  p.on("close", (c) => ok([id, !/(# pass|ℹ pass|# fail|ℹ fail) [1-9]/.test(o) ? "NENHUM CASO RODOU" : c === 0 ? "VIVA" : "pega"])); });
(async () => { const fila = M.map((m, i) => [m, i]), res = []; await Promise.all([1, 2, 3, 4].map(async () => { for (let x; (x = fila.shift()); ) res[x[1]] = await roda(...x); })); for (const r of res) console.log(r.join(": "));
  const m = res.slice(1), ok = m.every((r) => r[1] === "pega") && res[0][1] === "VIVA"; console.log(`defeitos plantados: ${m.filter((r) => r[1] === "pega").length}/${m.length} pegos; controle ${res[0][1] === "VIVA" ? "vivo" : "FALHOU"}`); process.exit(ok ? 0 : 1); })();
J

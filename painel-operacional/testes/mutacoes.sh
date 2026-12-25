#!/bin/bash
# bash painel-operacional/testes/mutacoes.sh     Planta um defeito por vez na rota e exige que o caso que o cobre falhe (sem o defeito, o rodar.sh mostra que passa). 4 por vez.
exec </dev/null; source "$(dirname "${BASH_SOURCE[0]}")/base.sh"; cd "$AQUI"; M=$W/mut; mkdir "$M"
cat > "$W/m.mjs" <<'J'
import fs from "node:fs"; const [orig, dest] = process.argv.slice(2);
const L = [ // nome, arquivo, de, para, caso que deve pegar
  ["rota antes do login", "index.ts", null, null, "RO-02"],
  ["aceita POST", "index.ts", 'req.method === "GET" && rota === "/pts/v1/painel/operacional"', 'rota === "/pts/v1/painel/operacional"', "RO-02"],
  ["duas leituras", "index.ts", "const o = await rotaOperacional(", 'await sb.rpc("painel_operacional", { p: {} }); const o = await rotaOperacional(', "RO-01"],
  ["parâmetro desconhecido ignorado", "rota-operacional.ts", 'if (k !== "cursor" && k !== "tarefas") return { recusa: "parâmetro não aceito: use cursor e tarefas" };', "", "RO-03"],
  ["parâmetro repetido aceito", "rota-operacional.ts", 'if (q.getAll(k).length > 1) return { recusa: "parâmetro repetido" };', "", "RO-03"],
  ["cursor sem conferência", "rota-operacional.ts", "!RE_CURSOR.test(cursor)", "false", "RO-03"],
  ["seis tarefas", "rota-operacional.ts", "MAX_TAREFAS = 5", "MAX_TAREFAS = 6", "RO-03"],
  ["tarefa sem formato", "rota-operacional.ts", "tarefas.some((t) => !RE_TAREFA.test(t))", "false", "RO-03"],
  ["cursor não repassado", "rota-operacional.ts", "...(cursor !== null ? { cursor } : {})", "", "RO-04"],
  ["tarefas não repassadas", "rota-operacional.ts", "return { p: { tarefas,", "return { p: { tarefas: [],", "RO-01"],
  ["sem a projeção", "rota-operacional.ts", "projetar(data, limparTexto) as", "(data as unknown) as", "RO-06"],
  ["formato não conferido", "rota-operacional.ts", "doc?.v !== FORMATO", "false", "RO-06"],
  ["recusa do banco vira 500", "rota-operacional.ts", 'if (c === "22023")', 'if (c === "00000")', "RO-03"],
  ["função ausente vira 500", "rota-operacional.ts", '"PGRST202", ', "", "RO-07"],
  ["sem permissão vira 500", "rota-operacional.ts", ', "42501"', "", "RO-07"],
  ["erro do banco na resposta", "rota-operacional.ts", 'return r(500, { erro: "falha interna" }, erro);', 'return r(500, { erro: error.message }, erro);', "RO-07"],
  ["erro do banco no registro", "rota-operacional.ts", 'erro = "operacional: " + c;', 'erro = "operacional: " + error.message;', "RO-07"],
  ["resposta guardável em cache", "rota-operacional.ts", '"Cache-Control": "no-store", ', "", "RO-01"],
  ["queda sem 503", "rota-operacional.ts", '(c === "sem código" && ', "(false && ", "RO-07"],
  ["limites sem projeção", "rota-operacional.ts", "limites: projetarLimites((data as any)?.limites)", "limites: (data as any)?.limites", "LC-04"],
  ["texto aceito como número", "rota-operacional.ts", 'typeof v === "number" && Number.isInteger(v)', "Number.isInteger(Number(v))", "LC-04"],
  ["formato dos limites não conferido", "rota-operacional.ts", 'x.v !== "CENTRAL-LIMITES/1" || ', "", "LC-04"],
  ["rota sem os limites", "index.ts", 'sb.rpc("painel_operacional"', 'sb.rpc("joana_operacional"', "LC-01"],
  ["outra linha da v2.13 mexida", "index.ts", "limite de chamadas por minuto", "limite de chamadas", "RO-09"],
];
L.forEach(([nome, arq, de, para, caso], i) => { const d = `${dest}/${String(i + 1).padStart(2, "0")}`; fs.mkdirSync(d); for (const f of ["index.ts", "rota-operacional.ts"]) fs.copyFileSync(`${orig}/${f}`, `${d}/${f}`);
  let s = fs.readFileSync(`${d}/${arq}`, "utf8");
  if (de === null) { const l = s.split("\n").find((x) => x.includes('rota === "/pts/v1/painel/operacional"')), a = '    if (rota.startsWith("/pts/v1/painel/")) {'; if (s.split(a).length !== 2) throw new Error(nome); s = s.replace(l + "\n", "").replace(a, () => l + "\n" + a); }
  else { if (s.split(de).length !== 2) throw new Error("não casa: " + nome); s = s.replace(de, () => para); }
  fs.writeFileSync(`${d}/${arq}`, s); fs.writeFileSync(`${d}/nome`, nome + "|" + caso); });
J
node "$W/m.mjs" "$AQUI/../edge" "$M" || exit 1
um() { local d=$1 n=$(cut -d'|' -f1 "$1/nome") c=$(cut -d'|' -f2 "$1/nome"); EDGE_DIR=$d $RODAR_NODE --test-name-pattern="^$c" $(case $c in LC-*) echo limites;; *) echo rota;; esac).test.mjs > "$d/saida" 2>&1
  if grep -qE "^not ok [0-9]+ - $c" "$d/saida" && ! grep -q 'a Edge \(caiu\|não subiu\)' "$d/saida"; then echo "pego  $(basename $d) $n ($c)" ; else echo "ESCAPOU $(basename $d) $n (esperado $c)"; fi; }
export -f um; export RODAR_NODE; ls -d "$M"/* | xargs -P 4 -I{} bash -c 'um {}' | sort -k2 > "$W/r"; cat "$W/r"; echo "pegos $(grep -c ^pego "$W/r") de $(ls "$M" | wc -l)"; ! grep -q ESCAPOU "$W/r"

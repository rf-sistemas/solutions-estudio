#!/bin/bash
# bash integracao-operacao/testes/canal.sh   Os RV-03 a RV-07 (resposta vinculada, canal REAL do D4) sobre a v29. Bancada = a de resposta-vinculada/testes/rodar.sh.
# Três ajustes no teste, feitos numa cópia: o índice é a v29; a bancada aceita joana_operacao; o cliente faz o que a v29 pede: se vier "conferir", manda de novo com apos = ultima e distinta_de = todas as parecidas já mostradas (só as da última resposta não basta: OI-14).
set -uo pipefail
RAIZ29=$(cd "$(dirname "$0")/../.." && pwd); cd "$RAIZ29"; export PORTA=${PORTA:-55690}
C3C=1b2585368b0217cd3cbc366c95746b352a69a3ad; git cat-file -e $C3C 2>/dev/null || git fetch -q origin $C3C
X=$(mktemp -d); chmod 755 "$X"; git archive $C3C supabase | tar -x -C "$X"; git archive HEAD joana-estudio-d4 | tar -x -C "$X"; git -C "$X" init -q
source "$X/joana-estudio-d4/testes/base.sh" > /dev/null; set +e; trap 'parar_pg; rm -rf "$TMP" "$X"' EXIT
$PSQL -d d4 -q -v ON_ERROR_STOP=1 -f identificacao-operacao/sql/operacao.sql || exit 1; $PSQL -q -c "create database canal4 template d4"; export D4_PSQL="$PSQL"
mkdir -p "$X/resposta-vinculada/testes"; for d in protocolo operacional-joana identificacao-operacao; do ln -s "$RAIZ29/$d" "$X/$d"; done; node - "$RAIZ29/resposta-vinculada/testes/resposta.test.mjs" "$X/resposta-vinculada/testes/canal.test.mjs" <<'J' || exit 1
const fs = require("fs"), [, , de, para] = process.argv; let s = fs.readFileSync(de, "utf8"); const t = (a, b) => { if (s.split(a).length !== 2) throw new Error("ajuste não achou um lugar só: " + a); s = s.replace(a, () => b); };
t('new Set(["estudio_joana", "pts_hml_joana"])', 'new Set(["estudio_joana", "pts_hml_joana", "joana_operacao"])'); t("rpcs.push([nome, a]);", 'if (nome !== "joana_operacao") rpcs.push([nome, a]);');
t("const usar = async (name, args = {}, login) => {", "const usar = async (name, args = {}, login) => { let r = await umaVez(name, args, login); const citadas = new Set(); for (let i = 0; i < 40 && r.executada === false && r.ultima; i++) { voltas++; await new Promise((k) => setTimeout(k, 25)); (r.parecidas ?? []).forEach((x) => citadas.add(x)); r = await umaVez(name, { ...args, apos: r.ultima, distinta_de: [...citadas].slice(-20) }, login); } return r; };\n  const umaVez = async (name, args, login) => {");
t("const PORTAS =", 'let voltas = 0; after(() => console.log("conferências seguidas pelo cliente: " + voltas));\nconst PORTAS ='); fs.writeFileSync(para, s);
J
INDICE="${INDICE:-$RAIZ29/protocolo/joana-integral/v18/mcp-estudio-v29/index.ts}" node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern='RV-0[3-7]' "$X/resposta-vinculada/testes/canal.test.mjs" > "$TMP/s" 2>&1; r=$?
sed '/failing tests/,$d' "$TMP/s" | grep -E '^(✔|✖) |^conf' | sed -E 's/ \([0-9.]+ms\)//'; [ $r = 0 ] || grep -vE '^(✔|✖) ' "$TMP/s" | cut -c1-500 | head -50; exit $r

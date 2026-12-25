#!/bin/bash
# bash validade-pos-janela/testes/rodar.sh   Node 22, PostgreSQL 16, deno. A bancada da v29 (integracao-operacao): Edge inteira em Deno contra a Central real.
# ANTES = v29 (2229d99) + banco sem o SQL; DEPOIS = v30 gerada + validade.sql. Depois: a suíte OI da v29 rodando a v30 (regressão) e a volta.
set -uo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); RZ=$(cd "$AQUI/../.." && pwd); S=${S:-$AQUI/../sql}; PORTA=${PORTA:-56900}
[ -n "${SEM_GERAR:-}" ] || node "$AQUI/../implantacao/gerar-v30.mjs" > /dev/null || exit 1
source "$RZ/ritmo-central/testes/base.sh" > /dev/null; set +e
echo 'export { arquivos, passkey, deleg };' >> "$X/apoio.mjs"; $PSQL -q -c "create database op template ritmo"; ap op "$RZ/identificacao-operacao/sql/operacao.sql" || exit 1
$PSQL -q -c "create database op_v template op"; ap op_v "$S/validade.sql" || exit 1
sed '/^test("OI-01/,$d' "$RZ/integracao-operacao/testes/ordem.test.mjs" | sed 's|molde ?? "op"|molde ?? process.env.MOLDE_OP ?? "op"|' > "$AQUI/.vp.test.mjs"; grep -q 'process.env.MOLDE_OP' "$AQUI/.vp.test.mjs" || exit 1
cat "$AQUI/validade.test.mjs" >> "$AQUI/.vp.test.mjs"; trap 'rm -f "$AQUI/.vp.test.mjs"; parar_pg; rm -rf "$T" "$X"' EXIT
N="node --test --experimental-strip-types --no-warnings --test-reporter=spec"; V=$RZ/protocolo/joana-integral/v18/mcp-estudio; ok=0
FASE=antes INDICE=${V}-v29/index.ts MOLDE_OP=op $N ${CASOS:+--test-name-pattern="$CASOS"} "$AQUI/.vp.test.mjs" > "$T/a" 2>&1 || ok=1
FASE=depois INDICE=${V}-v30/index.ts MOLDE_OP=op_v $N ${CASOS:+--test-name-pattern="$CASOS"} "$AQUI/.vp.test.mjs" > "$T/d" 2>&1 || ok=1
for f in a d; do echo "== $( [ $f = a ] && echo 'ANTES (v29, banco sem o SQL)' || echo 'DEPOIS (v30 + validade.sql)')"; sed '/failing tests/,$d' "$T/$f" | grep -E '^(✔|✖) |^VP-' | sed -E 's/ \([0-9.]+ms\)//'; done
if [ -z "${SO_VP:-}" ]; then f1=$($PSQL -d op -At -f "$AQUI/foto.sql"); ap op "$S/validade.sql"; f2=$($PSQL -d op -At -f "$AQUI/foto.sql")
  echo "== regressão: suíte OI da v29 rodando a v30, com validade.sql no banco"
  INDICE=${V}-v30/index.ts $N "$RZ/integracao-operacao/testes/ordem.test.mjs" > "$T/o" 2>&1 || true
  sed '/failing tests/,$d' "$T/o" | grep -E '^(✔|✖) ' | sed -E 's/ \([0-9.]+ms\)//' | cut -c1-110; grep -q '^✖' <(sed '/failing tests/,$d' "$T/o") && ok=1
  echo "== volta"; $PSQL -d op -q -v ON_ERROR_STOP=1 -f "$S/validade.sql" > /dev/null 2>&1 && { echo "reinstalar por cima NÃO foi recusado"; ok=1; } || echo "reinstalar por cima: recusado (PARAR)"
  ap op "$S/validade_volta.sql"; f3=$($PSQL -d op -At -f "$AQUI/foto.sql"); echo "foto sem=$f1 com=$f2 depois_da_volta=$f3"
  [ "$f1" = "$f3" ] && [ "$f1" != "$f2" ] && echo "volta: banco idêntico ao de antes" || { echo "volta: DIFERENTE"; ok=1; }
fi
for f in a d; do sed -n '/failing tests/,$p' "$T/$f"; done | grep -E '^✖|Error|expected|actual|\.mjs:' | cut -c1-300 | head -30
exit $ok

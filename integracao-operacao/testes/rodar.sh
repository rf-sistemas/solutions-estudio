#!/bin/bash
# bash integracao-operacao/testes/rodar.sh   Node 22, PostgreSQL 16, deno; rede só para o git e os módulos fixados. Banco descartável; nada real. CASOS='OI-0[46]' = só esses.
set -uo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); PORTA=${PORTA:-56900}; source "$AQUI/../../ritmo-central/testes/base.sh" > /dev/null; set +e
echo 'export { arquivos };' >> "$X/apoio.mjs"; $PSQL -q -c "create database op template ritmo"; CF=$AQUI/../../identificacao-operacao/sql/conferir.sql
echo "conferir.sql antes: $($PSQL -d op -At -f "$CF" | cut -d'|' -f1,3 | tr '\n' ' ')"; ap op "$AQUI/../../identificacao-operacao/sql/operacao.sql" || exit 1; echo "conferir.sql depois: $($PSQL -d op -At -f "$CF" | cut -d'|' -f1,3 | tr '\n' ' ')"
N="node --test --experimental-strip-types --no-warnings --test-reporter=spec"; $N ${CASOS:+--test-name-pattern="$CASOS"} "$AQUI/ordem.test.mjs" > "$T/s" 2>&1; r=$?
sed '/failing tests/,$d' "$T/s" | grep -E '^(✔|✖) ' | sed -E 's/ \([0-9.]+ms\)//'; [ $r = 0 ] || { grep -vE '^(✔|✖) ' "$T/s" | cut -c1-600 | head -${LINHAS:-90}; }
exit $r

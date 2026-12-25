#!/bin/bash
# bash correcao-operacao/testes/rodar.sh   Node 22, PostgreSQL 16, deno; rede só para o git e os módulos fixados. Banco descartável, chaves geradas na hora; nada real.
#   ORIGEM=v29|v30 (padrão v30) = índice em que a correção é ligada · CASOS='CO-0[56]' = só esses
set -uo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); PORTA=${PORTA:-56960}; source "$AQUI/base.sh"
CF="$AQUI/../sql/conferir.sql"; ver() { $PSQL -d "$1" -At -f "$CF" | cut -d'|' -f1,3 | tr '\n' ' '; }
banco op "$RZ" || exit 1; echo "origem $ORIGEM · conferir.sql antes: $(ver op_antes)· depois: $(ver op)"
montar "$RZ" op "$T/correcao.test.mjs" || exit 1
INDICE="$T/indice-op.ts" $N ${CASOS:+--test-name-pattern="$CASOS"} "$T/correcao.test.mjs" > "$T/s" 2>&1; r=$?
sed '/failing tests/,$d' "$T/s" | grep -E '^(✔|✖) ' | sed -E 's/ \([0-9.]+ms\)//'; [ $r = 0 ] || sed -n '/failing tests/,$p' "$T/s" | grep -vE '^ +at ' | cut -c1-700 | head -${LINHAS:-90}
exit $r

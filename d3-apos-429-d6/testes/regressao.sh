#!/bin/bash
# A prova conjunta do D4 (CV-*, sem mudança) sobre o banco COM a correção: missão → D1 → auditoria do D3 → etapa seguinte. SOLUTIONS_TESTS=<clone> bash regressao.sh
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; export MOLDE_CJ=d3429
$PSQL -d conj_c13 -q -v ON_ERROR_STOP=1 -f "$X/d3429/instalar.sql" > /dev/null || exit 1   # a CV-07 compara com este banco: a correção entra nos dois
node --test --test-concurrency=1 --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern='^CV' "$DJ/testes/conjunta.test.mjs" > "$X/saida" 2>&1
[ -n "${CRU:-}" ] && cat "$X/saida"
sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$X/saida" | grep -E '^(✔|✖) '; ! grep -q '^✖' "$X/saida"

#!/bin/bash
# D1 · C-8 e C-9 no laboratório da coordenação do D4 (PG16 descartável). Uso (raiz): bash custodia/testes/rodar-coordenacao-d1.sh
set -uo pipefail; cd "$(dirname "$0")/../.."; export PORTA=${PORTA:-55833} AJUSTE_D1=nao CO_SQL=custodia/testes/lab-coordenacao-d1.sql; source coordenacao-d4/testes/base.sh; set +e
node --test --test-concurrency=2 --experimental-strip-types --no-warnings --test-reporter=spec custodia/testes/coordenacao-d1.test.mjs 2>&1 | tee $TMP/k | sed '/failing tests/,$d' | grep -E '^(✔|✖)' | sed -E 's/ \([0-9.]+ms\)$//'
sed -n '/failing tests/,$p' $TMP/k | grep -E 'Error|erro|expected|actual' | head -12
n=$(sed '/failing tests/,$d' $TMP/k | grep -c '^✔'); echo "coordenação D1: $n/5"; [ "$n" = 5 ]

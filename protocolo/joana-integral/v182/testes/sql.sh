#!/bin/bash
# bash protocolo/joana-integral/v182/testes/sql.sh <worktree do solutions-estudio com ritmo-central/ (ex.: claude/d1-guarda-simultaneidade)> <clone com e8b99c1>
# Central REAL da bancada do ritmo (PG16 descartável, central.ts real) + joana_operacional de e8b99c1 (a mesma do HML) + base mínima da Joana; dados fictícios.
set -uo pipefail; AQ=$(cd "$(dirname "$0")" && pwd); V=$(cd "$AQ/.." && pwd); GS=$(cd "$1" && pwd); EST=$(cd "$2" && pwd)
source "$GS/ritmo-central/testes/base.sh" > /dev/null
git -C "$EST" show e8b99c1:operacional-joana/sql/joana_operacional.sql > "$X/jo.sql"; cp "$AQ/base_stub.sql" "$V/joana_integral_v1_8_2_estado.sql" "$V/joana_integral_v1_8_2_estado_volta.sql" "$X/"; chmod a+r "$X"/*.sql
$PSQL -q -c "create database jnmolde template molde"
for f in jo.sql base_stub.sql joana_integral_v1_8_2_estado.sql; do $PSQL -d jnmolde -q -v ON_ERROR_STOP=1 -f "$X/$f" > /dev/null || { echo "FALHA ao aplicar $f"; exit 1; }; done
export SQLD=$X; node --test --experimental-strip-types --no-warnings --test-reporter=spec "$AQ/estado.test.mjs" 2>&1 | sed -E 's/ \([0-9.]+ms\)//' | grep -E '^(✔|✖)|^SQ-|^ℹ (pass|fail)|Error|expected|actual'

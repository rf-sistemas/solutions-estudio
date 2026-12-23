#!/bin/bash
# D4 · SOL20-BOTAO-01 — PG16 descartável (só socket local) com a Central do repositório; reaproveita autonomia-d4/testes/base.sh.
export PORTA=${PORTA:-55641}
RAIZ=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd); cd "$RAIZ"
source autonomia-d4/testes/base.sh; source acionamento-d4/preparar.sh
$PSQL -q -c "create database acantes template jbase"
for f in autonomia-d4/testes/apoio/20_estado_hml_20261220.sql autonomia-d4/sql/d4_fila_classificada.sql autonomia-d4/sql/d4_central_seguro.sql autonomia-d4/sql/d4_projeto_repositorio.sql autonomia-d4/sql/d4_ordem_unica.sql; do $PSQL -d acantes -q -v ON_ERROR_STOP=1 -f $f >/dev/null; done
$PSQL -q -c "create database acbase template acantes"
$PSQL -d acbase -q -v ON_ERROR_STOP=1 -f "${D4_SQL:-acionamento-d4/sql/d4_acionamento.sql}" 2>&1 | grep -v NOTICE || true
export D4_PSQL="$PSQL"

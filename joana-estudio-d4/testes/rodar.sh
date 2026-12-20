#!/bin/bash
# D4 · Demanda nº 20 — roda tudo num Postgres 16 descartável. Uso (da raiz do repositório): bash joana-estudio-d4/testes/rodar.sh
set -euo pipefail
R=$(cd "$(dirname "$0")/../.." && pwd); cd "$R"
source joana-estudio-d4/testes/base.sh
export D4_PSQL="$PSQL"
node --test --test-concurrency=1 --test-reporter=spec joana-estudio-d4/testes/*.test.mjs ${D4_SO:-}

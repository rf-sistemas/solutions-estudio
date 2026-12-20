#!/bin/bash
# D8 · canal da Joana — testes em Node com o banco v4 do D4 num Postgres 16 DESCARTÁVEL (e no PGlite, para a equivalência).
# Uso (da raiz do repositório): bash estudio-integrado/canal-d4/bin/rodar-testes.sh [arquivos de teste…]
set -euo pipefail
C=$(cd "$(dirname "$0")/.." && pwd)
[ -d "$C/node_modules/@electric-sql/pglite" ] || (cd "$C" && npm ci --no-audit --no-fund >/dev/null)
node "$C/alheios.mjs" "$C/.alheios" >/dev/null 2>&1
source "$C/bin/banco-laboratorio.sh"
node --no-warnings --test --test-concurrency=1 --test-reporter=spec "${@:-$C/teste/canal-d4.test.mjs}"

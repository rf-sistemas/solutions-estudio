#!/bin/bash
# D8 · integração ponta a ponta (Joana × Estúdio v17 × Maestro) — testes no laboratório: Postgres 16 DESCARTÁVEL com o banco v4 do D4
# (bin/banco-laboratorio.sh do canal), Maestro do D1 e Registro do D7 extraídos dos commits fixados. Nada sai da máquina.
# Uso (da raiz do repositório): bash estudio-integrado/canal-d4/integracao-maestro/bin/rodar-integracao.sh [arquivos de teste…]
set -euo pipefail
I=$(cd "$(dirname "$0")/.." && pwd); C=$(cd "$I/.." && pwd)
[ -d "$C/node_modules/@electric-sql/pglite" ] || (cd "$C" && npm ci --no-audit --no-fund >/dev/null)
node "$C/alheios.mjs" "$C/.alheios" >/dev/null 2>&1
node "$I/alheios-maestro.mjs" >/dev/null
source "$C/bin/banco-laboratorio.sh" >/dev/null
if [ "${1:-}" = "--contraprova" ]; then node --no-warnings "$I/bin/contraprova.mjs"; exit; fi
if [ "${1:-}" = "--demo" ]; then node --no-warnings "$I/demo-ponta-a-ponta.mjs" "${2:-}"; exit; fi
node --no-warnings --test --test-concurrency=1 --test-reporter=spec ${@:-$I/teste/ponte.test.mjs $I/teste/tela-v17.test.mjs}

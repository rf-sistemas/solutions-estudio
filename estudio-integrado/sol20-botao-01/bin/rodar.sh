#!/bin/bash
# D8 · SOL20-BOTAO-01 · roda o teste executável completo (e, com --demo, a demonstração; com --contraprova, a contraprova).
# Só local: git temporário, Chromium do Playwright, Maestro do D1 @040253f lido do commit (conferido pelo blob). Nada sai da máquina.
# Uso (da raiz do repositório): bash estudio-integrado/sol20-botao-01/bin/rodar.sh [--demo <pasta>] [--contraprova] [--saida <pasta>]
set -euo pipefail
A=$(cd "$(dirname "$0")/.." && pwd)
node "$A/../canal-d4/integracao-maestro/alheios-maestro.mjs" >/dev/null   # Maestro do D1 + Registro do D7, dos commits fixados
case "${1:-}" in
  --demo) node --no-warnings "$A/demo.mjs" "${2:?pasta de saída}" ;;
  --contraprova) bash "$A/bin/contraprova.sh" ;;
  --saida) mkdir -p "$2"; SOL20_SAIDA="$2" node --no-warnings --test --test-concurrency=1 --test-reporter=spec "$A/teste/sol20.test.mjs" | tee "$2/testes.txt" ;;
  *) node --no-warnings --test --test-concurrency=1 --test-reporter=spec "$A/teste/sol20.test.mjs" ;;
esac

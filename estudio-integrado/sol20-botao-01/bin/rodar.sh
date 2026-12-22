#!/bin/bash
# D8 · SOL20-BOTAO-01 · roda o teste executável completo (e, com --demo, a demonstração; com --contraprova, a contraprova).
# Só local: git temporário, Chromium do Playwright, Maestro do D1 @040253f lido do commit (conferido pelo blob). Nada sai da máquina.
# Uso (da raiz do repositório): bash estudio-integrado/sol20-botao-01/bin/rodar.sh [--demo <pasta>] [--contraprova] [--saida <pasta>]
#   adaptador da prévia do Maestro (tela do D7 @83f6ccd): [--previa [<pasta>]] [--demo-previa <pasta>]
set -euo pipefail
A=$(cd "$(dirname "$0")/.." && pwd)
node "$A/../canal-d4/integracao-maestro/alheios-maestro.mjs" >/dev/null   # Maestro do D1 + Registro do D7, dos commits fixados
case "${1:-}" in
  --demo) node --no-warnings "$A/demo.mjs" "${2:?pasta de saída}" ;;
  --contraprova) bash "$A/bin/contraprova.sh" ;;
  --previa) node "$A/adaptador-previa/alheios-d7.mjs" >/dev/null
    if [ -n "${2:-}" ]; then mkdir -p "$2/telas"; FOTOS="$2/telas" SOL20_SAIDA="$2" node --no-warnings --test --test-concurrency=1 --test-reporter=spec "$A/teste/adaptador-previa.test.mjs" | tee "$2/testes.txt"
    else node --no-warnings --test --test-concurrency=1 --test-reporter=spec "$A/teste/adaptador-previa.test.mjs"; fi ;;
  --demo-previa) node "$A/adaptador-previa/alheios-d7.mjs" >/dev/null; node --no-warnings "$A/adaptador-previa/demo-previa.mjs" "${2:?pasta de saída}" ;;
  --saida) mkdir -p "$2"; SOL20_SAIDA="$2" node --no-warnings --test --test-concurrency=1 --test-reporter=spec "$A/teste/sol20.test.mjs" | tee "$2/testes.txt" ;;
  *) node --no-warnings --test --test-concurrency=1 --test-reporter=spec "$A/teste/sol20.test.mjs" ;;
esac

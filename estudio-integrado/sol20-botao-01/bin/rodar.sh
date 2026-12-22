#!/bin/bash
# D8 · SOL20-BOTAO-01 · roda o teste executável completo (e, com --demo, a demonstração; com --contraprova, a contraprova).
# Só local: git temporário, Chromium do Playwright, Maestro do D1 @040253f lido do commit (conferido pelo blob). Nada sai da máquina.
# Uso (da raiz do repositório): bash estudio-integrado/sol20-botao-01/bin/rodar.sh [--demo <pasta>] [--contraprova] [--saida <pasta>]
#   adaptador da prévia do Maestro (tela do D7 @83f6ccd): [--previa [<pasta>]] [--demo-previa <pasta>]
#   assinatura do Maestro (D7 @f1644d3 + D4 @f977c0e): [--assinatura [<pasta>]] [--demo-assinatura <pasta>]
#   decisão segura (Central do D4; padrão @f977c0e, D4C=825bd24 para a anterior): [--decisao [<pasta>]] [--contraprova-decisao] [--suite-d3 <solutions-tests> [<pasta>]] [--demo-decisao <pasta>]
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
  # decisão segura (DECISAO-MAESTRO/1 do D4 @825bd24 + tela do D7 @83f6ccd); sobe a Central do D4 em laboratório (bin/central-d4.sh)
  --decisao) node "$A/adaptador-previa/alheios-d7.mjs" >/dev/null
    if [ -n "${2:-}" ]; then mkdir -p "$2/telas"; FOTOS="$2/telas" SOL20_SAIDA="$2" bash "$A/bin/central-d4.sh" node --no-warnings --test --test-concurrency=1 --test-reporter=spec "$A/teste/decisao-d4.test.mjs" | tee "$2/testes-decisao-d4.txt"
    else bash "$A/bin/central-d4.sh" node --no-warnings --test --test-concurrency=1 --test-reporter=spec "$A/teste/decisao-d4.test.mjs"; fi ;;
  --contraprova-decisao) node "$A/adaptador-previa/alheios-d7.mjs" >/dev/null; bash "$A/bin/central-d4.sh" bash "$A/bin/contraprova.sh" ;;
  --suite-d3) node "$A/adaptador-previa/alheios-d7.mjs" >/dev/null; bash "$A/bin/suite-d3.sh" "${2:?checkout do solutions-tests em 9b43b2c}" "${3:-}" ;;
  --demo-decisao) node --no-warnings "$A/decisao-d4/demo-decisao.mjs" "${2:?pasta com as saídas do --decisao}" ;;
  # assinatura do Maestro (tela do D7 @f1644d3 + servidor do D4 @f977c0e)
  --assinatura) node "$A/adaptador-previa/alheios-d7.mjs" >/dev/null
    if [ -n "${2:-}" ]; then mkdir -p "$2/telas"; FOTOS="$2/telas" SOL20_SAIDA="$2" bash "$A/bin/central-d4.sh" node --no-warnings --test --test-concurrency=1 --test-reporter=spec "$A/teste/assinatura-d7.test.mjs" | tee "$2/testes-assinatura-d7.txt"
    else bash "$A/bin/central-d4.sh" node --no-warnings --test --test-concurrency=1 --test-reporter=spec "$A/teste/assinatura-d7.test.mjs"; fi ;;
  --demo-assinatura) node --no-warnings "$A/assinatura-d7/demo-assinatura.mjs" "${2:?pasta com as saídas do --assinatura}" ;;
  --saida) mkdir -p "$2"; SOL20_SAIDA="$2" node --no-warnings --test --test-concurrency=1 --test-reporter=spec "$A/teste/sol20.test.mjs" | tee "$2/testes.txt" ;;
  *) node --no-warnings --test --test-concurrency=1 --test-reporter=spec "$A/teste/sol20.test.mjs" ;;
esac

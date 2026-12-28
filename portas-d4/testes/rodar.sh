#!/bin/bash
# bash testes/rodar.sh   (SO='^P-0[1-4]' filtra; SUITE_D1=0 pula a suíte do D1)
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e
r() { node --test --test-reporter=spec "$@" 2>&1 | sed -E 's/ \([0-9.]+ms\)//' | if [ -n "${CRU:-}" ]; then cat; else grep -E '^(✔|✖)|^ℹ (tests|pass|fail)' | awk '!v[$0]++'; fi; }
echo "== portas do D4 sobre as funções reais da Central"; r ${SO:+--test-name-pattern="$SO"} "$AQ/testes/portas.test.mjs"
if [ "${SUITE_D1:-1}" = 1 ]; then
  createdb -T portas suite; node "$AQ/testes/suite-d1.mjs" "$X/d1/testes/coordenadora.test.mjs" "$X/d1/testes/suite.test.mjs" "$SQL"
  echo "== suíte coordenadora do D1 (de5fe8c) com as portas reais"; FUNCAO="$X/fn" DB=suite REAIS="$X/d1/dados/reais-d3.json" VOLTA_SQL="$X/d1/sql/c1_c3_encaixe_missao_volta.sql" r "$X/d1/testes/suite.test.mjs"; fi

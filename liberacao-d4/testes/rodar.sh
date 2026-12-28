#!/bin/bash
# bash testes/rodar.sh   (SO='^P-0[1-4]' filtra; SUITE_D1=0 pula a suíte do D1)
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e
r() { node --test --test-reporter=spec "$@" 2>&1 | sed -E 's/ \([0-9.]+ms\)//' | if [ -n "${CRU:-}" ]; then cat; else grep -E '^(✔|✖)|^ℹ (tests|pass|fail)' | awk '!v[$0]++'; fi; }
echo "== liberação por sistema sobre as funções reais da Central"; r ${SO:+--test-name-pattern="$SO"} "$AQ/testes/portas.test.mjs"
if [ "${SUITE_D1:-1}" = 1 ]; then
  s() { createdb -T "$1" "s_$1"; node "$AQ/testes/suite-d1.mjs" "$X/d1/testes/coordenadora.test.mjs" "$X/d1/testes/$1.test.mjs" "$2"; echo "== suíte do D1 (6064457) com a Central real · $3"; FUNCAO="$X/fn" DB="s_$1" REAIS="$X/d1/dados/reais-d3.json" VOLTA_SQL="$X/d1/sql/c1_c3_encaixe_missao_volta.sql" r "$X/d1/testes/$1.test.mjs"; }
  s portas_sem_ajuste null "pacote dele sem mudança, sistema inteiro liberado"; s portas nafs "com para-d1/ajustar.mjs, só o módulo nafs liberado"; fi

#!/bin/bash
# Uso (raiz do repositório): bash protocolo/conclusao-p1/testes/rodar.sh [filtro]   PARTES=4 processos. P1_SQL troca a peça (mutações).
source "$(dirname "$0")/base.sh"; export P1_PARTES=${PARTES:-4}; ok=0; pids=()
for k in $(seq 0 $((P1_PARTES - 1))); do P1_PARTE=$k timeout 100 node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec ${1:+--test-name-pattern="$1"} $P1/testes/p1.test.mjs > "$TMP/p$k" 2>&1 & pids+=($!); done
for p in "${pids[@]}"; do wait $p || ok=1; done
for k in $(seq 0 $((P1_PARTES - 1))); do sed '/failing tests/,$d' "$TMP/p$k"; done | { grep -E "^(✔|✖) P1-" || true; } | sed 's/ ([0-9.]*ms)//' | sort -k2 | tee "$TMP/r"
for k in $(seq 0 $((P1_PARTES - 1))); do sed -n '/failing tests/,$p' "$TMP/p$k"; done
echo "casos aprovados: $(grep -c '^✔' "$TMP/r"); reprovados: $(grep -c '^✖' "$TMP/r")"; exit $ok

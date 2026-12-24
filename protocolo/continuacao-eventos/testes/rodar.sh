#!/bin/bash
# Uso (raiz do repositório): bash protocolo/continuacao-eventos/testes/rodar.sh [filtro]   PARTES=4 processos. CE_SQL e CE_NUCLEO trocam a peça (mutações).
source "$(dirname "$0")/base.sh"; export CE_PARTES=${PARTES:-4}; ok=0; pids=()
for k in $(seq 0 $((CE_PARTES - 1))); do CE_PARTE=$k node --test --experimental-strip-types --no-warnings --test-reporter=spec ${1:+--test-name-pattern="$1"} $CE/testes/continuacao.test.mjs > "$TMP/p$k" 2>&1 & pids+=($!); done
for p in "${pids[@]}"; do wait $p || ok=1; done
for k in $(seq 0 $((CE_PARTES - 1))); do sed '/failing tests/,$d' "$TMP/p$k"; done | { grep -E "^(✔|✖) CE-" || true; } | sed 's/ ([0-9.]*ms)//' | sort -k2 | tee "$TMP/r"
for k in $(seq 0 $((CE_PARTES - 1))); do sed -n '/failing tests/,$p' "$TMP/p$k"; done
echo "casos aprovados: $(grep -c '^✔' "$TMP/r"); reprovados: $(grep -c '^✖' "$TMP/r")"; exit $ok

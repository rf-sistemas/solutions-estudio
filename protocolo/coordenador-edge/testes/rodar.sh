#!/bin/bash
# Uso: rodar.sh [filtro]   PARTES=4 processos. ED_PACOTE=pasta troca o pacote (mutações).
source "$(dirname "$0")/base.sh"; export ED_PARTES=${PARTES:-4}; ok=0; pids=(); echo "$("$DENO" --version | head -1)"
for k in $(seq 0 $((ED_PARTES - 1))); do ED_PARTE=$k node --test --experimental-strip-types --no-warnings --test-reporter=spec ${1:+--test-name-pattern="$1"} $ED/testes/edge.test.mjs > "$TMP/p$k" 2>&1 & pids+=($!); done
for p in "${pids[@]}"; do wait $p || ok=1; done
for k in $(seq 0 $((ED_PARTES - 1))); do sed '/failing tests/,$d' "$TMP/p$k"; done | { grep -E "^(✔|✖) ED-" || true; } | sed 's/ ([0-9.]*ms)//' | sort -k2 | tee "$TMP/r"
for k in $(seq 0 $((ED_PARTES - 1))); do sed -n '/failing tests/,$p' "$TMP/p$k"; done
echo "casos aprovados: $(grep -c '^✔' "$TMP/r"); reprovados: $(grep -c '^✖' "$TMP/r")"; exit $ok

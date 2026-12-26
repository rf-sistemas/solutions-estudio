#!/bin/bash
# D7 · só o vencimento natural da janela. Uso (raiz): DENO=... bash adaptadores-d4-d8/testes/vencimento.sh [filtro]
source "$(dirname "$0")/base.sh"; set +e; F=0; export D7_PARTES=${PARTES:-3} D7_CONTINUO=1
pids=(); for k in $(seq 0 $((D7_PARTES - 1))); do D7_PARTE=$k node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec ${1:+--test-name-pattern="$1"} $D7/testes/vencimento.test.mjs > "$TMP/sai$k" 2>&1 & pids+=($!); done
for p in "${pids[@]}"; do wait $p || F=1; done
for k in $(seq 0 $((D7_PARTES - 1))); do sed '/failing tests/,$d' "$TMP/sai$k"; done | grep -E '^(✔|✖) VE-' | sed 's/ ([0-9.]*ms)//' | sort -k2 | tee "$TMP/r"
for k in $(seq 0 $((D7_PARTES - 1))); do sed -n '/failing tests/,$p' "$TMP/sai$k" | head -${LINHAS:-60}; done
echo "vencimento: $(grep -c '^✔' "$TMP/r") aprovados, $(grep -c '^✖' "$TMP/r") reprovados"; exit $F

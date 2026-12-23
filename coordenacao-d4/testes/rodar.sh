#!/bin/bash
# Uso (raiz do repositório): bash coordenacao-d4/testes/rodar.sh [filtro]   Só laboratório. PARTES=4 divide os casos em processos paralelos. ARQ=limites roda os limites que restam.
source "$(dirname "$0")/base.sh"
export D4_PARTES=${PARTES:-4}; ok=0; pids=()
for k in $(seq 0 $((D4_PARTES - 1))); do
  D4_PARTE=$k node --test --experimental-strip-types --no-warnings --test-reporter=spec ${1:+--test-name-pattern="$1"} coordenacao-d4/testes/${ARQ:-coordenacao}.test.mjs > "$TMP/p$k" 2>&1 & pids+=($!)
done
for p in "${pids[@]}"; do wait $p || ok=1; done
cat "$TMP"/p[0-9]* | { grep -E "^✔ (CO|LM)-" || true; } | sort; for k in $(seq 0 $((D4_PARTES - 1))); do sed -n '/failing tests/,$p' "$TMP/p$k"; done
echo "casos aprovados: $(cat "$TMP"/p[0-9]* | grep -cE '^✔ (CO|LM)-'); reprovados: $(for k in $(seq 0 $((D4_PARTES - 1))); do sed '/failing tests/,$d' "$TMP/p$k"; done | grep -cE '^✖ (CO|LM)-')"; exit $ok

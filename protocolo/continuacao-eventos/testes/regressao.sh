#!/bin/bash
# Os 55 casos do D4 (coordenacao-d4) sem mudar nenhum, sobre o banco COM esta peça. Uso: regressao.sh [desligada|ligada]   ligada = as duas chaves em true.
source "$(dirname "$0")/base.sh"; [ "${1:-desligada}" = desligada ] || $PSQL -d ev -q -c "insert into pts_hml.config values ('d1_continuacao', '{\"ligado\": true}'), ('d1_intervalo_por_conclusao', 'true')"
export D4_PARTES=${PARTES:-4}; ok=0; pids=()
for k in $(seq 0 $((D4_PARTES - 1))); do D4_PARTE=$k node --test --experimental-strip-types --no-warnings --test-reporter=spec coordenacao-d4/testes/coordenacao.test.mjs > "$TMP/p$k" 2>&1 & pids+=($!); done
for p in "${pids[@]}"; do wait $p || ok=1; done
for k in $(seq 0 $((D4_PARTES - 1))); do sed '/failing tests/,$d' "$TMP/p$k"; done | { grep -E '^(✔|✖) CO-' || true; } | sed 's/ ([0-9.]*ms)//' | sort -k2 | tee "$TMP/r"; for k in $(seq 0 $((D4_PARTES - 1))); do sed -n '/failing tests/,$p' "$TMP/p$k"; done
echo "regressão do D4 (${1:-desligada}): $(grep -c '^✔' "$TMP/r") aprovados, $(grep -c '^✖' "$TMP/r") reprovados"; exit $ok

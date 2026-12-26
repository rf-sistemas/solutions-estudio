#!/bin/bash
# D4 · a fila não prende em demanda cancelada. Uso (raiz do repositório): bash acionamento-d4/testes/fila.sh [filtro]   Só laboratório.
#   ANTES=1 roda os mesmos casos com o despachante do 8712f73, sem a correção (contraprova: tem de reprovar).
export PORTA=${PORTA:-55651}; source "$(dirname "$0")/base.sh"; set +e; F=0; export PARTES=${PARTES:-4}
A=$(mktemp -d); trap 'rm -rf "$A"; parar_pg' EXIT; git archive 8712f73 acionamento-d4/nucleo autonomia-d4 | tar -x -C "$A"; export D4_ANTES=$A/acionamento-d4/nucleo; [ -n "${ANTES:-}" ] && export D4_NUCLEO=$D4_ANTES
pids=(); for k in $(seq 0 $((PARTES - 1))); do PARTE=$k node --test --test-reporter=spec ${1:+--test-name-pattern="$1"} acionamento-d4/testes/fila.test.mjs > "$A/p$k" 2>&1 & pids+=($!); done
for p in "${pids[@]}"; do wait $p || F=1; done
for k in $(seq 0 $((PARTES - 1))); do sed '/failing tests/,$d' "$A/p$k"; done | grep -E '^(✔|✖) FC-' | sed 's/ ([0-9.]*ms)//' | sort -k2 | tee "$A/r"
[ -n "${QUIETO:-}" ] || for k in $(seq 0 $((PARTES - 1))); do sed -n '/failing tests/,$p' "$A/p$k" | head -${LINHAS:-60}; done
echo "fila: $(grep -c '^✔' "$A/r") aprovados, $(grep -c '^✖' "$A/r") reprovados"; exit $F

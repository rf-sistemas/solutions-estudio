#!/bin/bash
# D4 · demanda sem autorização não ocupa a vez do D3. Uso (raiz do repositório): bash coordenacao-d4/testes/vez-d3.sh [filtro]   Só laboratório.
#   ANTES=1 roda os mesmos casos com o coordenador e o despachante do 2ac66c9, sem a correção (contraprova: tem de reprovar).
#   MUTACOES=1 desliga uma regra por vez, numa cópia temporária, e exige que o caso indicado acuse.
export PORTA=${PORTA:-55744}; source "$(dirname "$0")/base.sh"; set +e; F=0; export PARTES=${PARTES:-4} CO_TMP=$TMP/vez; mkdir -p "$CO_TMP/antes"
git archive 2ac66c9 acionamento-d4/nucleo coordenacao-d4/nucleo autonomia-d4 | tar -x -C "$CO_TMP/antes"; export CO_ANTES=$CO_TMP/antes/coordenacao-d4/nucleo
[ -z "${MUTACOES:-}" ] || { node coordenacao-d4/testes/vez-d3-mutacoes.mjs; exit; }
[ -z "${ANTES:-}" ] || export CO_NUCLEO=$CO_ANTES
pids=(); for k in $(seq 0 $((PARTES - 1))); do PARTE=$k node --test --experimental-strip-types --no-warnings --test-reporter=spec ${1:+--test-name-pattern="$1"} coordenacao-d4/testes/vez-d3.test.mjs > "$TMP/v$k" 2>&1 & pids+=($!); done
for p in "${pids[@]}"; do wait $p || F=1; done
for k in $(seq 0 $((PARTES - 1))); do sed '/failing tests/,$d' "$TMP/v$k"; done | grep -E '^(✔|✖) VD-' | sed 's/ ([0-9.]*ms)//' | sort -k2 | tee "$TMP/r"
[ -n "${QUIETO:-}" ] || for k in $(seq 0 $((PARTES - 1))); do sed -n '/failing tests/,$p' "$TMP/v$k" | head -${LINHAS:-60}; done
echo "vez do D3: $(grep -c '^✔' "$TMP/r") aprovados, $(grep -c '^✖' "$TMP/r") reprovados"; exit $F

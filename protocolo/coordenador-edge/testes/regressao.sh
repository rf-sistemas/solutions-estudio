#!/bin/bash
# Os casos que já existiam, sem mudança, com os módulos do PACOTE no lugar dos do ramo. Uso: regressao.sh d4 | continuacao
source "$(dirname "$0")/../../continuacao-eventos/testes/base.sh"; N=${PARTES:-4}; ok=0; pids=()
case "${1:-}" in d4) T=coordenacao-d4/testes/coordenacao.test.mjs;; continuacao) T=protocolo/continuacao-eventos/testes/continuacao.test.mjs;; *) echo "d4 ou continuacao"; exit 2;; esac
for k in $(seq 0 $((N - 1))); do D4_PARTES=$N D4_PARTE=$k CE_PARTES=$N CE_PARTE=$k node --import "$PWD/protocolo/coordenador-edge/testes/desviar.mjs" --test --experimental-strip-types --no-warnings --test-reporter=spec $T > "$TMP/p$k" 2>&1 & pids+=($!); done
for p in "${pids[@]}"; do wait $p || ok=1; done
for k in $(seq 0 $((N - 1))); do sed '/failing tests/,$d' "$TMP/p$k"; done | { grep -E '^(✔|✖) C[OE]-' || true; } | sed 's/ ([0-9.]*ms)//' | sort -k2 | tee "$TMP/r"
for k in $(seq 0 $((N - 1))); do sed -n '/failing tests/,$p' "$TMP/p$k"; done
echo "regressão com o pacote ($1): $(grep -c '^✔' "$TMP/r") aprovados, $(grep -c '^✖' "$TMP/r") reprovados"; exit $ok

#!/bin/bash
# chamado por ../rodar.sh, dentro da cópia temporária
export PORTA=${PORTA:-56231}; source adaptadores-d4-d8/testes/base.sh; set +e; F=0; export D7_PARTES=${PARTES:-4} D7_CONTINUO=1
pids=(); for k in $(seq 0 $((D7_PARTES - 1))); do D7_PARTE=$k node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec ${1:+--test-name-pattern="$1"} piloto-maestro-d6/testes/piloto.test.mjs > "$TMP/sai$k" 2>&1 & pids+=($!); done
for p in "${pids[@]}"; do wait $p || F=1; done
for k in $(seq 0 $((D7_PARTES - 1))); do sed '/failing tests/,$d' "$TMP/sai$k"; done | grep -E '^(✔|✖) PM-' | sed 's/ ([0-9.]*ms)//' | sort -k2 | tee "$TMP/r"
cat "$TMP"/sai[0-9]* | sed -n '/CONFERENCIA/,/^14 /p' | sort -u | grep -E '^[01][0-9] ' | sed 's/^/   /'
for k in $(seq 0 $((D7_PARTES - 1))); do sed -n '/failing tests/,$p' "$TMP/sai$k" | head -${LINHAS:-60}; done
A=$(grep -c '^✔' "$TMP/r"); R=$(grep -c '^✖' "$TMP/r"); [ "$A" -gt 0 ] || F=1; echo "piloto do D6: $A aprovados, $R reprovados"; exit $F

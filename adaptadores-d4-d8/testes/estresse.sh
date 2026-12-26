#!/bin/bash
# D7 · procura falha intermitente: repete um caso com a máquina sobrecarregada de propósito.
# Uso (raiz): DENO=... D7_TESTS=... VEZES=12 JUNTOS=6 bash adaptadores-d4-d8/testes/sobre.sh estresse.sh vencimento.test.mjs VE-08
source "$(dirname "$0")/base.sh"; set +e; export D7_CONTINUO=1 D7_PARTES=1 D7_PARTE=0; ARQ=$1 CASO=$2 V=${VEZES:-12} C=${CARGA:-4}
carga=(); for i in $(seq 1 $C); do (while :; do :; done) & carga+=($!); done
um() { node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$CASO" $D7/testes/$ARQ > "$TMP/vez-$1" 2>&1; }
pids=(); for i in $(seq 1 $V); do um $i & pids+=($!); while [ $(for p in "${pids[@]}"; do kill -0 $p 2>/dev/null && echo; done | wc -l) -ge ${JUNTOS:-6} ]; do sleep 1; done; done; wait "${pids[@]}"; kill "${carga[@]}" 2>/dev/null
ok=$(grep -lE "^✔ $CASO" "$TMP"/vez-* | wc -l); for f in $(grep -LE "^✔ $CASO" "$TMP"/vez-*); do echo "--- falhou:"; grep -vE '^(ℹ|$)' "$f" | cut -c1-500 | head -${LINHAS:-45}; done
echo "estresse de $CASO: $ok de $V aprovados, $C processos de carga e até ${JUNTOS:-6} cópias juntas"; echo "falhas do Actions simulado, recuperadas: $(grep -h "falhas recuperadas" "$TMP"/vez-* | wc -l)"; grep -h "falhas recuperadas" "$TMP"/vez-* | cut -c1-700 | sort | uniq -c | head -5; grep -hE "^✔ $CASO" "$TMP"/vez-* | grep -oE '\([0-9.]+ms\)' | tr -d '(ms)' | sort -n | sed -n '1p;$p' | paste -sd' ' | sed 's/^/menor e maior duração (ms): /'; [ "$ok" = "$V" ]

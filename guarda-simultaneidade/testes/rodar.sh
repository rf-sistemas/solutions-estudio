#!/bin/bash
# bash guarda-simultaneidade/testes/rodar.sh   PG16 + Node 22. Bancada do ritmo (ad4908c): central.ts, travas do D4, S20, JANELA/2 e piloto reais.
# Cada caso roda ANTES (sem a guarda) e DEPOIS (com ela). Depois, a suíte do ritmo (22 casos) com a guarda, como regressão.
set -uo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); G=${G:-$AQUI/../sql}
source "$AQUI/../../ritmo-central/testes/base.sh"
for d in molde ritmo; do $PSQL -q -c "create database ${d}_sem template $d"; ap $d "$G/guarda.sql"; done
export G; N="node --test --experimental-strip-types --no-warnings --test-reporter=spec"; ok=0; pids=()
partes=('GS-(01|05)' 'GS-(02|06)' 'GS-(03|07)' 'GS-(04|08)'); for i in 0 1 2 3; do $N --test-name-pattern="${partes[$i]}" "$AQUI/guarda.test.mjs" > "$T/g$i" 2>&1 & pids+=($!); done
[ -n "${SO_GUARDA:-}" ] && rp=() || rp=('RC-(01|05|09|13|17|21)' 'RC-(02|06|10|14|18|22)' 'RC-(03|07|11|15|19)' 'RC-(04|08|12|16|20)'); for i in ${rp:+0 1 2 3}; do $N --test-name-pattern="${rp[$i]}" "$AQUI/../../ritmo-central/testes/ritmo.test.mjs" > "$T/r$i" 2>&1 & pids+=($!); done
for p in "${pids[@]}"; do wait "$p" || ok=1; done
res() { for f in "$@"; do sed '/failing tests/,$d' "$f"; done | grep -E '^(✔|✖) (GS|RC)|^GS-' | sed -E 's/ \([0-9.]+ms\)//' | sort -k2; }
res "$T"/g? | tee "$T/a"; echo "guarda: passam $(grep -c '^✔' "$T/a"); falham $(grep -c '^✖' "$T/a")"; grep -q '^✖' "$T/a" && ok=1
if [ ${#rp[@]} -gt 0 ]; then res "$T"/r? > "$T/b"; grep '^✖' "$T/b" || true; echo "ritmo com a guarda: passam $(grep -c '^✔' "$T/b"); falham $(grep -c '^✖' "$T/b")"; grep -q '^✖' "$T/b" && ok=1; fi
for f in "$T"/g? $(ls "$T"/r? 2>/dev/null); do sed -n '/failing tests/,$p' "$f"; done | grep -E '^✖|Error|expected|actual|test.mjs:' | cut -c1-400 | head -30 || true
exit $ok

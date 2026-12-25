#!/bin/bash
# bash operacional-joana/testes/rodar.sh   Node 22 e PostgreSQL 16, sem rede além do git. A bancada é a do ritmo pós-piloto (ad4908c):
# central.ts, travas do D4, S20, guardas da JANELA/2 e do piloto reais. O estado_operacional é conferido CONTRA a Central: o que ele diz
# ("pode emitir agora") tem de ser o que a Central faz com a ordem seguinte.
set -uo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); OP=$AQUI/../sql
source "$AQUI/../../ritmo-central/testes/base.sh"
$PSQL -q -c "create database pre_op template molde"
for d in molde ritmo; do ap $d "$OP/joana_operacional.sql"; done
export OP; N="node --test --experimental-strip-types --no-warnings --test-reporter=spec"; ok=0; pids=()
partes=('OP-(01|05)' 'OP-(02|06)' 'OP-(03|07)' 'OP-(04|08)'); for i in 0 1 2 3; do $N --test-name-pattern="${partes[$i]}" "$AQUI/operacional.test.mjs" > "$T/o$i" 2>&1 & pids+=($!); done
$N "$AQUI/mcp.test.mjs" > "$T/m" 2>&1 & pids+=($!)
for p in "${pids[@]}"; do wait "$p" || ok=1; done
for f in "$T"/o? "$T/m"; do sed '/failing tests/,$d' "$f"; done | grep -E '^(✔|✖) |^OP|^MC' | sed -E 's/ \([0-9.]+ms\)//' | sort -k2 | tee "$T/a"
echo "passam $(grep -c '^✔' "$T/a"); falham $(grep -c '^✖' "$T/a")"; grep -q '^✖' "$T/a" && ok=1
for f in "$T"/o? "$T/m"; do sed -n '/failing tests/,$p' "$f"; done | grep -E '^✖|Error|expected|actual|test.mjs:' | cut -c1-400 | head -30 || true
exit $ok

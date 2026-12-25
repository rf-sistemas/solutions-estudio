#!/bin/bash
# bash operacional-joana/testes/rodar.sh   Node 22, PostgreSQL 16 e deno (MC-05, ED e CX); rede para o git e, nos ED e CX, para os módulos fixados. Cerca de 15 s.
# A bancada é a do ritmo pós-piloto (ad4908c): central.ts, travas do D4, S20, guardas da JANELA/2 e do piloto reais. O estado_operacional é conferido CONTRA a Central.
#   Com CJ=1 (padrão), 9 casos rodam de novo sobre o conjunto P-1 + ritmo (2b9e43f). SEM_EDGE=1 pula os ED e CX (as contraprovas do banco não precisam deles).
set -uo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); OP=$AQUI/../sql; RAIZ_OP=$(cd "$AQUI/../.." && pwd)
source "$AQUI/../../ritmo-central/testes/base.sh"; set +e
for s in 2b9e43f0e6f1cfb4379ba0b6dbebc5551b2c1dd8 96d00c1ff6df266cd3ec609f3b97697b83bce1e4 824ca80ae7a6edfecc4d3edd79648b77dbb149cc; do git -C "$RAIZ_OP" cat-file -e $s 2>/dev/null || git -C "$RAIZ_OP" fetch -q origin $s; done
$PSQL -q -c "create database pre_op template molde"
if [ "${CJ:-1}" = 1 ]; then git -C "$RAIZ_OP" archive 2b9e43f0e6f1cfb4379ba0b6dbebc5551b2c1dd8 conjunto-p1-ritmo/sql | tar -x -C "$X"; git -C "$RAIZ_OP" archive 96d00c1ff6df266cd3ec609f3b97697b83bce1e4 protocolo/conclusao-p1/sql | tar -x -C "$X"
  $PSQL -q -c "create database cj template molde"; for f in "$X/protocolo/conclusao-p1/sql/p1_conclusao_guarda.sql" "$RITMO/ritmo.sql" "$X/conjunto-p1-ritmo/sql/conjunto.sql" "$OP/joana_operacional.sql"; do ap cj "$f"; done; fi
for d in molde ritmo; do ap $d "$OP/joana_operacional.sql"; done
export OP; N="node --test --experimental-strip-types --no-warnings --test-reporter=spec"; ok=0; pids=()
partes=('OP-(01|05|09|14)' 'OP-(02|06|11|12)' 'OP-(03|07|13|15)' 'OP-(04|08|10|16)|LT-'); for i in 0 1 2 3; do $N --test-name-pattern="${partes[$i]}" "$AQUI/operacional.test.mjs" > "$T/o$i" 2>&1 & pids+=($!); done
[ "${CJ:-1}" != 1 ] || { MOLDE_OP=cj $N --test-name-pattern='OP-(01|02|03|06|09|10|11|12|16)' "$AQUI/operacional.test.mjs" > "$T/cj" 2>&1 & pids+=($!); }
$N "$AQUI/mcp.test.mjs" > "$T/m" 2>&1 & pids+=($!)
[ -n "${SEM_EDGE:-}" ] || { $N "$AQUI/edge.test.mjs" > "$T/e" 2>&1 & pids+=($!); $N "$AQUI/conexao.test.mjs" > "$T/x" 2>&1 & pids+=($!); }
for p in "${pids[@]}"; do wait "$p" || ok=1; done
res() { for f in "$@"; do [ ! -f "$f" ] || sed '/failing tests/,$d' "$f"; done | grep -E '^(✔|✖) |^OP|^MC|^LT|^ED|^CX' | sed -E 's/ \([0-9.]+ms\)//' | sort -k2; }
res "$T"/o? "$T/m" "$T/e" "$T/x" | tee "$T/a"; echo "passam $(grep -c '^✔' "$T/a"); falham $(grep -c '^✖' "$T/a")"; grep -q '^✖' "$T/a" && ok=1
if [ -f "$T/cj" ]; then res "$T/cj" | grep -E '^(✔|✖)' | cut -c1-14 > "$T/c"; echo "sobre o conjunto P-1 + ritmo (2b9e43f): passam $(grep -c '^✔' "$T/c") de 9; falham $(grep -c '^✖' "$T/c")"; fi
for f in "$T"/o? "$T/m" "$T/e" "$T/x" "$T/cj"; do [ ! -f "$f" ] || sed -n '/failing tests/,$p' "$f"; done | grep -E '^✖|Error|expected|actual|test.mjs:' | cut -c1-400 | head -40 || true
exit $ok

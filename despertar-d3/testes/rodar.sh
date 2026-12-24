#!/bin/bash
# bash despertar-d3/testes/rodar.sh   (raiz do repositório; Node 22 e PostgreSQL 16; sem rede além do git). 4 partes em paralelo.
source "$(dirname "${BASH_SOURCE[0]}")/base.sh"
partes=('DD-(01|05|09|13|17)' 'DD-(02|06|10|14.*503|18)' 'DD-(03|07|11|14.*401|15)' 'DD-(04|08|12|14.*queda|16|19)'); pids=()
for i in 0 1 2 3; do node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="${partes[$i]}" "$RAIZ/despertar-d3/testes/despertar.test.mjs" > "$T/r$i" 2>&1 & pids+=($!); done
ok=0; for p in "${pids[@]}"; do wait "$p" || ok=1; done
cat "$T"/r? | sed '/failing tests/,$d' | grep -E '^(✔|✖) DD' | sed -E 's/ \([0-9.]+ms\)//' | sort -k2 | tee "$T/res"
sed -n '/failing tests/,$p' "$T"/r? | grep -E '^✖ DD|Error|expected|actual' | cut -c1-300 || true
p=$(grep -c '^✔' "$T/res" || true); f=$(grep -c '^✖' "$T/res" || true); echo "passam $p; falham $f"; [ "$p" = 21 ] && [ "$f" = 0 ] && [ $ok = 0 ]

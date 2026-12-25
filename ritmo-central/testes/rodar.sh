#!/bin/bash
# bash ritmo-central/testes/rodar.sh   Node 22 e PostgreSQL 16; sem rede além do git. Partes em paralelo.
#   ritmo.test.mjs (22) e a suíte do despertar do D3 (31) com o delta instalado: desligado e com o interruptor ligado.
source "$(dirname "${BASH_SOURCE[0]}")/base.sh"
for m in des lig; do $PSQL -q -c "create database piloto_$m template piloto"; ap piloto_$m "$RITMO/ritmo.sql"; done
$PSQL -d piloto_lig -q -c "update pts_hml.config set valor = 'true' where chave = 'd1_intervalo_por_conclusao'"
N="node --test --experimental-strip-types --no-warnings --test-reporter=spec"; pids=()
partes=('RC-(01|05|09|13|17|21)' 'RC-(02|06|10|14|18|22)' 'RC-(03|07|11|15|19)' 'RC-(04|08|12|16|20)'); for i in 0 1 2 3; do $N --test-name-pattern="${partes[$i]}" "$REPO/ritmo-central/testes/ritmo.test.mjs" > "$T/r$i" 2>&1 & pids+=($!); done
ok=0; for p in "${pids[@]}"; do wait "$p" || ok=1; done; pids=()
# DD-19 e DD-29 comparam o banco com o molde sem delta: aqui o molde deles também leva o delta
for m in des lig; do $PSQL -q -c "create database jbase_$m template jbase"; ap jbase_$m "$RITMO/ritmo.sql"; [ $m = des ] || $PSQL -d jbase_$m -q -c "update pts_hml.config set valor = 'true' where chave = 'd1_intervalo_por_conclusao'"
  sed "s/molde: \"jbase\"/molde: \"jbase_$m\"/g" "$X/despertar-d3/testes/despertar.test.mjs" > "$X/despertar-d3/testes/d_$m.test.mjs"
  j=0; for p in 'DD-(0.|1[0-4])' 'DD-(1[5-9]|2.)'; do MOLDE=piloto_$m $N --test-name-pattern="$p" "$X/despertar-d3/testes/d_$m.test.mjs" > "$T/d$m$j" 2>&1 & pids+=($!); j=$((j+1)); done; done
for p in "${pids[@]}"; do wait "$p" || ok=1; done
res() { for f in "$@"; do sed '/failing tests/,$d' "$f"; done | grep -E '^(✔|✖) (RC|DD)' | sed -E 's/ \([0-9.]+ms\)//' | sort -k2; }
conta() { echo "$1: passam $(grep -c '^✔' "$2" || true); falham $(grep -c '^✖' "$2" || true)"; [ "$(grep -c '^✔' "$2")" = "$3" ] && ! grep -q '^✖' "$2" || ok=1; }
res "$T"/r? | tee "$T/a"; conta "ritmo" "$T/a" 22; for m in des lig; do res "$T"/d$m? > "$T/b$m"; grep '^✖' "$T/b$m" || true; conta "despertar do D3, delta $m" "$T/b$m" 31; done
for f in "$T"/r? "$T"/d???? ; do sed -n '/failing tests/,$p' "$f"; done 2>/dev/null | grep -E '^✖|Error|expected|actual|test.mjs:' | cut -c1-400 || true
exit $ok

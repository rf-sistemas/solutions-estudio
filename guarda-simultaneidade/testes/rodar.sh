#!/bin/bash
# bash guarda-simultaneidade/testes/rodar.sh   PG16 + Node 22. Bancada do ritmo (ad4908c): central.ts, travas do D4, S20, JANELA/2 e piloto reais.
# DOIS cenários de banco: molde (HML relatado) e ritmo (molde + ritmo ligado). Para cada um: _sem, _05 (só PN-05b), _10 (só PN-10) e as duas.
# Depois: a suíte do ritmo (22) com as duas guardas e os testes da ponte. CENARIOS="molde" roda só um.
set -uo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); G=${G:-$AQUI/../sql}
source "$AQUI/../../ritmo-central/testes/base.sh"
for d in molde ritmo; do for s in _sem _05 _10; do $PSQL -q -c "create database ${d}${s} template $d"; done
  ap ${d}_05 "$G/pn05b.sql"; ap ${d}_10 "$G/pn10.sql"; ap $d "$G/pn05b.sql"; ap $d "$G/pn10.sql"; done
export G; N="node --test --experimental-strip-types --no-warnings --test-reporter=spec"; ok=0; pids=()
partes=('GS-(01|05|09|13)' 'GS-(02|06|10|14)' 'GS-(03|07|11|15)' 'GS-(04|08|12)')
for c in ${CENARIOS:-molde ritmo}; do for i in 0 1 2 3; do CENARIO=$c $N --test-name-pattern="${partes[$i]}" "$AQUI/guarda.test.mjs" > "$T/g-$c-$i" 2>&1 & pids+=($!); done; done
[ -n "${SO_GUARDA:-}" ] && rp=() || rp=('RC-(01|05|09|13|17|21)' 'RC-(02|06|10|14|18|22)' 'RC-(03|07|11|15|19)' 'RC-(04|08|12|16|20)')
for i in ${rp:+0 1 2 3}; do $N --test-name-pattern="${rp[$i]}" "$AQUI/../../ritmo-central/testes/ritmo.test.mjs" > "$T/r$i" 2>&1 & pids+=($!); done
for p in "${pids[@]}"; do wait "$p" || ok=1; done
res() { for f in "$@"; do sed '/failing tests/,$d' "$f"; done | grep -E '^(✔|✖) (GS|RC)|^GS-' | sed -E 's/ \([0-9.]+ms\)//' | sort -k2 -s; }
for c in ${CENARIOS:-molde ritmo}; do echo "== cenário $c"; res "$T"/g-$c-? | tee "$T/a-$c"; echo "cenário $c: passam $(grep -c '^✔' "$T/a-$c"); falham $(grep -c '^✖' "$T/a-$c")"; grep -q '^✖' "$T/a-$c" && ok=1; done
if [ ${#rp[@]} -gt 0 ]; then res "$T"/r? > "$T/b"; grep '^✖' "$T/b" || true; echo "ritmo (22) com as duas guardas: passam $(grep -c '^✔' "$T/b"); falham $(grep -c '^✖' "$T/b")"; grep -q '^✖' "$T/b" && ok=1
  $N "$AQUI/ponte.test.mjs" > "$T/p" 2>&1 || ok=1; sed '/failing tests/,$d' "$T/p" | grep -E '^(✔|✖) PS' | sed -E 's/ \([0-9.]+ms\)//'; fi
for f in "$T"/g-* $(ls "$T"/r? "$T"/p 2>/dev/null); do sed -n '/failing tests/,$p' "$f"; done | grep -E '^✖|Error|expected|actual|test.mjs:|^\+|^-' | cut -c1-300 | head -40 || true
exit $ok

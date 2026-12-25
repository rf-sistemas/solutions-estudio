#!/bin/bash
# bash guarda-simultaneidade/testes/rodar.sh   PG16 + Node 22. Bancada do ritmo (ad4908c): central.ts, travas do D4, S20, JANELA/2 e piloto reais.
# TRÊS cenários de banco: molde (Central atual, HML relatado), ritmo (molde + ritmo ligado) e p1ritmo (molde + P-1 96d00c1 + ritmo + conjunto 2b9e43f,
# ritmo ligado). Para cada um: _sem, _05 (só PN-05b), _10 (só PN-10), _ant (as duas, com a PN-05b de 892f546: reproduz o S-4) e as duas. _82d = as duas + a E-1 de c5af8ac (defeitos E1-1, E1-3 e E1-5).
# Depois: a suíte do ritmo (22) com as duas guardas e os testes da ponte. CENARIOS="molde" roda só um; CASOS="GS-(01|16) GS-17" roda só esses (cada palavra, uma parte em paralelo).
set -uo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); G=${G:-$AQUI/../sql}
source "$AQUI/../../ritmo-central/testes/base.sh"
P1=96d00c1ff6df266cd3ec609f3b97697b83bce1e4 CJ=2b9e43f0e6f1cfb4379ba0b6dbebc5551b2c1dd8 ANT=892f546ff8198205106e7ea67402ee1d164847c3 B1=1bf281de7005a44168bd5806b55319213578e86f E0=c5af8acd2539e10fd41d5aa8f6f95750ccce1b12
for s in $P1 $CJ $ANT $B1 $E0; do git -C "$REPO" cat-file -e $s 2>/dev/null || git -C "$REPO" fetch -q origin $s; done
mkdir "$X/p1" "$X/ant"; git -C "$REPO" archive $P1 protocolo/conclusao-p1/sql | tar -x -C "$X/p1"; git -C "$REPO" archive $CJ conjunto-p1-ritmo/sql | tar -x -C "$X/p1"
git -C "$REPO" archive $ANT guarda-simultaneidade/sql | tar -x -C "$X/ant"; mkdir -p "$X/b1"; git -C "$REPO" archive $B1 guarda-simultaneidade/sql | tar -x -C "$X/b1"; mkdir -p "$X/e0"; git -C "$REPO" archive $E0 guarda-simultaneidade/sql | tar -x -C "$X/e0"; chmod -R a+rX "$X/b1" "$X/e0"; chmod -R a+rX "$X/p1" "$X/ant"
montou=0; aplica() { ap "$@" || { echo "NÃO APLICOU: $*"; montou=1; }; }
CEN=${CENARIOS:-molde ritmo p1ritmo}; [ -n "${SO_GUARDA:-}" ] || [[ " $CEN " = *" ritmo "* ]] || CEN="$CEN ritmo"   # a suíte do ritmo usa os bancos molde e ritmo
$PSQL -q -c "create database p1ritmo template molde"
aplica p1ritmo "$X/p1/protocolo/conclusao-p1/sql/p1_conclusao_guarda.sql"; aplica p1ritmo "$RITMO/ritmo.sql"; aplica p1ritmo "$X/p1/conjunto-p1-ritmo/sql/conjunto.sql"
for d in $CEN; do for s in _sem _05 _10 _ant _1bf _2g _82d; do $PSQL -q -c "create database ${d}${s} template $d"; done
  aplica ${d}_05 "$G/pn05b.sql"; aplica ${d}_10 "$G/pn10.sql"; aplica $d "$G/pn05b.sql"; aplica $d "$G/pn10.sql"; aplica $d "$G/e1_d3_fila.sql"
  aplica ${d}_ant "$X/ant/guarda-simultaneidade/sql/pn05b.sql"; aplica ${d}_ant "$G/pn10.sql"; aplica ${d}_1bf "$X/b1/guarda-simultaneidade/sql/pn05b.sql"; aplica ${d}_1bf "$G/pn10.sql"; aplica ${d}_2g "$G/pn05b.sql"; aplica ${d}_2g "$G/pn10.sql"
  aplica ${d}_82d "$G/pn05b.sql"; aplica ${d}_82d "$G/pn10.sql"; aplica ${d}_82d "$X/e0/guarda-simultaneidade/sql/e1_d3_fila.sql"; done
[ $montou = 0 ] || exit 3
export G; N="node --test --experimental-strip-types --no-warnings --test-reporter=spec"; ok=0; pids=()
partes=('GS-(01|05|09|13|17|21|25|29|33)' 'GS-(02|06|10|14|18|22|26|30|34)' 'GS-(03|07|11|15|19|23|27|31|35)' 'GS-(04|08|12|16|20|24|28|32|36)'); [ -z "${CASOS:-}" ] || partes=($CASOS)
for c in ${CENARIOS:-molde ritmo p1ritmo}; do for i in "${!partes[@]}"; do CENARIO=$c $N --test-name-pattern="${partes[$i]}" "$AQUI/guarda.test.mjs" > "$T/g-$c-$i" 2>&1 & pids+=($!); done; done
[ -n "${SO_GUARDA:-}" ] && rp=() || rp=('RC-(01|05|09|13|17|21)' 'RC-(02|06|10|14|18|22)' 'RC-(03|07|11|15|19)' 'RC-(04|08|12|16|20)')
for i in ${rp:+0 1 2 3}; do $N --test-name-pattern="${rp[$i]}" "$AQUI/../../ritmo-central/testes/ritmo.test.mjs" > "$T/r$i" 2>&1 & pids+=($!); done
for p in "${pids[@]}"; do wait "$p" || ok=1; done
res() { for f in "$@"; do sed '/failing tests/,$d' "$f"; done | grep -E '^(✔|✖) (GS|RC)|^GS-' | sed -E 's/ \([0-9.]+ms\)//' | sort -k2 -s; }
for c in ${CENARIOS:-molde ritmo p1ritmo}; do echo "== cenário $c"; res "$T"/g-$c-? | tee "$T/a-$c"; echo "cenário $c: passam $(grep -c '^✔' "$T/a-$c"); falham $(grep -c '^✖' "$T/a-$c")"; grep -q '^✖' "$T/a-$c" && ok=1; done
if [ ${#rp[@]} -gt 0 ]; then res "$T"/r? > "$T/b"; grep '^✖' "$T/b" || true; echo "ritmo (22) com as duas guardas: passam $(grep -c '^✔' "$T/b"); falham $(grep -c '^✖' "$T/b")"; grep -q '^✖' "$T/b" && ok=1
  $N "$AQUI/ponte.test.mjs" > "$T/p" 2>&1 || ok=1; sed '/failing tests/,$d' "$T/p" | grep -E '^(✔|✖) PS' | sed -E 's/ \([0-9.]+ms\)//'; fi
for f in "$T"/g-* $(ls "$T"/r? "$T"/p 2>/dev/null); do sed -n '/failing tests/,$p' "$f"; done | grep -E '^✖|Error|expected|actual|test.mjs:|^\+|^-' | cut -c1-300 | head -40 || true
exit $ok

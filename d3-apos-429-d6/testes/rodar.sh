#!/bin/bash
# SOLUTIONS_TESTS=<clone de rf-sistemas/solutions-tests, com todos os ramos> [FILTRO='^DQ-01'] [PORTA=56011] bash rodar.sh
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e
# quatro processos ao mesmo tempo, cada um com seus bancos; FILTRO roda um só
g=("^DQ-(00|01|03|04|12)" "^DQ-(02|05|08|14)" "^DQ-(06|09|13)" "^DQ-(07|10|11)"); [ -n "${FILTRO:-}" ] && g=("$FILTRO"); i=0
for p in "${g[@]}"; do node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$p" "$D6T/d3-429.test.mjs" > "$X/s$i" 2>&1 & i=$((i+1)); done; wait $(jobs -p)
[ -n "${CRU:-}" ] && cat "$X"/s[0-9]
for f in "$X"/s[0-9]; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$f" | awk '/^·/ {n = n "\n  " $0; next} /^(✔|✖) DQ/ {print $0 n; n = ""} /^✖/ && !/DQ/' ; done > "$X/saida"
python3 -I -c 'import re,sys; b=re.split(r"\n(?=[✔✖])", open(sys.argv[1]).read().strip()); print("\n".join(sorted(b, key=lambda x: re.sub(r"^[^D]*", "", x))))' "$X/saida"
o=$(grep -c '^✔ DQ' "$X/saida"); f=$(grep -c '^✖' "$X/saida"); echo "$o ok, $f falhas"; [ "$f" = 0 ] && [ "$o" -gt 0 ]

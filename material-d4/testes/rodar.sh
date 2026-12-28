#!/bin/bash
# SOLUTIONS_TESTS=<clone> bash material-d4/testes/rodar.sh    FILTRO='^MT-03' LADOS=v24 CRU=1
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"
um() { lado "${1%% *}"; node --test --test-timeout=240000 --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="${1#* }" "$MT/material.test.mjs" > "$X/mt-$(echo "$1" | tr -c 'A-Za-z0-9\n' _)" 2>&1; }; export -f um
F=${FILTRO:-$(printf '^MT-%s\n' 01 02 03 04a 04b 05 06 07 08 09 10 11 12 13 14 15 16 17 18)}
for l in ${LADOS:-v24 d2}; do for f in $F; do echo "$l $f"; done; done | xargs -P "${JOBS:-4}" -d '\n' -I{} bash -c 'um "$1"' _ {}
r=0; for l in ${LADOS:-v24 d2}; do echo "== ${l/v24/como o HML (v24)}"; for s in "$X"/mt-${l}_*; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done | grep -E '^(✔|✖) MT' | sort -u | tee "$X/t-$l"; echo "$(grep -c '^✔' "$X/t-$l") ok, $(grep -c '^✖' "$X/t-$l") falhas"; grep -q '^✖' "$X/t-$l" && r=1; grep -q '^✔' "$X/t-$l" || r=1; done
[ -n "${CRU:-}" ] && for s in "$X"/mt-*; do grep -q '^✖' "$s" && { echo "--- $s"; sed -n '/failing tests:/,$p' "$s" | cut -c1-900 | head -${CRU}; }; done; exit $r

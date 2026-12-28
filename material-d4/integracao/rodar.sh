#!/bin/bash
# bash material-d4/integracao/rodar.sh   (Node 22.15+, PostgreSQL 16, histórico inteiro do git). FILTRO='^PI-03' roda só um; CRU=1 mostra as falhas
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; mkdir "$LD/s"
um() { a=$MT/material.test.mjs; case "$1" in ^PI*) a=$IQ/integracao.test.mjs;; ^FT*) a=$MT/ferramenta.test.mjs;; esac; node --test --test-timeout=120000 --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$1" "$a" > "$LD/s/$(echo "$1" | tr -c 'A-Za-z0-9\n' _)" 2>&1; }; export -f um
F=${FILTRO:-$(printf '^MT-%s\n' 02 03 07 08 04a 04b 05 06 11 13 18 01 09 10 12 14 15 16 17; printf '^PI-%s\n' 01 02 03 04 05 06 07 08; echo '^FT-')}
printf '%s\n' $F | xargs -P "${JOBS:-4}" -I{} bash -c 'um "$1"' _ {}
for s in "$LD"/s/*; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done | grep -E '^(✔|✖) (MT|PI|FT)' | sort -u -k2,2 | tee "$LD/tudo"
n=$(grep -c '^✔' "$LD/tudo"); echo "total: $n ok, $(grep -c '^✖' "$LD/tudo") falhas"
[ -n "${CRU:-}" ] && for s in "$LD"/s/*; do grep -q '^✖' "$s" && { echo "--- $s"; sed -n '/failing tests:/,$p' "$s" | cut -c1-700 | head -40; }; done
[ -n "${FILTRO:-}" ] && { ! grep -q '^✖' "$LD/tudo" && [ "$n" -gt 0 ]; exit; }; [ "$n" = 33 ] && ! grep -q '^✖' "$LD/tudo"

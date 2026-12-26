#!/bin/bash
# BASE=r91|r92 bash rodar.sh   (Node 22.15+, PostgreSQL 16, git com acesso ao repositório). FILTRO='^RN-04' roda só um. Tudo local e descartável. JOBS=6 grupos ao mesmo tempo
export PORTA=${PORTA:-$([ "${BASE:-r91}" = r92 ] && echo 55942 || echo 55941)}; source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e
# grupos independentes, até JOBS ao mesmo tempo (cada teste cria o seu banco): retorno.test.mjs (RN, IN) e achados.test.mjs (AC, achados do D3)
export QUI X; g() { f=retorno; [[ $1 == *AC* ]] && f=achados; node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$1" "$QUI/$f.test.mjs" > "$X/$(echo "$1" | tr -c 'A-Za-z0-9\n' _).saida" 2>&1; }; export -f g
if [ -n "${FILTRO:-}" ]; then g "$FILTRO"; else printf '%s\n' '^RN-04' '^AC-15' '^RN-08' '^RN-14' '^AC-1[12]' '^AC-1[34]' '^AC-1[678]' '^AC-3[14]' '^AC-32' '^AC-33' '^AC-3[56]' '^AC-4' '^AC-5' '^AC-2[13]' '^AC-2[25]' '^RN-0[123]' '^RN-0[57]' '^RN-06' '^RN-(09|10)' '^RN-1[12]' '^RN-13' '^RN-1[5-8]' '^RN-(19|20)' '^RN-2[1-4]' '^IN-' | xargs -P "${JOBS:-6}" -I{} bash -c 'g "$1"' _ {}; fi
for s in "$X"/*.saida; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done > "$X/tudo"; [ -n "${CRU:-}" ] && cat "$X"/*.saida
grep -E '^(✔|✖|﹣|RN-|AC-)' "$X/tudo" | sed -E 's/^([^ ]+ )?([A-Z]{2}-[0-9]+)/\2 &/' | sort -s -k1,1 | cut -d' ' -f2-; echo "BASE=${BASE:-r91} total: $(grep -c '^✔' "$X/tudo") ok, $(grep -c '^✖' "$X/tudo") falhas"; ! grep -q '^✖' "$X/tudo" && grep -q '^✔' "$X/tudo"

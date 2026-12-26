#!/bin/bash
# BASE=r91|r92 bash rodar.sh   (Node 22.15+, PostgreSQL 16, git com acesso ao repositório). FILTRO='^RN-04' roda só um. Tudo local e descartável.
export PORTA=${PORTA:-$([ "${BASE:-r91}" = r92 ] && echo 55942 || echo 55941)}; source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e
r() { node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$1" "$QUI/retorno.test.mjs" > "$X/$2.saida" 2>&1; }
# grupos independentes ao mesmo tempo (cada teste cria o seu banco)
if [ -n "${FILTRO:-}" ]; then r "$FILTRO" a; else r '^RN-0[1-3]' a & r '^RN-04' b & r '^RN-0[57]' c & r '^RN-06' d & r '^RN-(08|09|10)' e & r '^RN-1[1-3]' f & r '^RN-1[4-8]' g & r '^(RN-(19|2)|IN-)' h & wait; fi
for s in "$X"/[a-h].saida; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done > "$X/tudo"; [ -n "${CRU:-}" ] && cat "$X"/[a-h].saida
grep -E '^(✔|✖|﹣|RN-)' "$X/tudo"; echo "BASE=${BASE:-r91} total: $(grep -c '^✔' "$X/tudo") ok, $(grep -c '^✖' "$X/tudo") falhas"; ! grep -q '^✖' "$X/tudo" && grep -q '^✔' "$X/tudo"

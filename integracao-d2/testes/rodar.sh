#!/bin/bash
# bash integracao-d2/testes/rodar.sh   (Node 22.15+, PostgreSQL 16, histórico inteiro do git). FILTRO='^D2-01' roda só um; CRU=1 mostra as falhas
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e
echo "função d2-integracao sobre $(git -C "$RG2" rev-parse --short e9b3b6c) e a função em uso (Edge v23, solutions-tests 2bc9f2e${CLASSIF:+, + classificação 7N61AYDE}); PostgreSQL $($PSQL -qtAc 'show server_version')"
printf '%s\n' ${FILTRO:-$(seq -f "^D2-%02g" 1 25)} | xargs -P "${JOBS:-3}" -I{} bash -c 'node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$1" "$AQ2/d2.test.mjs" > "$X/s$(echo "$1" | tr -c "A-Za-z0-9" _)" 2>&1' _ {}
[ -n "${CRU:-}" ] && grep -hE "^\s+(\[?Assert|Error|.*rror:|[+-] |at .*d2\.test)" "$X"/s_* | cut -c1-600 | head -${CRU}
for s in "$X"/s_*; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done | grep -E '^(✔|✖)' | sort -u -k2,2 | tee "$X/tudo"; echo "total: $(grep -c '^✔' "$X/tudo") ok, $(grep -c '^✖' "$X/tudo") falhas"; ! grep -q '^✖' "$X/tudo" && grep -q '^✔' "$X/tudo"

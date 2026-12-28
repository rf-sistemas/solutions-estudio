#!/bin/bash
# os casos em paralelo, sobre uma bancada já montada
rm -f "$X"/sa_*; printf '%s\n' ${FILTRO:-$(seq -f "^SA-%02g" 1 39)} | xargs -P "${JOBS:-4}" -I{} bash -c 'node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$1" "$AQS/supervisao.test.mjs" > "$X/sa_$(echo "$1" | tr -c "A-Za-z0-9" _)" 2>&1' _ {}
[ -n "${CRU:-}" ] && grep -hE "^\s+(\[?Assert|Error|.*rror:|[+-] |at .*supervisao\.test)" "$X"/sa_* | cut -c1-900 | head -${CRU}
for s in "$X"/sa_*; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done | grep -E '^(✔|✖)' | sort -u -k2,2 | tee "$X/tudo_sa"; echo "total: $(grep -c '^✔' "$X/tudo_sa") ok, $(grep -c '^✖' "$X/tudo_sa") falhas"; ! grep -q '^✖' "$X/tudo_sa" && grep -q '^✔' "$X/tudo_sa"

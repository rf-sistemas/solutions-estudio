#!/bin/bash
# bash retomada-missao-d6/testes/rodar.sh   (Node 22.15+, PostgreSQL 16, dois clones com o histórico inteiro). FILTRO='^RM-01' roda um; CRU=1 mostra as falhas
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e
printf '%s\n' ${FILTRO:-$(grep -oE '^test\("RM-[0-9]+' "$A6/retomada.test.mjs" | sed 's/.*"/^/')} | xargs -P "${JOBS:-4}" -I{} bash -c 'node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$1" "$A6/retomada.test.mjs" > "$X/s$(echo "$1" | tr -c "A-Za-z0-9" _)" 2>&1' _ {}
[ -n "${CRU:-}" ] && grep -hvE '^\{"v"|^ℹ|^$' "$X"/s_* | cut -c1-900 | head -150
for s in "$X"/s_*; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done | grep -E '^(✔|✖|RM-)' | sort -u -k2,2 | tee "$X/tudo"
echo "total: $(grep -c '^✔' "$X/tudo") ok, $(grep -c '^✖' "$X/tudo") falhas"; ! grep -q '^✖' "$X/tudo" && grep -q '^✔' "$X/tudo"

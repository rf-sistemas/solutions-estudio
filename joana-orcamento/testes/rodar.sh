#!/bin/bash
# bash joana-orcamento/testes/rodar.sh   (Node 22+, PostgreSQL 16, git com histórico inteiro; sem rede). FILTRO='^OR-07' roda só um; CRU=1 mostra as falhas
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; export LD
printf '%s\n' ${FILTRO:-$(seq -f '^OR-%02g' 1 15)} | xargs -P "${JOBS:-4}" -I{} bash -c 'node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$1" "$OQ/orcamento.test.mjs" > "$LD/s$(echo "$1" | tr -c "A-Za-z0-9" _)" 2>&1' _ {}
[ -n "${CRU:-}" ] && grep -hE "^\s+(\[?Assert|Error|.*rror[: ]|[+-] |at .*(orcamento\.test|apoio)|')" "$LD"/s_* | cut -c1-500 | head -90
cat "$LD"/s_* | sed -E 's/ \([0-9.]+ms\)//' | grep -E '^(✔|✖) OR' | sort -u -k2,2 | tee "$LD/tudo"; n=$(grep -c '^✔' "$LD/tudo"); echo "total: $n ok, $(grep -c '^✖' "$LD/tudo") falhas"
[ "$n" = "$(printf '%s\n' ${FILTRO:-$(seq 15)} | wc -l)" ] && ! grep -q '^✖' "$LD/tudo"

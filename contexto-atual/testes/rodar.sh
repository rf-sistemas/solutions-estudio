#!/bin/bash
# bash contexto-atual/testes/rodar.sh   (Node 22.15+, PostgreSQL 16, histórico do git; sem rede). SEM=1 = contraprova: a função sem o encaixe. FILTRO='^CT-05' roda só um; CRU=1 mostra as falhas
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; mkdir "$LD/ct"
um() { node --test --test-timeout=120000 --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$1 " "$CT/contexto.test.mjs" > "$LD/ct/${1#^}" 2>&1; }; export -f um
P=${FILTRO:-$(seq -f '^CT-%02g' 1 17)}; printf '%s\n' $P | xargs -P "${JOBS:-4}" -I{} bash -c 'um "$1"' _ {}
for s in "$LD"/ct/*; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done | grep -E '^(✔|✖) CT' | sort -u -k2,2 | tee "$LD/tudo"
n=$(grep -c '^✔' "$LD/tudo"); f=$(grep -c '^✖' "$LD/tudo"); echo "total: $n ok, $f falhas, de $(printf '%s\n' $P | wc -l)"
[ -n "${CRU:-}" ] && for s in "$LD"/ct/*; do grep -q '^✖' "$s" && { echo "--- $s"; sed -n '/failing tests:/,$p' "$s" | cut -c1-900 | head -40; }; done
[ "$f" = 0 ] && [ "$n" = "$(printf '%s\n' $P | wc -l)" ]

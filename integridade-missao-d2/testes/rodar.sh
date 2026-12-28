#!/bin/bash
# bash integridade-missao-d2/testes/rodar.sh   (Node 22.15+, PostgreSQL 16, git com histórico inteiro; sem rede). FILTRO='^IM-02' roda só um; CRU=1 mostra as falhas
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; mkdir "$LD/s"
um() { p="${1/_/ }"; node --test --test-timeout=120000 --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$p" "$IT/missao.test.mjs" > "$LD/s/$(echo "$1" | tr -c 'A-Za-z0-9\n' _)" 2>&1; }; export -f um
printf '%s\n' ${FILTRO:-$(seq -f '^IM-%02g ' 1 30 | tr -d ' ' | sed 's/$/_/') ^IM-02b_ ^IM-12b_} | xargs -P "${JOBS:-4}" -I{} bash -c 'um "$1"' _ {}
for s in "$LD"/s/*; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done | grep -E '^(✔|✖) IM' | sort -u -k2,2 | tee "$LD/tudo"
n=$(grep -c '^✔' "$LD/tudo"); echo "total: $n ok, $(grep -c '^✖' "$LD/tudo") falhas"
[ -n "${CRU:-}" ] && for s in "$LD"/s/*; do grep -q '^✔ IM' "$s" && ! grep -q '^✖' "$s" || { echo "--- $s"; sed -n '/failing tests:/,$p' "$s" | cut -c1-900 | head -40; }; done
[ "$n" = "$(printf '%s\n' ${FILTRO:-$(seq 32)} | wc -l)" ] && ! grep -q '^✖' "$LD/tudo"

#!/bin/bash
# bash integracao-d2/laboratorio/rodar.sh   (Node 22.15+, PostgreSQL 16, git com histórico inteiro; sem rede). FILTRO='^LI-07' roda só um; CRU=1 mostra as falhas
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; export LQ LD
echo "bancada $SHA_BANCADA · Central pts-hml $SHA_FUNCAO · PostgreSQL $($PSQL -qtAc 'show server_version') · Node $(node --version)"
printf '%s\n' ${FILTRO:-$(seq -f '^LI-%02g' 1 8) $(seq -f '^RE-%02g' 1 9)} | xargs -P "${JOBS:-4}" -I{} bash -c 'node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$1" "$LQ/integracao.test.mjs" > "$LD/s$(echo "$1" | tr -c "A-Za-z0-9" _)" 2>&1' _ {}
[ -n "${CRU:-}" ] && grep -hE "^\s+(\[?Assert|Error|.*rror[: ]|[+-] |at .*(integracao\.test|apoio)|')" "$LD"/s_* | cut -c1-500 | head -90
for s in "$LD"/s_*; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done | grep -E '^(✔|✖) (LI|RE)' | sort -u -k2,2 | tee "$LD/tudo"; n=$(grep -c '^✔' "$LD/tudo"); echo "total: $n ok, $(grep -c '^✖' "$LD/tudo") falhas"
[ "$n" = "$(printf '%s\n' ${FILTRO:-$(seq 17)} | wc -l)" ] && ! grep -q '^✖' "$LD/tudo"

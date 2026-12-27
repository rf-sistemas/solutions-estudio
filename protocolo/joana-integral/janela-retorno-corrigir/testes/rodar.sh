#!/bin/bash
# bash rodar.sh   (Node 22.15+, PostgreSQL 16, git com todos os ramos). Local e descartável; cerca de 1 min. FILTRO='^JR-05' roda só um; JOBS=4 testes ao mesmo tempo, cada um no seu banco; CRU=1 mostra as falhas
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; export AQUI X
g() { node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$1" "$AQUI/retorno-corrigir.test.mjs" > "$X/$(echo "$1" | tr -c 'A-Za-z0-9\n' _).saida" 2>&1; }; export -f g
if [ -n "${FILTRO:-}" ]; then g "$FILTRO"; else printf '^JR-%s\n' 05 07 13 02 11 00 01 03 04 06 08 09 10 12 14 15 | xargs -P "${JOBS:-4}" -I{} bash -c 'g "$1"' _ {}; fi
[ -n "${CRU:-}" ] && grep -hvE '^\{"v"|^ℹ|^$' "$X"/*.saida
for s in "$X"/*.saida; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done | grep -E '^(✔|✖)' | sort -k2,2 > "$X/tudo"; cat "$X/tudo"
echo "total: $(grep -c '^✔' "$X/tudo") ok, $(grep -c '^✖' "$X/tudo") falhas"; ! grep -q '^✖' "$X/tudo" && grep -q '^✔' "$X/tudo"

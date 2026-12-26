#!/bin/bash
# BASE=r91|r92 [FUNC=r93] [ANTES=1] [FILTRO='^RG-01'] bash rodar.sh   (Node 22.15+, PostgreSQL 16). Tudo local e descartável
export PORTA=${PORTA:-55961}; source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; export RRT
g() { node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$2" "$RRT/$1.test.mjs" > "$X/$3.saida" 2>&1; }
if [ -n "${FILTRO:-}" ]; then g registros "$FILTRO" a; else g registros '^RG-0[1-3]' a & g registros '^RG-0[4-7]' b & g registros '^RG-0[89]' c & g registros '^RG-1' e & g unidade '^RU-' d & wait; fi
for s in "$X"/*.saida; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done > "$X/tudo"; [ -n "${CRU:-}" ] && cat "$X"/*.saida
grep -E '^(✔|✖) R[GU]-|^RG-' "$X/tudo"; echo "BASE=${BASE:-r91} FUNC=${FUNC:-a da base}${ANTES:+ ANTES (sem os registros)}: $(grep -cE '^✔ R[GU]-' "$X/tudo") ok, $(grep -cE '^✖ ' "$X/tudo") falhas"; ! grep -q '^✖' "$X/tudo" && grep -q '^✔' "$X/tudo"

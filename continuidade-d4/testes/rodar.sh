#!/bin/bash
# [FILTRO='^CJ-04'] bash rodar.sh   (Node 22, PostgreSQL 16). Local e descartável
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e
g() { node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$1" "$CQ/continuidade.test.mjs" > "$X/$2.saida" 2>&1; }
if [ -n "${FILTRO:-}" ]; then g "$FILTRO" a; else g '^CJ-0[1-3]' a & g '^CJ-0[4-6]' b & g '^CJ-(0[7-9]|10)' c & g '^CJ-1[1-7]' d & wait; fi
for s in "$X"/?.saida; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done > "$X/tudo"; [ -n "${CRU:-}" ] && cat "$X"/?.saida; grep -E '^(✔|✖) CJ|^acréscimo' "$X/tudo"
echo "$(grep -c '^✔ CJ' "$X/tudo") ok, $(grep -c '^✖ CJ' "$X/tudo") falhas"; ! grep -q '^✖' "$X/tudo" && grep -q '^✔' "$X/tudo"

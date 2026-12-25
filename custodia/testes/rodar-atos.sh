#!/bin/bash
# D1 · conferidor oficial com os atos N-2 do D4 (sem banco). Uso (raiz): bash custodia/testes/rodar-atos.sh
set -uo pipefail; cd "$(dirname "$0")/../.."; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
git cat-file -e 3a314c8^{commit} 2>/dev/null || git fetch -q origin main; git show 3a314c8:joana-estudio-d4/testes/apoio/assinar.mjs > "$T/assinar.mjs"
D1_ASSINAR="$T/assinar.mjs" node --test --test-reporter=spec custodia/testes/atos.test.mjs 2>&1 | sed '/failing tests/,$d' | grep -E '^(✔|✖)' | sed -E 's/ \([0-9.]+ms\)$//' | tee "$T/r"
n=$(grep -c "^✔" "$T/r"); t=$(grep -cE "^(✔|✖)" "$T/r"); echo "atos $n/$t"; [ "$n" = "$t" ] && [ "$t" -gt 0 ]

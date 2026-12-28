#!/bin/bash
# As conversas (CJ) e a privacidade (PV) de continuidade-d4, sem mudar nada nelas, sobre o banco com o vínculo instalado e ligado
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; g() { node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$1" "$CQ/$2.test.mjs" > "$X/r$3" 2>&1; }
g '^CJ-0' continuidade 1 & g '^CJ-1' continuidade 2 & g '^PV-0' isolamento 3 & g '^PV-1' isolamento 4 & wait; for s in "$X"/r[1-4]; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done | grep -E '^(✔|✖) (CJ|PV)' | tee "$X/t"; echo "$(grep -c '^✔' "$X/t") ok, $(grep -c '^✖' "$X/t") falhas"; ! grep -q '^✖' "$X/t"

#!/bin/bash
# bash janelas-delegadas-d4/testes/rodar.sh   (Node 22+, PostgreSQL 16, git com acesso ao repositório). Local e descartável; cerca de 1 min.  FILTRO='^JD-04' roda só um.
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e
r() { node --test --test-timeout=90000 --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="${FILTRO:-$2}" "$JD/$1.test.mjs" > "$X/$3.saida" 2>&1; }
r delegacao . a & r janelas '^JD-0' b & r janelas '^JD-1' c & r nativa '^NA-0[1-5]' d & r nativa '^NA-(0[6-9]|1)' e & r concorrencia . f & r instalacao . g & r continuidade . h &
for j in $(jobs -p); do wait "$j"; done
for s in "$X"/[a-h].saida; do [ -n "${CRU:-}" ] && cat "$s" >&2; sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done | tee "$X/tudo" | grep -E "^(✔|✖)"
echo "total: $(grep -c '^✔' "$X/tudo") ok, $(grep -c '^✖' "$X/tudo") falhas"; ! grep -q '^✖' "$X/tudo"

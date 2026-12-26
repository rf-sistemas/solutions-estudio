#!/bin/bash
# bash janelas-delegadas-d4/testes/rodar.sh   (Node 22+, PostgreSQL 16, git com acesso ao repositório). Local e descartável; cerca de 2 min.  FILTRO='^JD-04' roda só um; VEZ=1 ou VEZ=2 roda uma das duas levas.
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e
r() { node --test --test-timeout=90000 --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="${FILTRO:-$2}" "$JD/$1.test.mjs" > "$X/$3.saida" 2>&1; }
if [ "${VEZ:-1}" = 1 ]; then
r delegacao . a & r janelas '^JD-0' b & r janelas '^JD-1' c & r nativa '^NA-0[1-5]' d & r nativa '^NA-(0[6-9]|1)' e & r concorrencia . f & r instalacao . g & r continuidade '^CT-0[1-5]' h & r continuidade '^CT-(0[6-9]|1)' l &
for j in $(jobs -p); do wait "$j"; done; fi
if [ "${VEZ:-2}" = 2 ]; then   # segunda leva, para não disputar o processador com a primeira
r capacidade '^CA-01' i & r capacidade '^CA-(0[2-8]|1)' j & r capacidade '^CA-09' m & r painel . k & r prontidao '^PR-0[1-4]' n & r prontidao '^PR-(0[5-9]|1)' o &
for j in $(jobs -p); do wait "$j"; done; fi
for s in "$X"/[a-o].saida; do [ -n "${CRU:-}" ] && cat "$s" >&2; sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done | tee "$X/tudo" | grep -E "^(✔|✖)"
echo "total: $(grep -c '^✔' "$X/tudo") ok, $(grep -c '^✖' "$X/tudo") falhas"; ! grep -q '^✖' "$X/tudo"

#!/bin/bash
# bash janelas-delegadas-d4/testes/rodar.sh   (Node 22+, PostgreSQL 16, git com acesso ao repositório). Local e descartável; cerca de 2 min.  FILTRO='^JD-04' roda só um; VEZ=1, 2 ou 3 roda uma das três levas.
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e
r() { node --test --test-timeout=90000 --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="${FILTRO:-$2}" "$JD/$1.test.mjs" > "$X/$3.saida" 2>&1; }
if [ "${VEZ:-1}" = 1 ]; then
r delegacao . a & r janelas '^JD-0' b & r janelas '^JD-1' c & r nativa '^NA-0[1-5]' d & r nativa '^NA-(0[6-9]|1[0-4])' e & r concorrencia . f & r instalacao . g & r continuidade '^CT-0[1-5]' h & r continuidade '^CT-(0[6-9]|1)' l &
for j in $(jobs -p); do wait "$j"; done; fi
if [ "${VEZ:-2}" = 2 ]; then   # segunda leva, para não disputar o processador com a primeira
r capacidade '^CA-01' i & r capacidade '^CA-(0[2-8]|1)' j & r capacidade '^CA-09' m & r painel . k & r prontidao '^PR-0[1-4]' n & r prontidao '^PR-(0[5-9]|1)' o &
for j in $(jobs -p); do wait "$j"; done; fi
if [ "${VEZ:-3}" = 3 ]; then   # B-1: os 12 casos do D1 (029bc091; B1-04 adaptado ao L-1) com o resultado esperado depois da correção, os do D4 os do R-1 (espera) e os do F-4 e do novo B-1 (NA-15 a 21) e os do cadastro (CM)
MODO=proposta r b1 '^B1-0[1-5]' p & MODO=proposta r b1 '^B1-(0[6-9]|1)' q & r limites . s & r espera '^ES-0[13-6]' t & r espera '^ES-02' u & r nativa '^NA-(1[5-9]|2)' v & r cadastro . w &
for j in $(jobs -p); do wait "$j"; done; fi
for s in "$X"/[a-w].saida; do [ -n "${CRU:-}" ] && cat "$s" >&2; sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done | tee "$X/tudo" | grep -E "^(✔|✖)"
echo "total: $(grep -c '^✔' "$X/tudo") ok, $(grep -c '^✖' "$X/tudo") falhas"; ! grep -q '^✖' "$X/tudo"

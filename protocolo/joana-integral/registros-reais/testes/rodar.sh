#!/bin/bash
# BASE=r91|r92 [FUNC=r93] [ANTES=1] [FILTRO='^RG-01'] bash rodar.sh   (Node 22.15+, PostgreSQL 16). Tudo local e descartável
export PORTA=${PORTA:-55961}; source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; export RRT
g() { node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$2" "$RRT/$1.test.mjs" > "$X/$3.saida" 2>&1; }
if [ -n "${CICLO:-}" ]; then   # CICLO=1: a suíte do retorno nativo (RN/IN/AC, f47eb85) sobre o banco com as correções, para provar o ciclo automático preservado
  h() { node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$2" "$RNT/$1.test.mjs" > "$X/$3.saida" 2>&1; }; export -f h; export X RNT
  printf '%s\n' "retorno|^RN-0|c1" "retorno|^RN-1[0-4]|c2" "retorno|^RN-1[5-9]|c3" "retorno|^RN-2|c4" "retorno|^IN-|c5" "achados|^AC-1|c6" "achados|^AC-2|c7" "achados|^AC-[345]|c8" | xargs -P 4 -d '\n' -I{} bash -c 'IFS="|" read -r a b c <<< "$1"; h "$a" "$b" "$c"' _ {}
  for s in "$X"/*.saida; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done > "$X/tudo"; grep -E '^✖' "$X/tudo" | sort -u
  echo "CICLO (RN/IN/AC do retorno nativo, VETOS=${VETOS:-1}): $(grep -E '^✔ (RN|IN|AC)-' "$X/tudo" | sort -u | wc -l) ok, $(grep -E '^✖ ' "$X/tudo" | sort -u | wc -l) falhas"; ! grep -q '^✖' "$X/tudo"; exit; fi
if [ -n "${FILTRO:-}" ]; then g registros "$FILTRO" a & g achados "$FILTRO" k & wait; else g registros '^RG-0[1-3]' a & g registros '^RG-0[4-7]' b & g registros '^RG-0[89]' c & g registros '^RG-1' e & g unidade '^RU-' d & wait; g achados '^IV-(1|2)' f & g achados '^IV-3' h & g achados '^IV-4' i & g achados '^RA-[1-5] ' j & g achados '^RA-([6-9]|10)' l & g achados '^RA-1[1-4]' m & wait; fi   # achados do parecer D3 d9f3e1f
for s in "$X"/*.saida; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done > "$X/tudo"; [ -n "${CRU:-}" ] && cat "$X"/*.saida
grep -E '^(✔|✖) (R[GUA]|IV)-|^(RG|IV)-' "$X/tudo"; echo "BASE=${BASE:-r91} FUNC=${FUNC:-a da base}${ANTES:+ ANTES (sem os registros)}: $(grep -E '^✔ (R[GUA]|IV)-' "$X/tudo" | sort -u | wc -l) ok, $(grep -cE '^✖ ' "$X/tudo") falhas"; ! grep -q '^✖' "$X/tudo" && grep -q '^✔' "$X/tudo"

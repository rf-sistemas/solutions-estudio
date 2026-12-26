#!/bin/bash
# bash protocolo/joana-integral/v183/testes/rodar.sh   (Node 22+, PostgreSQL 16, git com acesso ao repositório). Tudo local e descartável.
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e
r() { node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$2" "$AQ/$1.test.mjs" > "$X/$3.saida" 2>&1; }
# partes independentes ao mesmo tempo (cada teste cria o seu banco)
if [ -n "${FILTRO:-}" ]; then r encaminhar "$FILTRO" a & r banco "$FILTRO" b & r correcoes "$FILTRO" c & r contrato "$FILTRO" d & r vinculo "$FILTRO" o & r imagem "$FILTRO" r & else
r encaminhar '^EN-0[1-5]' a & r encaminhar '^EN-(0[6-9]|10)' b & r encaminhar '^EN-(1[1-9]|2[0-9])' c & r banco '^(SQ|DG)' d & r correcoes '^CR-0' e & r correcoes '^CR-1' f & r correcoes "^CR-2" g & r contrato "^CT-0[1-5]" h & r contrato "^CT-(0[6-9]|10)" i & r contrato "^CT-1[2-9]" j & r contrato "^CT-11" k & r contrato "^CT-2[01]" l & r contrato "^CT-2[2347]" m & r contrato "^CT-2[56]" n & r vinculo "^VL-" o & r contrato "^CT-(28|30)" p & r contrato "^CT-(29|3[123])" q & r imagem "^IM-0[1-4]" r & r imagem "^IM-0[5-7]" s & fi   # r5: CR-19..CR-24; r6: CT-*; r8: CT-20..CT-22; r9: CT-23..CT-27; r9.1: VL-01..VL-05; r9.2: CT-28..CT-33, SQ-07, VL-06; r9.3: IM-01..IM-07
for j in $(jobs -p); do wait "$j"; done
# r4: cada parte é cortada em separado; antes, uma falha numa parte escondia os resultados das seguintes
for s in "$X"/[a-s].saida; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done > "$X/tudo"; [ -n "${CRU:-}" ] && cat "$X"/*.saida
grep -vE '^ℹ|^\s*$' "$X/tudo" | grep -E "${LINHAS:-^(✔|✖|EN-|SQ-|DG-|CR-|CT-|Registro|Pedido|O filtro)}"; echo "total: $(grep -c '^✔' "$X/tudo") ok, $(grep -c '^✖' "$X/tudo") falhas"; ! grep -q '^✖' "$X/tudo"

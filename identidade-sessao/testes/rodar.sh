#!/bin/bash
# bash identidade-sessao/testes/rodar.sh [<clone do solutions-tests, opcional: compara com a A8 corrigida do D5 f6afb8d>]   PG16 + Node 22; bancada do ritmo (ad4908c).
set -uo pipefail; AQUI=$(cd "$(dirname "$0")" && pwd); G=$AQUI/../../guarda-simultaneidade/sql; TES=${1:-}
source "$AQUI/../../ritmo-central/testes/base.sh" > /dev/null
$PSQL -q -c "create database molde_sem template molde"; for f in pn05b pn10 e1_d3_fila; do ap molde "$G/$f.sql" || exit 1; done
export A8=$AQUI/../sql/a8_referencia.sql A8_D5=""
if [ -n "$TES" ]; then git -C "$TES" show f6afb8d:validacao/d5-painel-d6-2d9d78a-criterios/criterios/a8-corrigida.sql > "$X/a8_d5.sql" 2>/dev/null && A8_D5=$X/a8_d5.sql; chmod a+r "$X/a8_d5.sql" 2>/dev/null; fi
D8=e3ecde00509b9d621047d55a28051797be397b15 ANT=2ac9cda2189bc82e323cb4c9498de3b02193d39b   # A8 e casos do D8; PN-10 anterior
OFI=d67957a55df7c748b3a73888d9da4b7d0395b734 REF0=459e44eec9928e3475fc3a5c087a0ee34adbeb83   # A8 oficial (autoridade de aceite); referência anterior
for s in $D8 $ANT $OFI $REF0; do git -C "$REPO" cat-file -e $s 2>/dev/null || git -C "$REPO" fetch -q origin $s; done
git -C "$REPO" show $D8:testes-reais-hml/conferencias.sql > "$X/d8.sql"; git -C "$REPO" show $D8:testes-reais-hml/testes/casos.sql > "$X/d8casos.sql"; git -C "$REPO" show $ANT:guarda-simultaneidade/sql/pn10.sql > "$X/pn10_antes.sql"
git -C "$REPO" show $OFI:testes-reais-hml/conferencias.sql > "$X/d8oficial.sql"; git -C "$REPO" show $REF0:identidade-sessao/sql/a8_referencia.sql > "$X/a8_antes.sql"
export D8_SQL=$X/d8.sql D8_CASOS=$X/d8casos.sql D8_OFICIAL=$X/d8oficial.sql A8_ANTES=$X/a8_antes.sql PN10_ANTES=$X/pn10_antes.sql PN10=${PN10:-$G/pn10.sql} T
node --test --experimental-strip-types --no-warnings --test-reporter=spec "$AQUI/identidade.test.mjs" "$AQUI/alinhamento.test.mjs" "$AQUI/a8_referencia.test.mjs" 2>&1 | sed -E 's/ \([0-9.]+ms\)//' | grep -E '^(✔|✖)|^(IS|AL|AR)-|^ℹ (pass|fail)|Error|expected|actual'

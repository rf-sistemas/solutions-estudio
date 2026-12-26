#!/bin/bash
# Os testes da PRÓPRIA nativa (banco e conversa, da base escolhida) com o retorno instalado. BASE=r91|r92 MODO=ligado|desligado|sem   ("sem" = a mesma bancada sem o retorno, para comparar)
export PORTA=${PORTA:-55951}; source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; T183=$BASEV/testes
if [ "${MODO:=ligado}" != sem ]; then $PSQL -q -c "alter database jn183 rename to jn183_sem" -c "create database jn183 template rn"
  [ "$MODO" = ligado ] && $PSQL -d jn183 -q -c "update joana_memoria.config set valor = 'true' where chave = 'retorno_nativo'; update joana_memoria.config set valor = '0' where chave = 'retorno_desde'"; fi
r() { node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$2" "$T183/$1.test.mjs" > "$X/$3.saida" 2>&1; }
r encaminhar '^EN-0[1-5]' a & r encaminhar '^EN-(0[6-9]|10)' b & r encaminhar '^EN-(1[1-9]|2[0-9])' c & r banco '^(SQ|DG)' d & wait
r correcoes '^CR-0' e & r correcoes '^CR-1' f & r correcoes '^CR-2' g & r vinculo '^VL-' o & wait
r contrato '^CT-0' h & r contrato '^CT-1' i & r contrato '^CT-2[0-3]' j & r contrato '^CT-(2[4-9]|3)' k & wait
for s in "$X"/[a-o].saida; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done > "$X/tudo"; [ -n "${CRU:-}" ] && cat "$X"/[a-o].saida
grep '^✖' "$X/tudo" | sort -u; echo "BASE=${BASE:-r91} MODO=$MODO: $(grep '^✔' "$X/tudo" | sort -u | wc -l) ok, $(grep '^✖' "$X/tudo" | sort -u | wc -l) diferenças"

#!/bin/bash
# Os testes do próprio D1 (v1.8.3: r5, ou r4 com NATIVA_V=r4) sobre o banco com a peça.  MODO=ligado: função com o encaixe e delegação ligada, sem delegação assinada · MODO=desligado: função do D1 como está
export PORTA=${PORTA:-55822}; source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e
[ "$MODO" = ligado ] && O=jd_on || { O=jd_off; unset FUNCAO; }
$PSQL -q -c "alter database jn183 rename to jn183_original" -c "create database jn183 template $O"
[ "$MODO" = ligado ] && { sed -i 's/criarEncaminhador({ rpc, emitir })/criarEncaminhador({ rpc, emitir, janelas: criarJanelas({ rpc }) })/' "$A183"; echo 'const { criarJanelas } = await import(process.env.FUNCAO + "janelas.mjs");' >> "$A183"; }
r() { node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$2" "$T183/$1.test.mjs" > "$X/$3.saida" 2>&1; }
r encaminhar '^EN-0[1-5]' a & r encaminhar '^EN-(0[6-9]|10)' b & r encaminhar '^EN-(1[1-9]|2[0-9])' c & r banco '^(SQ|DG)' d & r correcoes '^CR-0' e & r correcoes '^CR-1' f & { [ $NATIVA_V = r4 ] || r correcoes '^CR-2' j; } & { [ $NATIVA_V = r4 ] || r r5 . k; } & r r4 . g & r r3 . h & r intencao . i &
for j in $(jobs -p); do wait "$j"; done
for s in "$X"/[a-k].saida; do [ -n "${CRU:-}" ] && cat "$s" >&2; sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done > "$X/tudo"
# Esperadas, não são defeito: SQ-01 e DG-02 comparam com um banco SEM esta peça; EN-13 espera que "abra a janela do D1" seja recusado, e com a delegação ligada é atendido.
E='^✖ (SQ-01|DG-02'; [ "$MODO" = ligado ] && E="$E|EN-13"; E="$E) "
grep '^✖' "$X/tudo" | sed -E "s/$E/(esperada) &/"; f=$(grep '^✖' "$X/tudo" | grep -cvE "$E"); echo "regressão do D1, peça ${MODO:-desligado}: $(grep -c '^✔' "$X/tudo") ok, $(grep '^✖' "$X/tudo" | grep -cE "$E") diferenças esperadas, $f falhas"; [ "$f" = 0 ]

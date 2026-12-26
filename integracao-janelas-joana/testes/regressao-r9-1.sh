#!/bin/bash
# D1 · os testes da própria Joana nativa r9.1 (919bde4) sobre o banco com a peça do D4. Uso: JJD=<saída de preparar.sh> MODO=ligado|desligado bash regressao-r9-1.sh
#   ligado: função r9.1 com o encaixe (nativa-r9-1.patch) e delegação ligada, sem delegação assinada · desligado: função r9.1 como está, banco com a peça instalada e desligada
export PORTA=${PORTA:-55922} NATIVA_V=r9-1; source "$JJD/testes/base.sh"; set +e
[ "$MODO" = ligado ] && O=jd_on || { O=jd_off; unset FUNCAO; }
$PSQL -q -c "alter database jn183 rename to jn183_original" -c "create database jn183 template $O"
[ "$MODO" = ligado ] && { sed -i 's/criarEncaminhador({ rpc, emitir })/criarEncaminhador({ rpc, emitir, janelas: criarJanelas({ rpc }) })/' "$A183"; grep -q "janelas: criarJanelas" "$A183" || { echo "PARAR: apoio183 da r9.1 não tem o ponto do encaixe"; exit 3; }; echo 'const { criarJanelas } = await import(process.env.FUNCAO + "janelas.mjs");' >> "$A183"; }
r() { node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$2" "$T183/$1.test.mjs" > "$X/$3.saida" 2>&1; }
r encaminhar '^EN-0[1-5]' a & r encaminhar '^EN-(0[6-9]|10)' b & r encaminhar '^EN-(1[1-9]|2[0-9])' c & r banco '^(SQ|DG)' d & wait
r correcoes '^CR-0' e & r correcoes '^CR-1' f & r correcoes '^CR-2' g & wait
r contrato '^CT-0[1-5]' h & r contrato '^CT-(0[6-9]|10)' i & r contrato '^CT-1[2-9]' j & r contrato '^CT-11' k & wait
r contrato '^CT-2[01]' l & r contrato '^CT-2[2347]' m & r contrato '^CT-2[56]' n & r vinculo '^VL-' o & wait
n=0; for u in intencao r3 r4 r5 r6 r7 r8 r9 regressao-v18 regressao-v182; do r $u . "u-$u" & n=$((n+1)); [ $((n%4)) = 0 ] && wait; done; wait   # unidades: arquivos independentes, quatro por vez
[ -n "${SAIDA:-}" ] && { mkdir -p "$SAIDA"; cp "$X"/*.saida "$SAIDA"/; }   # saídas cruas, antes de a bancada apagar a pasta
for s in "$X"/*.saida; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done > "$X/tudo"
# Esperadas (as mesmas do D4 na r5): SQ-01 e DG-02 comparam com um banco SEM a peça; EN-13 espera recusar "abra a janela do D1", que com a delegação ligada é atendido
E='^✖ (SQ-01|DG-02'; [ "$MODO" = ligado ] && E="$E|EN-13"; E="$E) "
grep '^✖' "$X/tudo" | sort -u | sed -E "s/$E/(esperada) &/"; f=$(grep '^✖' "$X/tudo" | sort -u | grep -cvE "$E")
echo "regressão da r9.1, peça ${MODO:-desligado}: $(grep '^✔' "$X/tudo" | sort -u | wc -l) ok, $(grep '^✖' "$X/tudo" | sort -u | grep -cE "$E") diferenças esperadas, $f falhas"; [ "$f" = 0 ]

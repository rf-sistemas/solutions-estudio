#!/bin/bash
# D7 · laboratório dos adaptadores: PG16 descartável (só socket local) com o conjunto D1+D4 JÁ PRONTO (coordenacao-d4/testes/conjunto/base.sh,
# sem alteração), mais o despertar da Joana que está no HML e o cadastro gerado aqui. Rede só em 127.0.0.1. DENO=caminho do deno 2.1+.
export DENO=${DENO:-$(command -v deno || true)}; [ -x "$DENO" ] || { echo "falta o Deno (npm i deno@2.1.4 serve): DENO=/caminho/deno"; exit 2; }
export PORTA=${PORTA:-56171} D7=adaptadores-d4-d8
source "$(dirname "${BASH_SOURCE[0]}")/../../coordenacao-d4/testes/conjunto/base.sh"
SV=3ff0307; git cat-file -e $SV^{commit} 2>/dev/null || git fetch -q origin claude/d1-despertar-joana; SE=$(git rev-parse e085645)
git archive $SV supabase/prova | tar -x -C "$Q"; git archive $SE protocolo/despertar-joana/sql | tar -x -C "$Q"; git archive b53edd6 registro-agentes custodia | tar -x -C "$Q"; chmod -R a+rX "$Q"
# peças onde os adaptadores entram, cada uma na versão em uso: ponte e custódia do main; pts-hml v2.13 (a do HML)
export D7_CODIGO=$TMP/codigo D7_EDGE=$TMP/edge D7_SAIDA=$TMP/saida; mkdir -p "$D7_CODIGO" "$D7_EDGE" "$D7_SAIDA"
git archive origin/main ponte custodia .github atividade.html credencial.html docs/acionamento | tar -x -C "$D7_CODIGO"; git archive 916b55f supabase/functions custodia | tar -x -C "$D7_EDGE"
python3 $D7/propostas/aplicar.py "$D7_CODIGO" ponte janela tela credencial >/dev/null && python3 $D7/propostas/aplicar.py "$D7_EDGE" edge janela conector-modulos >/dev/null || exit 1
cp $D7/cliente/central.mjs "$D7_CODIGO/ponte/v2/"; cp $D7/rotina/d4-d8-rotina.md "$D7_CODIGO/docs/acionamento/"
node $D7/cadastro/gerar.mjs "$Q/registro-agentes" custodia/chaves-ordens.json "$D7_SAIDA" >/dev/null || exit 1; chmod -R a+rX "$TMP/saida"
export DENO_DIR=${DENO_DIR:-/tmp/deno-d7}; (cd "$D7_EDGE/supabase/functions/pts-hml" && NO_COLOR=1 "$DENO" check index.ts >"$TMP/check" 2>&1) || { cat "$TMP/check"; exit 1; }
$PSQL -q -c "create database d7antes template junto"; ap d7antes "$Q/supabase/prova/prova_eventos_v02.sql" "$Q/protocolo/despertar-joana/sql/despertar_joana_v03.sql"
grep -q 'D7: dia inteiro' acionamento-d4/sql/d4_acionamento.sql || ap d7antes $D7/operacao/dia_inteiro.sql   # do 71467be em diante a regra já vem no arquivo do D4
$PSQL -q -c "create database d7base template d7antes"; ap d7base "$D7_SAIDA/cadastro.sql"

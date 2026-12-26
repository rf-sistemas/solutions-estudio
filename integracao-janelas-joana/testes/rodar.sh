#!/bin/bash
# D1 · integração das janelas autônomas e da delegação permanente da Joana (TSK-20261217-G1EB1T). Laboratório, PG16 descartável, nada alcança o real.
# Uso: DENO=<deno 2.9> bash integracao-janelas-joana/testes/rodar.sh [saida]      PARTES="painel d4 tela d7 regressao" escolhe as partes. Cerca de 8 min, 4 processadores.
#   JJ_FUNCAO / JJ_FUNCAO_ANTES: pts-hml real da v2.14-d3 com e sem as propostas (montar.sh do solutions-tests, privado). Sem elas, painel na 8712f73 e rota na 8c5430d
# painel: JR-13 a 18, rota real em Deno (F-1) e preflight de ida e volta · d4: a bancada inteira do D4 com a nativa r9.1 + encaixe · tela: os 48 testes do D7
# d7: instalação e volta do pacote D7 com o 4c13164, só banco · regressao: a suíte da r9.1 com a peça desligada e ligada
set -uo pipefail; AQ=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); RG=$(git -C "$AQ" rev-parse --show-toplevel); S=$(realpath -m "${1:-$(mktemp -d)}"); mkdir -p "$S"
export DENO=${DENO:-$(command -v deno)} DENO_DIR=${DENO_DIR:-/tmp/deno-cache}; [ -x "$DENO" ] || { echo "falta o Deno: DENO=/caminho/deno"; exit 2; }
P=" ${PARTES:-painel d4 tela d7 regressao} "; tem() { [[ $P == *" $1 "* ]]; }
JJD=$(bash "$AQ/preparar.sh") || exit 1; [[ $JJD == /tmp/tmp.*/janelas-delegadas-d4 && -d $JJD ]] || { echo "PARAR: bancada fora do esperado: '$JJD'"; exit 1; }; export JJD   # a pasta temporária fica; nada é apagado por caminho calculado
{ echo "base do ramo: $(git -C "$RG" merge-base HEAD origin/main); o conteúdo testado é o do SHA256SUMS"; node -v; "$DENO" --version | head -1; echo "função: ${JJ_FUNCAO:-pública (painel 8712f73, rota 8c5430d); a v2.14-d3 é privada e não foi usada}"; } > "$S/ambiente.txt"
jj() { (cd "$JJD/testes" && PORTA=$1 NATIVA_V=r9-1 bash -c "source ./base.sh; set +e; node --test --experimental-strip-types --no-warnings --test-reporter=spec $3") > "$S/$2.txt" 2>&1; }
if tem painel; then
  C=$(mktemp -d); git -C "$RG" archive 8c5430d supabase/functions/pts-hml | tar -x -C "$C"; "$DENO" cache "$C/supabase/functions/pts-hml/index.ts" > /dev/null 2>&1   # só as bibliotecas; o teste roda sem rede
  jj 56001 jr janelas-r9-1.test.mjs & jj 56002 rota-real rota-real.test.mjs & PORTA=56003 bash "$AQ/preflight.sh" > "$S/preflight.txt" 2>&1 & wait; fi
vez() { (cd "$JJD/.." && VEZ=$1 NATIVA_V=r9-1 PORTA=5601$1 bash janelas-delegadas-d4/testes/rodar.sh) > "$S/d4-$1.txt" 2>&1; }
if tem d4; then vez 1 & vez 2 & wait; vez 3; fi
if tem tela; then (cd "$RG" && PORTA=56020 bash testes/assinatura-delegacao/rodar.sh) > "$S/d7-tela.txt" 2>&1 & fi
if tem d7; then (cd "$RG" && D7_SO_BANCO=1 bash adaptadores-d4-d8/testes/sobre.sh delegadas.sh) > "$S/d7-banco.txt" 2>&1 & fi; wait
if tem regressao; then for M in desligado ligado; do MODO=$M PORTA=5604$([ $M = ligado ] && echo 1 || echo 0) bash "$AQ/regressao-r9-1.sh" > "$S/regressao-r9-1-$M.txt" 2>&1 & done; wait; fi
f=0; for t in "$S"/{jr,rota-real,preflight,d4-1,d4-2,d4-3,d7-tela,d7-banco,regressao-r9-1-desligado,regressao-r9-1-ligado}.txt; do [ -f "$t" ] || continue; sed -i -E 's/ \([0-9.]+ms\)$//; /^ℹ duration_ms/d' "$t"; n=$(basename "$t" .txt)
  case $n in regressao*) if grep -q ', 0 falhas$' "$t"; then r=0; else r=1; fi; tail -1 "$t";; *) r=$(grep -c '^✖' "$t"); o=$(grep -c '^✔' "$t"); [ "$o" -gt 0 ] || r=1; echo "$n: $o ok, $r falhas";; esac; [ "$r" = 0 ] || f=1; done
echo "saídas em $S"; exit $f

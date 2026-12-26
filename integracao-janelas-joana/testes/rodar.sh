#!/bin/bash
# D1 · integração das janelas autônomas e da delegação permanente da Joana (TSK-20261217-G1EB1T). Laboratório, PG16 descartável, nada alcança o real.
# Uso: bash integracao-janelas-joana/testes/rodar.sh [saida]
#   JJ_FUNCAO / JJ_FUNCAO_ANTES: pts-hml real da v2.14-d3(.1)-m1 com e sem as propostas (montar.sh do solutions-tests). Sem elas, o painel é conferido na 8712f73 como o D4 fez
# Roda: (1) a bancada inteira do D4 com a Joana nativa r7 + encaixe; (2) JR-13 e JR-14 (r7); (3) a tela do D7 (48 testes); (4) a regressão da r7 com a peça desligada e ligada
set -uo pipefail; AQ=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); RG=$(git -C "$AQ" rev-parse --show-toplevel); S=${1:-$(mktemp -d)}; mkdir -p "$S"; f=0
JJD=$(bash "$AQ/preparar.sh") || exit 1; echo "bancada montada em $JJD" > "$S/ambiente.txt"; { git -C "$RG" rev-parse HEAD; node -v; echo "JJ_FUNCAO=${JJ_FUNCAO:-(8712f73, como o D4)}"; } >> "$S/ambiente.txt"
(cd "$JJD/.." && NATIVA_V=r7 PORTA=55950 bash janelas-delegadas-d4/testes/rodar.sh) > "$S/d4-r7.txt" 2>&1 || f=1; echo "D4 na r7: $(tail -1 "$S/d4-r7.txt")"
(cd "$JJD/testes" && PORTA=55951 NATIVA_V=r7 bash -c 'source ./base.sh; set +e; node --test --experimental-strip-types --no-warnings --test-reporter=spec janelas-r7.test.mjs') > "$S/jr-r7.txt" 2>&1 || f=1; echo "JR na r7: $(grep -c '^✔' "$S/jr-r7.txt") ok, $(grep -c '^✖' "$S/jr-r7.txt") falhas"
(cd "$RG" && bash testes/assinatura-delegacao/rodar.sh) > "$S/d7-tela.txt" 2>&1 || f=1; echo "tela do D7: $(tail -1 "$S/d7-tela.txt")"
for M in desligado ligado; do JJD=$JJD MODO=$M PORTA=5596$([ $M = ligado ] && echo 1 || echo 0) bash "$AQ/regressao-r7.sh" > "$S/regressao-r7-$M.txt" 2>&1 || f=1; echo "$(tail -1 "$S/regressao-r7-$M.txt")"; done
rm -rf "$(dirname "$JJD")"; echo "saídas em $S"; exit $f

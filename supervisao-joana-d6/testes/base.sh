#!/bin/bash
# LABORATÓRIO (PG16 descartável, só socket local; nada alcança o real). Usa a bancada do D2 pelo SHA (87ce8d0), que já junta Central, PTS, canal do D3, janelas do D4, retorno e missão do D1.
# Bancos: s_v24 (como o HML, sem o D2) e s_d2 (com o D2 instalado), os dois com a supervisão instalada e desligada; d2_antes e d2 = os mesmos sem ela.
# SOLUTIONS_TESTS=<clone de rf-sistemas/solutions-tests>. HML_SQL=<arquivo privado> aplica por cima as funções lidas do HML (nunca entra neste repositório, que é público).
AQS=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); SUP=$(cd "$AQS/.." && pwd); RGS=$(git -C "$AQS" rev-parse --show-toplevel); SHA_D2=87ce8d0
git -C "$RGS" cat-file -e $SHA_D2^{commit} 2>/dev/null || { echo "FALTA o commit $SHA_D2: git fetch origin (todos os ramos, histórico inteiro)"; exit 1; }
export SOLUTIONS_TESTS=${SOLUTIONS_TESTS:-$(dirname "$RGS")/solutions-tests}; BS=$(mktemp -d); chmod 755 "$BS"; git -C "$RGS" worktree add -q --detach "$BS/d2" $SHA_D2 || exit 1
source "$BS/d2/integracao-d2/testes/base.sh"
limpar_sup() { parar_pg; rm -rf "$T" "$X" "$RC" "$BX"; for w in "$WT" "$BD/jr" "$BS/d2"; do git -C "$RGS" worktree remove --force "$w" 2>/dev/null; done; rm -rf "$BD" "$BS"; }; trap limpar_sup EXIT
FD2=${FUNCAO_D2#file://}; F24=${FUNCAO_V24#file://}; for p in "$FD2:$BD/fs" "$F24:$BD/fs24"; do node "$SUP/funcao/encaixar.mjs" "${p%%:*}" "${p##*:}" > /dev/null || exit 1; done
for f in "$SUP"/sql/*.sql; do cp "$f" "$X/sup_$(basename "$f")"; done; [ -n "${HML_SQL:-}" ] && cp "$HML_SQL" "$X/hml.sql"; chmod -R a+rX "$X" "$BD"
for m in d2_antes:s_v24 d2:s_d2; do $PSQL -q -c "create database ${m##*:} template ${m%%:*}"; [ -n "${HML_SQL:-}" ] && { ap2 ${m##*:} "$X/hml.sql"; [ $m = d2_antes:s_v24 ] && $PSQL -d s_v24 -q -v ON_ERROR_STOP=1 -f "$SOLUTIONS_TESTS/$MA/limite-ciclo/limite-individual.sql"; }; ap2 ${m##*:} "$X/sup_supervisao.sql"; done
export AQS SUP BD X AD2="$BS/d2/integracao-d2/testes" FUNCAO_S="file://$BD/fs/" FUNCAO_S24="file://$BD/fs24/"; export FUNCAO=$FUNCAO_S FUNCAO_RN=$FUNCAO_S

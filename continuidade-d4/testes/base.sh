#!/bin/bash
# LABORATÓRIO (PG16 descartável, socket local; nada alcança o real). Bancada do D1 (50e3cd6: Central, PTS, canal do Estúdio, nativa, retorno e registros reais) + memória de longo prazo real (824ca80, v1.7 a v1.8.1) + continuidade.
# Função sob teste: a PUBLICADA no HML (joana-integral-tst v21), guardada em evidencias/funcao-v21 e encaixada aqui. Deixa: cj0 (sem a peça), cj_off (instalada, desligada), cj (ligada)
CQ=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); export CD=$(cd "$CQ/.." && pwd); CR=$(git -C "$CQ" rev-parse --show-toplevel); D1S=50e3cd6; MEM=824ca80ae7a6edfecc4d3edd79648b77dbb149cc
git -C "$CR" cat-file -e $D1S 2>/dev/null || git -C "$CR" fetch -q origin claude/d1-registros-reais-r1-r2; git -C "$CR" cat-file -e $MEM 2>/dev/null || git -C "$CR" fetch -q origin $MEM
WTB=$(mktemp -d)/wt; git -C "$CR" worktree add -q --detach "$WTB" $D1S || exit 1
export PORTA=${PORTA:-56011}; source "$WTB/protocolo/joana-integral/registros-reais/testes/base.sh"
trap 'parar_pg; git -C "$CR" worktree remove --force "$WTB"; rm -rf "$T" "$X" "$RC" "$BX" "$RX"' EXIT
$PSQL -q -c "create database cj0 template rr"
for f in v17/joana_integral_v1_7_continuidade.sql v18/joana_integral_v1_8_busca.sql v18/joana_integral_v1_8_1_ajustes.sql; do git -C "$CR" show $MEM:protocolo/joana-integral/$f > "$X/m.sql"; ap2 cj0 "$X/m.sql"; done
mkdir "$X/cont"; cp "$CD"/sql/*.sql "$X/cont/"; [ -n "${SQLC:-}" ] && cp "$SQLC" "$X/cont/continuidade.sql"; chmod -R a+rX "$X/cont"
$PSQL -q -c "create database cj_off template cj0"; $PSQL -1 -d cj_off -q -v ON_ERROR_STOP=1 -f "$X/cont/continuidade.sql" > /dev/null || { echo "FALHA: continuidade.sql"; exit 1; }
$PSQL -q -c "create database cj template cj_off"; $PSQL -d cj -q -f "$X/cont/ligar.sql"
node "$CD/funcao/encaixar.mjs" "$CD/evidencias/funcao-v21" "$BX/f-cont" > /dev/null || exit 1; [ -n "${MODC:-}" ] && cp "$MODC" "$BX/f-cont/continuidade.mjs"
export FUNCAO=file://$BX/f-cont/ CQ

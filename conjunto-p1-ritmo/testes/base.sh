#!/bin/bash
# PG16 DESCARTÁVEL. A bancada é a do ritmo (ad4908c), lida do git por SHA, com a P-1 (96d00c1) antes do ritmo.
# Deixa: antes = P-1 + ritmo (o conjunto que o D5 testou); cj = antes + conjunto.sql; p1so = só a P-1.
RAIZ_CJ=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd); CJ=${CJ:-$RAIZ_CJ/conjunto-p1-ritmo/sql}; Y=$(mktemp -d); chmod 755 "$Y"
SR=ad4908c003d409a78edf23fbdbbb85512c9292c9; SP=96d00c1ff6df266cd3ec609f3b97697b83bce1e4; SO=d4497e6deb9e4ac029194571d6ea57a30098b394
for s in $SR $SP $SO; do git -C "$RAIZ_CJ" cat-file -e $s 2>/dev/null || git -C "$RAIZ_CJ" fetch -q origin $s; done
git -C "$RAIZ_CJ" archive $SR ritmo-central | tar -x -C "$Y"; git -C "$RAIZ_CJ" archive $SP protocolo/conclusao-p1/sql | tar -x -C "$Y"; git -C "$RAIZ_CJ" archive $SO operacional-joana | tar -x -C "$Y"
sed -i "s|^REPO=[^;]*;|REPO=$RAIZ_CJ;|; s|\$REPO/ritmo-central/sql|$Y/ritmo-central/sql|" "$Y/ritmo-central/testes/base.sh"
source "$Y/ritmo-central/testes/base.sh"
trap 'parar_pg; rm -rf "$T" "$X" "$Y"' EXIT
P1=$Y/protocolo/conclusao-p1/sql/p1_conclusao_guarda.sql
$PSQL -q -c "create database p1so template molde"; ap p1so "$P1"
$PSQL -q -c "create database antes template p1so"; ap antes "$RITMO/ritmo.sql"
export CJ P1 Y RAIZ_CJ

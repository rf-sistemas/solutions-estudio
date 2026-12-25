#!/bin/bash
# PG16 DESCARTÁVEL. A bancada é a do conjunto do D1 (2b9e43f: P-1 + ritmo + correções, com central.ts, S20, guardas e canal direto reais), lida do git por SHA.
# Acrescenta a pts_central_leitura real (e68da73) e o leitor do conector (v31, 2e536f5). Deixa: hoje = o HML de 25/12, com a divergência; lr = hoje + a correção; semritmo.
RAIZ_LR=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd); LR=${LR:-$RAIZ_LR/leitura-ritmo-d4/sql}; Z=$(mktemp -d); chmod 755 "$Z"
SJ=2b9e43f0e6f1cfb4379ba0b6dbebc5551b2c1dd8 SL=e68da73 SV=2e536f5f5c241eebc4f4a32f084cb7268f016559
for s in $SJ $SL $SV; do git -C "$RAIZ_LR" cat-file -e $s^{commit} 2>/dev/null || git -C "$RAIZ_LR" fetch -q origin $s; done
git -C "$RAIZ_LR" archive $SJ conjunto-p1-ritmo | tar -x -C "$Z"; git -C "$RAIZ_LR" archive $SV protocolo/joana-integral/v18/mcp-estudio-v31 | tar -x -C "$Z"; git -C "$RAIZ_LR" show $SL:supabase/pts_hml_v15_leitura_mcp.sql > "$Z/leitura.sql"; cp -r "$LR" "$Z/lr"; chmod -R a+rX "$Z"
sed -i "s|^RAIZ_CJ=[^;]*;|RAIZ_CJ=$RAIZ_LR;|; s|\$RAIZ_CJ/conjunto-p1-ritmo/sql|$Z/conjunto-p1-ritmo/sql|" "$Z/conjunto-p1-ritmo/testes/base.sh"
source "$Z/conjunto-p1-ritmo/testes/base.sh"; LR=$Z/lr
trap 'parar_pg; rm -rf "$T" "$X" "$Y" "$Z"' EXIT
$PSQL -q -c "create database semritmo template p1so"; ap semritmo "$Z/leitura.sql"
$PSQL -q -c "create database hoje template antes"; ap hoje "$CJ/conjunto.sql"; ap hoje "$Z/leitura.sql"
$PSQL -q -c "create database lr template hoje"; ap lr "$LR/leitura_ritmo.sql"
export LR Z

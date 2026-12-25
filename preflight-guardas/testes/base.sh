#!/bin/bash
# Banco DESCARTÁVEL (PG16; PGBIN=<pasta bin> para o 17). Bancada do ritmo (ad4908c), lida do git por SHA; peças por extrair.sh, com sha256 conferido. Nada real, sem rede além do git.
# Deixa: s0 = Central + S20 + despertar do D3; s1 = s0 + P-1; s2 = + ritmo; s3 = + conjunto; s4 = s3 + SQL da v31; s5 = s4 + C-8 inerte; e <base>g = a base com as três guardas.
PF=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd); RAIZ_PF=$(git -C "$PF" rev-parse --show-toplevel); Y=$(mktemp -d); chmod 755 "$Y"
bash "$PF/extrair.sh" "$Y/pecas" || exit 1; chmod -R a+rX "$Y/pecas"; export PECAS=$Y/pecas PF
RT=ad4908c003d409a78edf23fbdbbb85512c9292c9 PA=1e59dead4cf43e7c570123eabe70b77df4c5ce6c
for s in $RT $PA; do git -C "$RAIZ_PF" cat-file -e $s 2>/dev/null || git -C "$RAIZ_PF" fetch -q origin $s; done
git -C "$RAIZ_PF" archive $RT ritmo-central | tar -x -C "$Y"; git -C "$RAIZ_PF" show $PA:painel-operacional/testes/prazo-agente-hml.sql > "$Y/prazo-agente-hml.sql"; chmod a+r "$Y/prazo-agente-hml.sql"; export PRAZO_HML=$Y/prazo-agente-hml.sql
sed -i "s|^REPO=[^;]*;|REPO=$RAIZ_PF;|; s|\$REPO/ritmo-central/sql|$Y/ritmo-central/sql|" "$Y/ritmo-central/testes/base.sh"
source "$Y/ritmo-central/testes/base.sh" > /dev/null; trap 'parar_pg; rm -rf "$T" "$X" "$Y"' EXIT
echo 'export { deleg, passkey };' >> "$X/apoio.mjs"
clona() { $PSQL -q -c "create database $1 template $2"; }
clona s0 molde; clona s1 s0; ap s1 "$PECAS/lote1/1_p1_conclusao_guarda.sql"; clona s2 s1; ap s2 "$PECAS/lote1/2_ritmo.sql"; clona s3 s2; ap s3 "$PECAS/lote1/3_conjunto.sql"
clona s4 s3; ap s4 "$FONTE/supabase/pts_hml_v15_leitura_mcp.sql"; for f in 1_operacao 2_validade 3_correcao; do ap s4 "$PECAS/v31/$f.sql"; done; clona s5 s4; ap s5 "$PECAS/c8/c8_conciliacao.sql"
for b in s0 s3 s5; do clona ${b}g $b; for f in "$PECAS"/ida/*.sql; do ap ${b}g "$f"; done; done

#!/bin/bash
# Laboratório da P-1: PG16 DESCARTÁVEL do D4 (só socket local): v5.10 + JANELA/2 + S20 + canal Ed25519 do D3 + coordenação + eventos v0.3 + continuação.
# p1_antes = sem a guarda (o defeito de hoje); p1 = com ela; p1_pil03 = com ela, a continuação e o aviso imediato (PIL-03). Nunca aponta para o banco real.
export PORTA=${PORTA:-56141}; cd "$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --show-toplevel)"; P1=protocolo/conclusao-p1
PIL03=dad5045b518e1e98e59c8e91f7560da236c8bb27; git cat-file -e $PIL03^{commit} 2>/dev/null || git fetch -q origin entrega/ord-20261223-934rcjg7   # PIL-03 v1.1
source protocolo/continuacao-eventos/testes/base.sh
cp "${P1_SQL:-$P1/sql/p1_conclusao_guarda.sql}" "$TMP/p1.sql"; git show $PIL03:aviso-imediato/sql/aviso_imediato.sql > "$TMP/pil03.sql"; chmod a+r "$TMP"/*.sql; export P1_SQL=$TMP/p1.sql
$PSQL -q -c "create database p1_antes template codef"; $PSQL -q -c "create database p1 template p1_antes"; ap p1 "$TMP/p1.sql"
$PSQL -q -c "create database p1_pil03 template ev"; ap p1_pil03 "$TMP/pil03.sql" "$TMP/p1.sql"
export P1_SINAIS="select count(*) from prova_eventos.dev_fila"

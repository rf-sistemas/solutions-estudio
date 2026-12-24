#!/bin/bash
# Laboratório da continuação por eventos: PG16 DESCARTÁVEL do D4 (coordenacao-d4/testes/base.sh, só socket local) + eventos v0.2 e despertar
# v0.3 (os que estão no HML, extraídos do git) + este SQL. Bancos: ev_antes (sem este SQL) e ev (com ele, desligado). Nunca aponta para o real.
export PORTA=${PORTA:-55841}
CE=protocolo/continuacao-eventos; cd "$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --show-toplevel)"
V02=3ff0307; V03=e085645aade95c904f573e3e745fecafbda7ba8b
git cat-file -e $V02^{commit} 2>/dev/null || git fetch -q origin claude/d1-eventos-estudio; git cat-file -e $V03^{commit} 2>/dev/null || git fetch -q origin $V03
source coordenacao-d4/testes/base.sh
git show $V02:supabase/prova/prova_eventos_v02.sql > "$TMP/v02.sql"; git show $V03:protocolo/despertar-joana/sql/despertar_joana_v03.sql > "$TMP/v03.sql"
cat > "$TMP/net.sql" <<'S'
create table net.fila (id bigserial primary key, url text, body jsonb);   -- pg_net vira uma tabela: nada sai da máquina
create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as $$ insert into net.fila (url, body) values (url, body) returning id $$;
S
C8=04cb4fb263fd772367bbe3da64041c74bc1be20a; git cat-file -e $C8^{commit} 2>/dev/null || git fetch -q origin $C8
git show $C8:protocolo/c8-conciliacao/sql/conferir_antes.sql > "$TMP/c8_conferir.sql"; export CE_TMP=$TMP
chmod a+r "$TMP"/*.sql
$PSQL -q -c "create database ev_antes template codef"; ap ev_antes "$TMP/net.sql" "$TMP/v02.sql" "$TMP/v03.sql"
$PSQL -q -c "create database ev template ev_antes"; ap ev "${CE_SQL:-$CE/sql/continuacao_eventos.sql}"
export CO_BASE=ev

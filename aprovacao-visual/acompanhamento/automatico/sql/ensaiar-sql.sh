#!/usr/bin/env bash
# Ensaia em Postgres 16 DESCARTÁVEL: o SQL real do B9 do D1 (central_avisos, ramo claude/d1-mcp-avisos) com a proposta do D6
# + pts_hml.acompanhamento_registrar, alimentado pelo ciclo real (fixture fictícia deslocada para agora). Nunca toca o banco real.
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd)
PGBIN=${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)}
TMP=$(mktemp -d /tmp/pg-acomp.XXXXXX); PORTA=${PORTA:-55441}
CORRER() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi; }
fim() { CORRER "$PGBIN/pg_ctl -D $TMP/dados -m immediate stop" >/dev/null 2>&1 || true; case "$TMP" in /tmp/pg-acomp.*) rm -rf -- "$TMP" ;; esac; }
trap fim EXIT
chown postgres "$TMP" 2>/dev/null || true
CORRER "$PGBIN/initdb -D $TMP/dados -A trust -U postgres >/dev/null"
CORRER "$PGBIN/pg_ctl -D $TMP/dados -o '-p $PORTA -k $TMP -c listen_addresses=' -l $TMP/log -w start >/dev/null"
export PGOPTIONS="-c client_min_messages=warning"
PSQL="psql -h $TMP -p $PORTA -U postgres -d postgres -v ON_ERROR_STOP=1 -q"
# o mínimo do esquema real que o SQL usa (mesmas colunas e a chave ÚNICA de pts_hml.alertas)
$PSQL <<'SQL'
create role anon; create role authenticated; create role service_role;
create schema pts_hml; grant usage on schema pts_hml to anon, authenticated, service_role;
create table pts_hml.alertas (id bigserial primary key, chave text unique, tipo text, agente text, ordem bigint, caixa bigint, detalhe text, em timestamptz default now());
create table pts_hml.ordens (id bigserial primary key, codigo text unique, ordem_id text);
create table pts_hml.decisoes (id bigserial primary key, decidido_em timestamptz);
insert into pts_hml.ordens (codigo, ordem_id) values ('ORD-20261221-AAAAAAAA', 'ORD-20261221-AAAAAAAA');
insert into pts_hml.alertas (chave, tipo, agente, ordem, detalhe) values ('impedida:1:x:0', 'ordem_impedida', 'dev1-claude', 1, 'texto livre antigo');
SQL
$PSQL -f "$AQUI/proposta-d1-avisos-acompanhamento.sql"
$PSQL -f "$AQUI/acompanhamento-alertas.sql"
LOTE=$(node "$AQUI/../teste/gerar-lote.cjs")
$PSQL -c "alter database postgres set t.lote = \$\$${LOTE}\$\$;"
$PSQL -f "$AQUI/teste-sql.sql"

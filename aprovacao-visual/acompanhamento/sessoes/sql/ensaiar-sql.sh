#!/usr/bin/env bash
# Ensaia o SQL proposto em Postgres 16 DESCARTÁVEL (pasta temporária, porta local, apagado no fim). Nunca toca o banco real.
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd)
PGBIN=${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)}
TMP=$(mktemp -d); PORTA=${PORTA:-55439}
trap 'su postgres -s /bin/bash -c "$PGBIN/pg_ctl -D $TMP/dados -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
chown postgres "$TMP" 2>/dev/null || true
CORRER() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi; }
CORRER "$PGBIN/initdb -D $TMP/dados -A trust -U postgres >/dev/null"
CORRER "$PGBIN/pg_ctl -D $TMP/dados -o '-p $PORTA -k $TMP -c listen_addresses=' -l $TMP/log -w start >/dev/null"
PGOPTIONS="-c client_min_messages=warning"; export PGOPTIONS; PSQL="psql -h $TMP -p $PORTA -U postgres -d postgres -v ON_ERROR_STOP=1 -q"
# o mínimo do ambiente Supabase que o SQL usa: esquema pts_hml e os papéis
$PSQL -c "create schema pts_hml; create role anon; create role authenticated; create role service_role; grant usage on schema pts_hml to anon, authenticated, service_role;"
$PSQL -c "set client_min_messages=warning" -f "$AQUI/sessoes-manuais.sql"
$PSQL -f "$AQUI/sessoes-manuais.sql"   # reaplicar não quebra (idempotente)
$PSQL -f "$AQUI/teste-sql.sql"

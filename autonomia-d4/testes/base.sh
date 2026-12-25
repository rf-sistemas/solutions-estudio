#!/bin/bash
# D4 · DEV102 (segunda missão) — monta a Central num Postgres 16 DESCARTÁVEL (só socket local, sem rede) e deixa $PSQL pronto.
# Nunca aponta para o banco real. Reaproveita, SEM COPIAR NEM ALTERAR, o apoio do D1 em supabase/testes/janela2/apoio/
# (stubs do Supabase e fixtures) e a cadeia oficial do supabase/ORDEM.txt (v5.10, como está no ar) + JANELA/2 (G1EB1T).
# Uso: source autonomia-d4/testes/base.sh   (a partir da raiz do repositório). Cria os bancos:
#   base   = cadeia v5.10 do ORDEM.txt + fixtures do D1
#   jbase  = base + pts_hml_janela2_g1eb1t.sql (JANELA/2, que é o que o MCP v2.5/2.6 do D1 liga com ligarJanela)
set -euo pipefail
R=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd); AP="$R/supabase/testes/janela2/apoio"
TMP=${TMPPG:-$(mktemp -d)}; PORTA=${PORTA:-55611}; PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}; mkdir -p "$TMP"; chmod 755 "$TMP"
if [ "$(id -u)" = 0 ]; then chown -R postgres "$TMP"; run_pg() { su postgres -c "$1"; }; PGU=postgres; else run_pg() { bash -c "$1"; }; PGU=$(id -un); fi
run_pg "$PGBIN/initdb -D $TMP/data -A trust -U $PGU >/dev/null && $PGBIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP -c listen_addresses=' -l $TMP/log -w start >/dev/null"
parar_pg() { run_pg "$PGBIN/pg_ctl -D $TMP/data stop -m fast" >/dev/null 2>&1 || true; }
trap parar_pg EXIT
export PSQL="psql -X -h $TMP -p $PORTA -U $PGU"
$PSQL -q -c "create database base"
$PSQL -d base -q -v ON_ERROR_STOP=1 -f "$AP/00_stubs_supabase.sql" >/dev/null
for f in $(grep -E '^pts_hml' "$R/supabase/ORDEM.txt"); do
  sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- &/I' "$R/supabase/$f" | $PSQL -d base -q -v ON_ERROR_STOP=1 -f - >/dev/null 2>"$TMP/err" || { echo "erro em $f"; grep -v NOTICE "$TMP/err" | head -3; exit 1; }
done
$PSQL -d base -q -v ON_ERROR_STOP=1 -f "$AP/prova_eventos_p0.sql" >/dev/null 2>&1
$PSQL -d base -q -v ON_ERROR_STOP=1 -f "$AP/05_fixtures.sql" >/dev/null 2>&1
$PSQL -q -c "create database jbase template base"
$PSQL -d jbase -q -v ON_ERROR_STOP=1 -f "$R/supabase/pts_hml_janela2_g1eb1t.sql" >/dev/null 2>&1
echo "== base montada: v5.10 (ORDEM.txt) + fixtures do D1; jbase = base + JANELA/2"

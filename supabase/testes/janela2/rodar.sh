#!/bin/bash
# Roda TODOS os testes da janela personalizada (TSK-20261217-G1EB1T) num Postgres 16 DESCARTÁVEL (só socket local, sem rede).
# Nunca aponta para o banco real. Uso: ./supabase/testes/janela2/rodar.sh   (a partir da raiz do repositório)
# apoio/: 00_stubs_supabase.sql e 05_fixtures.sql copiados de 6ed7b24:supabase/testes/v5_11/; prova_eventos_p0.sql de prova-eventos-p0.
set -euo pipefail
R=$(cd "$(dirname "$0")/../../.." && pwd); T="$R/supabase/testes/janela2"; TMP=${TMPPG:-$(mktemp -d)}; PORTA=${PORTA:-55511}
PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}; mkdir -p "$TMP"; chmod 755 "$TMP"
if [ "$(id -u)" = 0 ]; then chown -R postgres "$TMP"; run_pg() { su postgres -c "$1"; }; PGU=postgres; else run_pg() { bash -c "$1"; }; PGU=$(id -un); fi
run_pg "$PGBIN/initdb -D $TMP/data -A trust -U $PGU >/dev/null && $PGBIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP -c listen_addresses=' -l $TMP/log -w start >/dev/null"
trap 'run_pg "$PGBIN/pg_ctl -D $TMP/data stop -m fast" >/dev/null 2>&1 || true' EXIT
export PSQL="psql -X -h $TMP -p $PORTA -U $PGU"
$PSQL -q -c "create database base"
$PSQL -d base -q -v ON_ERROR_STOP=1 -f "$T/apoio/00_stubs_supabase.sql" >/dev/null
for f in $(grep -E '^pts_hml' "$R/supabase/ORDEM.txt"); do
  sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- &/I' "$R/supabase/$f" | $PSQL -d base -q -v ON_ERROR_STOP=1 -f - >/dev/null 2>"$TMP/err" || { echo "erro em $f"; grep -v NOTICE "$TMP/err" | head -3; exit 1; }
done
$PSQL -d base -q -v ON_ERROR_STOP=1 -f "$T/apoio/prova_eventos_p0.sql" >/dev/null 2>&1
$PSQL -d base -q -v ON_ERROR_STOP=1 -f "$T/apoio/05_fixtures.sql" >/dev/null 2>&1
echo "== base montada (cadeia v5.10 do ORDEM.txt + prova_eventos_p0)"
imp() { $PSQL -d "$1" -At -c "select md5(string_agg(n.nspname||p.proname||pg_get_function_identity_arguments(p.oid)||pg_get_functiondef(p.oid), '' order by n.nspname, p.proname, pg_get_function_identity_arguments(p.oid))) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('pts_hml','public')"; }
$PSQL -q -c "create database jbase template base"
$PSQL -d jbase -q -v ON_ERROR_STOP=1 -f "$R/supabase/pts_hml_janela2_g1eb1t.sql" >/dev/null 2>&1; a=$(imp jbase)
$PSQL -d jbase -q -v ON_ERROR_STOP=1 -f "$R/supabase/pts_hml_janela2_g1eb1t.sql" >/dev/null 2>&1; b=$(imp jbase)
[ "$a" = "$b" ] && echo "J2-M1 migração idempotente ($a)" || { echo "J2-M1 FALHA: reaplicar mudou"; exit 1; }
$PSQL -q -c "create database volta_ref template base"; $PSQL -d volta_ref -q -v ON_ERROR_STOP=1 -f "$R/supabase/procedimentos/g1eb1t_volta_janela2.sql" >/dev/null 2>&1
$PSQL -q -c "create database volta template jbase"; $PSQL -d volta -q -v ON_ERROR_STOP=1 -f "$R/supabase/procedimentos/g1eb1t_volta_janela2.sql" >/dev/null 2>&1
[ "$(imp volta)" = "$(imp volta_ref)" ] && echo "J2-M2 volta devolve exatamente as funções do ar" || { echo "J2-M2 FALHA: volta diferente"; exit 1; }
[ "$($PSQL -d volta -At -c "select md5(pg_get_functiondef('public.pts_central_janela(text,jsonb)'::regprocedure))")" = 1d8882fd65d8094b28a65ab310ced0e5 ] && echo "J2-M3 pts_central_janela da volta = md5 do ar (1d8882fd…)" || { echo "J2-M3 FALHA"; exit 1; }
$PSQL -q -c "create database cenarios template jbase"
out=$($PSQL -d cenarios -q -f "$T/10_testes.sql" 2>&1); echo "$out" | grep -E '^ +[0-9]+ \| ' ; tot=$(echo "$out" | grep -o 'TOTAL [0-9]*/[0-9]*')
echo "== cenários: $tot"; echo "$out" | grep -q FALHA && exit 1; [ -n "$tot" ] || { echo "$out" | tail -5; exit 1; }
BASE=jbase bash "$T/20_concorrencia.sh"
echo "== contraprova por mutação (cada regra desligada tem de ser pega)"; BASE=base R="$R" bash "$T/30_mutacoes.sh"
echo "== JS (formato assinado e passkey simulada)"; node --test "$T/janela2.test.mjs" 2>&1 | grep -E '^(ok|not ok)|^# (pass|fail)'
node --test "$T/janela2.test.mjs" >/dev/null 2>&1 && echo "TUDO OK"

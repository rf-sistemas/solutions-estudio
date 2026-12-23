#!/bin/bash
# PIL-03: Postgres 16 DESCARTÁVEL (só socket local), dados fictícios, nada alcança o HML. Uso: DEPS=<pasta com pg, ws e @supabase/supabase-js@2.120.0> bash aviso-imediato/testes/rodar.sh [mutacoes]
# Base: Central v5.10 + JANELA/2 (4b4bd02), eventos v0.2 (3ff0307), despertar v0.3 (e085645) e Joana no Estúdio do main. Playwright global.
set -uo pipefail; A=$(cd "$(dirname "$0")/.." && pwd); R=$(git -C "$A" rev-parse --show-toplevel); cd "$R"; PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}; : "${DEPS:?informe DEPS}"
export DEPS NODE_PATH=${NODE_PATH:-$(npm root -g)}; T=$(mktemp -d); chmod 755 "$T"; mkdir "$T/pg" "$T/c"
if [ "$(id -u)" = 0 ]; then chown postgres "$T/pg"; pg() { su postgres -c "$1"; }; U=postgres; else pg() { bash -c "$1"; }; U=$(id -un); fi
pg "$PGBIN/initdb -D $T/pg/d -A trust -U $U >/dev/null && $PGBIN/pg_ctl -D $T/pg/d -o '-k $T/pg -c listen_addresses= -c fsync=off -c wal_level=logical -c max_replication_slots=40 -c max_wal_senders=0 -c max_connections=300' -l $T/pg/log -w start >/dev/null" || exit 1
trap 'pg "$PGBIN/pg_ctl -D $T/pg/d stop -m immediate" >/dev/null 2>&1; rm -rf "$T"' EXIT
export PGHOST="$T/pg" PGUSER="$U" PGOPTIONS='-c client_min_messages=warning'; q() { psql -X -q -v ON_ERROR_STOP=1 -d "$@"; }; ap() { local b=$1; shift; for f in "$@"; do q "$b" -f "$f" >/dev/null 2>"$T/err" || { echo "FALHA ao aplicar $f"; head -3 "$T/err"; exit 1; }; done; }
for c in 4b4bd02 3ff0307 e085645; do git cat-file -e "$c^{commit}" 2>/dev/null || { echo "falta o commit $c (git fetch)"; exit 1; }; done
git archive 4b4bd02 supabase | tar -x -C "$T/c"; git archive 3ff0307 supabase/prova | tar -x -C "$T/c"; git archive e085645 protocolo/despertar-joana/sql | tar -x -C "$T/c"; C=$T/c/supabase; V3=$T/c/protocolo/despertar-joana/sql
q postgres -c 'create database base'; ap base "$C/testes/janela2/apoio/00_stubs_supabase.sql" joana-estudio-d4/testes/apoio/01_stubs_storage.sql
for f in $(grep -vE '^\s*(#|$)' "$C/ORDEM.txt") pts_hml_janela2_g1eb1t.sql; do sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- &/I' "$C/$f" > "$T/x.sql"; ap base "$T/x.sql"; done
ap base "$C/testes/janela2/apoio/05_fixtures.sql" "$C/prova/prova_eventos_p0.sql" "$C/prova/prova_eventos_v02.sql" "$V3/despertar_joana_v03.sql" joana-estudio-d4/sql/d4_joana_estudio.sql "$A/testes/ficticios.sql"
q base -c 'create publication supabase_realtime'; echo "== base montada em $(q base -Atc 'show server_version')"
banco() { q postgres -c "create database $1 template base"; ap "$1" "$2"; }
retrato() { "$PGBIN/pg_dump" --schema-only -d "$1" | grep -vE '^\\(un)?restrict' | sha256sum; }
SQL=$A/sql/aviso_imediato.sql; VOLTA=$A/sql/aviso_imediato_volta.sql; falhas=0; ok() { if [ "$1" = "$2" ]; then echo "ok    $3"; else echo "FALHA $3"; falhas=1; fi; }
suite() { BANCO=$1 node --test --test-reporter=spec ${3:+--test-name-pattern="$3"} "$A/testes/$2.test.mjs" 2>&1; }
if [ "${1:-}" != mutacoes ]; then
  antes=$(retrato base); for b in s t u v; do banco $b "$SQL"; done
  suite s sql > "$T/s.out" & suite t tela "^T0" > "$T/t.out" & suite u tela "^T1" > "$T/u.out" &
  dep=$(retrato v); ap v "$SQL"; ok "$dep" "$(retrato v)" "V01 aplicar duas vezes = aplicar uma"
  ap v "$VOLTA"; ok "$antes" "$(retrato v)" "V02 a volta deixa a estrutura do banco idêntica"
  ap v "$SQL" "$V3/despertar_joana_v03_volta.sql"; ok "true" "$(q v -Atc "select set_config('request.jwt.claims','{\"email\":\"ana@ficticio.test\"}',false) <> '' and set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-00000000000a',false) <> '' and (public.avisos_imediatos()->>'formato') = 'AVISO-IMEDIATO/1'" | sed 's/^t$/true/')" "V03 com o v0.3 desfeito, a leitura continua"
  ap v "$VOLTA"; ok "0" "$(q v -Atc "select count(*) from pg_proc where proname in ('avisos_imediatos','aviso_pode_projeto','aviso_pode_ordem')")" "V04 a volta funciona depois da volta do v0.3"
  wait; for s in s t u; do if grep -q '^ℹ fail 0' "$T/$s.out"; then grep -E '^✔|MEDIDA' "$T/$s.out"; else falhas=1; cat "$T/$s.out"; fi; done
else . "$A/testes/mutacoes.sh"; fi
[ $falhas = 0 ] && echo "TUDO OK" || { echo "HÁ FALHAS"; exit 1; }

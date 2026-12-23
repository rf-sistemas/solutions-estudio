#!/bin/bash
# DESPERTAR DA JOANA v0.3 — laboratório (PG16 descartável, só socket local; nada alcança o real).
# Base: a Central como está no HML (cadeia supabase/ORDEM.txt v5.10 do 4b4bd02 do D4, só lida por git archive) + o recebimento v0.2 implantado
# (3ff0307, conferido por MD5 contra o HML) + o v0.3 deste ramo. ChatGPT simulado com conferência INDEPENDENTE da assinatura; pg_net = fila.
# Uso (raiz do repositório): bash protocolo/despertar-joana/testes/rodar.sh
set -uo pipefail; cd "$(dirname "$0")/../../.."; R=$PWD; AQ=$R/protocolo/despertar-joana
T=$(mktemp -d); chmod 755 "$T"; PORTA=${PORTA:-55961}; PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}
if [ "$(id -u)" = 0 ]; then chown -R postgres "$T"; run_pg() { su postgres -c "$1"; }; PGU=postgres; else run_pg() { bash -c "$1"; }; PGU=$(id -un); fi
run_pg "$PGBIN/initdb -D $T/data -A trust -U $PGU >/dev/null && $PGBIN/pg_ctl -D $T/data -o '-p $PORTA -k $T -c listen_addresses=' -l $T/log -w start >/dev/null"
trap 'run_pg "$PGBIN/pg_ctl -D $T/data stop -m fast" >/dev/null 2>&1; rm -rf "$T"' EXIT
export PSQL="psql -X -h $T -p $PORTA -U $PGU -d postgres"; P="$PSQL -q -v ON_ERROR_STOP=1"
for c in 3ff0307 4b4bd02 3a314c8; do git cat-file -e $c^{commit} 2>/dev/null || git fetch -q origin $c; done
mkdir -p "$T/c" "$T/e"; git archive 4b4bd02 supabase | tar -x -C "$T/c"; git archive 3a314c8 joana-estudio-d4/testes/apoio/01_stubs_storage.sql | tar -x -C "$T/c"; git archive 3ff0307 supabase/prova supabase/functions/mcp-eventos-prova | tar -x -C "$T/e"; chmod -R a+rX "$T"
ap() { for f in "$@"; do $P -f "$f" >/dev/null 2>"$T/err" || { echo "FALHA ao aplicar $f"; grep -v NOTICE "$T/err" | head -5; exit 1; }; done; }
ap "$T/c/supabase/testes/janela2/apoio/00_stubs_supabase.sql" "$T/c/joana-estudio-d4/testes/apoio/01_stubs_storage.sql"
# pg_net vira fila (o teste esvazia chamando o MESMO despachar() da borda)
$P -c "create table net.fila (id bigserial primary key, url text, body jsonb, em timestamptz default clock_timestamp(), feito boolean default false);
  create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint
  language sql as \$\$ insert into net.fila (url, body) values (url, body) returning id \$\$;" >/dev/null
for f in $(grep -vE '^\s*(#|$)' "$T/c/supabase/ORDEM.txt"); do sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- &/I' "$T/c/supabase/$f" > "$T/x.sql"; chmod a+r "$T/x.sql"; ap "$T/x.sql"; done
$P -f "$T/c/supabase/testes/janela2/apoio/05_fixtures.sql" >/dev/null 2>&1 || true
ap "$T/c/supabase/pts_hml_janela2_g1eb1t.sql"   # JANELA/2, como no HML
ap "$T/e/supabase/prova/prova_eventos_p0.sql" "$T/e/supabase/prova/prova_eventos_v02.sql"
md5() { $PSQL -At -c "select md5(pg_get_functiondef('public.prova_eventos_ciclo()'::regprocedure)) || ' ' || md5(pg_get_functiondef('public.prova_eventos(text,jsonb)'::regprocedure))"; }
V02=$(md5); echo "== v0.2 no laboratório: $V02 (HML 23/12: cabcc60c8753a31effb8576f5500439e 5048a74e5c8f7f0034cf720d40f65189)"
ap "${SQL_V03:-$AQ/sql/despertar_joana_v03.sql}"
cd "$AQ/testes"; NUCLEO="$AQ/funcao/nucleo.ts" deno test -A --no-check despertar_test.ts 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E "^DJ-|ok \||FAILED|error:|=>|ms do insert" | tee "$T/r"; cd "$R"
ap "$AQ/sql/despertar_joana_v03_volta.sql"; V=$(md5)
g=$($PSQL -At -c "select count(*) from pg_trigger where tgname in ('despertar_joana','dev_confirmado')")/$($PSQL -At -c "select count(*) from pg_proc where proname in ('prova_eventos_dev','prova_eventos_despertar')")
echo "== volta: $( [ "$V" = "$V02" ] && [ "$g" = "0/0" ] && echo "v0.2 idêntico ($V) e sem gatilho/funções do v0.3 ✔" || echo "DIFERENTE ✖ ($V, $g)")"
n=$(grep -c "^DJ-.* ok" "$T/r"); f=$(grep -cE "^DJ-.*FAILED" "$T/r"); echo "despertar: $n ok, $f falhas"; [ "$f" = 0 ] && [ "$n" -gt 0 ] && [ "$V" = "$V02" ] && [ "$g" = "0/0" ]

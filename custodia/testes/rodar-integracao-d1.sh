#!/bin/bash
# D1 · integração com o D4 (regra única): aplica D1 + proposta ao D4 na base da coordenação e confere a volta conjunta.
set -uo pipefail; cd "$(dirname "$0")/../.."; export PORTA=${PORTA:-55861}; source coordenacao-d4/testes/base.sh >/dev/null; set +e
fn() { $PSQL -d $1 -At -c "select md5(string_agg(md5(pg_get_functiondef(p.oid)) || coalesce(p.proacl::text,'-'), '' order by p.oid::regprocedure::text)) from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname in ('pts_hml','public')"
  $PSQL -d $1 -At -c "select string_agg(tgname, ',' order by tgname) from pg_trigger where not tgisinternal"; }
$PSQL -q -c "create database x template cobase"; a=$(fn x | md5sum)
ap x custodia/sql/d1_custodia_estados.sql custodia/integracao-d4/c8_registro_regra_unica.sql
u=$($PSQL -d x -At -c "select count(*) from pg_proc where proname = 'd4_c8_fatos'")/$($PSQL -d x -At -c "select count(*) from pg_trigger where tgname = 'd4_c8_trava'")
ap x custodia/integracao-d4/c8_registro_regra_unica_volta.sql custodia/sql/d1_custodia_estados_volta.sql; b=$(fn x | md5sum)
echo "regra única: d4_c8_fatos ausente e trava presente → $u (esperado 0/1)"; echo "volta conjunta: $( [ "$a" = "$b" ] && echo 'funções, permissões e gatilhos idênticos ✔' || echo 'DIFERENTE ✖')"
[ "$u" = "0/1" ] && [ "$a" = "$b" ]

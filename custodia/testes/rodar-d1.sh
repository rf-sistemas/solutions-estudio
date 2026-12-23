#!/bin/bash
# D1 · RT-4, C-8 e C-9 — laboratório (Postgres 16 descartável, sem rede). Uso (raiz do repositório): bash custodia/testes/rodar-d1.sh
# 1) portão RT do D3 (arquivos dele, sem mudança) com o conferidor OFICIAL, no banco do D4 + d1_custodia_estados.sql;
# 2) testes R-01..R-06 do D1; 3) volta exata do SQL do D1.
set -uo pipefail; cd "$(dirname "$0")/../.."; export PORTA=${PORTA:-55822}; source decisao-segura-d4/testes/base.sh; set +e
novo ds_d1 ds_novo; ap ds_d1 custodia/sql/d1_custodia_estados.sql
export D4_DIR=$PWD/decisao-segura-d4 D7_TELA=/dev/null MOLDE=ds_d1
n() { node --test --test-reporter=spec "$@" 2>&1 | sed '/failing tests/,$d' | grep -E '^(✔|✖)' | sed -E 's/ \([0-9.]+ms\)$//'; }
echo "== portão RT do D3 (cbf91c9), conferidor oficial + listagem D1-CUSTODIA/2"; n decisao-segura-d4/testes/portao-d3/portao-rt.test.mjs | tee $TMP/p
echo "== D1 · RT-4"; n custodia/testes/rt4.test.mjs | tee $TMP/r
fn() { $PSQL -d $1 -At -c "select md5(string_agg(md5(pg_get_functiondef(p.oid)) || coalesce(p.proacl::text,'-'), '' order by p.oid::regprocedure::text)) from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname in ('pts_hml','public')"; }
novo ds_v ds_novo; a=$(fn ds_v); ap ds_v custodia/sql/d1_custodia_estados.sql custodia/sql/d1_custodia_estados_volta.sql; b=$(fn ds_v)
echo "== volta: $( [ "$a" = "$b" ] && echo 'funções e permissões idênticas às de antes ✔' || echo 'DIFERENTE ✖')"
p=$(grep -c ✔ $TMP/p); r=$(grep -c ✔ $TMP/r); echo "portão $p/11 · D1 $r/6"; [ "$p" = 11 ] && [ "$r" = 6 ] && [ "$a" = "$b" ]

#!/bin/bash
# sonda.sh <worktree>: executores D4-D8 (ida, recusa, volta) e custódia com tipo adulterado
S0=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)   # uso: bash sonda-executores.sh <checkout da versão auditada>
cd "$1"; source coordenacao-d4/testes/base.sh >/dev/null; set +e
q() { $PSQL -d ex -At -c "$1" 2>&1; }
echo "== versao $(git rev-parse HEAD)"
$PSQL -q -c "create database ex template coantes"
F=coordenacao-d4/proposta-d1/pts_hml_joana_d4_d8
md() { q "select md5(pg_get_functiondef('public.pts_hml_joana(text,jsonb)'::regprocedure)) || ' ' || (select coalesce(proacl::text,'-') from pg_proc where oid='public.pts_hml_joana(text,jsonb)'::regprocedure)"; }
criar() { q "select left((public.pts_hml_joana('criar', jsonb_build_object('titulo','sonda $1','executor','$1','revisor','$2')))::text,170)"; }
q "select 'agentes: '||string_agg(id||'/'||papel,', ' order by id) from (select id, coalesce(to_jsonb(a)->>'papel','?') papel from pts_hml.agentes a) z"
A=$(md); echo "antes  $A"; echo "D4 antes: $(criar desenvolvedor-4 revisor-auto)"
ap ex ${F}.sql; B=$(md); echo "depois $B"; ap ex ${F}.sql; [ "$(md)" = "$B" ] && echo "reaplicar: sem mudança"
for n in 4 5 6 7 8; do echo "D$n: $(criar desenvolvedor-$n revisor-auto)"; done
echo "D1: $(criar dev1-claude revisor-auto)"; echo "D3 executor: $(criar desenvolvedor-3 revisor-auto)"; echo "D9: $(criar desenvolvedor-9 revisor-auto)"; echo "D4 revisor dele mesmo: $(criar desenvolvedor-4 desenvolvedor-4)"
n0=$(q "select count(*) from pts_hml.tarefas"); ap ex ${F}_volta.sql; C=$(md); [ "$A" = "$C" ] && echo "volta: função e permissões idênticas" || echo "volta: DIFERENTE $C"
echo "tarefas antes/depois da volta: $n0/$(q "select count(*) from pts_hml.tarefas")"; echo "D4 depois da volta: $(criar desenvolvedor-4 revisor-auto)"; ap ex ${F}_volta.sql; [ "$(md)" = "$A" ] && echo "volta repetida: sem mudança"
cp $S0/sonda-custodia.mjs coordenacao-d4/testes/zz-sonda.mjs; node --experimental-strip-types --no-warnings coordenacao-d4/testes/zz-sonda.mjs; rm -f coordenacao-d4/testes/zz-sonda.mjs

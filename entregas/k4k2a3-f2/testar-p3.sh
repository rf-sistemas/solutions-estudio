#!/bin/bash
# K4K2A3 · P-3: testa p3-nota-sol.sql (e a volta) num Postgres 16 DESCARTÁVEL (só socket local), sobre a proposta de escopo.
# Base e auxiliares copiados de entregas/ord-20261218-802lwdaq/testar-escopo-sol.sh; acrescenta uma 2ª tarefa sol de OUTRO executor.
# Base = cadeia do supabase/ORDEM.txt (pts_hml*) + apoio da janela2. Nunca aponta para o banco real.
# Uso (da raiz do repositório): bash entregas/ord-20261218-802lwdaq/testar-escopo-sol.sh
set -uo pipefail
R=$(cd "$(dirname "$0")/../.." && pwd); E="$R/entregas/ord-20261218-802lwdaq"; K="$R/entregas/k4k2a3-f2"; A="$R/supabase/testes/janela2/apoio"
TMP=$(mktemp -d); PORTA=${PORTA:-55525}; PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}; chmod 755 "$TMP"
if [ "$(id -u)" = 0 ]; then chown -R postgres "$TMP"; run_pg() { su postgres -c "$1"; }; PGU=postgres; else run_pg() { bash -c "$1"; }; PGU=$(id -un); fi
run_pg "$PGBIN/initdb -D $TMP/data -A trust -U $PGU >/dev/null && $PGBIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP -c listen_addresses=' -l $TMP/log -w start >/dev/null"
trap 'run_pg "$PGBIN/pg_ctl -D $TMP/data stop -m fast" >/dev/null 2>&1 || true' EXIT
P="psql -X -h $TMP -p $PORTA -U $PGU"; $P -q -c "create database base"
$P -d base -q -v ON_ERROR_STOP=1 -f "$A/00_stubs_supabase.sql" >/dev/null
for f in $(grep -E '^pts_hml' "$R/supabase/ORDEM.txt"); do
  sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- &/I' "$R/supabase/$f" | $P -d base -q -v ON_ERROR_STOP=1 -f - >/dev/null 2>"$TMP/err" || { echo "erro em $f"; grep -v NOTICE "$TMP/err" | head -3; exit 1; }
done
$P -d base -q -v ON_ERROR_STOP=1 -f "$A/prova_eventos_p0.sql" >/dev/null 2>&1; $P -d base -q -v ON_ERROR_STOP=1 -f "$A/05_fixtures.sql" >/dev/null 2>&1
# estado de hoje segundo a ordem: D1 e revisor-auto só no projeto teste; uma tarefa em cada projeto sol, iap e mr (fixture direta)
$P -d base -q -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
update pts_hml.emissores set projetos = array['teste'] where id = 'dev1-claude';
insert into pts_hml.emissores (id, nome, agentes, projetos, ativo) values ('revisor-auto', 'revisor automático (teste)', array['revisor-auto'], array['teste'], true) on conflict (id) do nothing;
insert into pts_hml.agentes (id, emissor, modo) values ('revisor-auto', 'revisor-auto', 'manual') on conflict (id) do nothing;
set session_replication_role = replica;
insert into pts_hml.tarefas (id, projeto, ambiente, emissor, corpo_sha256, envelope, estado, seq, executor, revisor, camada, processamento, peso) values
 ('TSK-20261218-SOLAAA', 'sol', 'homologacao', 'solutions-estudio', repeat('1', 64), '{}'::jsonb, 'atribuida', 0, 'dev1-claude', 'revisor-auto', 'x', 'x', 1),
 ('TSK-20261218-SOLBBB', 'sol', 'homologacao', 'solutions-estudio', repeat('4', 64), '{}'::jsonb, 'atribuida', 0, 'desenvolvedor-2', 'teste-revisor-x', 'x', 'x', 1),
 ('TSK-20261218-TSTBBB', 'teste', 'homologacao', 'solutions-estudio', repeat('5', 64), '{}'::jsonb, 'atribuida', 0, 'desenvolvedor-2', 'teste-revisor-x', 'x', 'x', 1),
 ('TSK-20261218-IAPAAA', 'iap', 'homologacao', 'solutions-estudio', repeat('2', 64), '{}'::jsonb, 'atribuida', 0, 'dev1-claude', 'revisor-auto', 'x', 'x', 1),
 ('TSK-20261218-MRAAAA', 'mr',  'homologacao', 'solutions-estudio', repeat('3', 64), '{}'::jsonb, 'atribuida', 0, 'dev1-claude', 'revisor-auto', 'x', 'x', 1);
set session_replication_role = origin;
SQL
ok=0; falha=0
t() { if [ "$2" = "$3" ]; then echo "ok   $1"; ok=$((ok+1)); else echo "FALHA $1 (esperado '$3', veio '$2')"; falha=$((falha+1)); fi; }
q() { $P -d "$1" -At -c "$2" 2>&1 | tail -1; }
le() { q "$1" "select coalesce((public.pts_api('tarefa', jsonb_build_object('tarefa','$2','projetos',(select to_jsonb(projetos) from pts_hml.emissores where id='$3'))))->>'tarefa','nulo')"; }
nota() { q "$1" "select coalesce(pts_hml.registrar_evento('$2', '$3', 1, '$2', now(), '{\"tipo\":\"nota\",\"texto\":\"teste\"}'::jsonb, null)->>'status','?')"; }
proj() { q "$1" "select string_agg(id||'='||array_to_string(projetos,','), ' ' order by id) from pts_hml.emissores where id in ('dev1-claude','revisor-auto')"; }
cria() { $P -q -c "create database $1 template base"; }

nota_de() { q "$1" "select coalesce(pts_hml.registrar_evento('$2', '$3', (select seq + 1 from pts_hml.tarefas where id = '$3'), '$4', now(), '{\"tipo\":\"nota\",\"texto\":\"teste\"}'::jsonb, null)->>'status','?')" | tail -1; }
cria p3; $P -d p3 -q -v ON_ERROR_STOP=1 -f "$E/proposta-escopo-sol.sql" >/dev/null 2>&1
t "Q0 SEM o P-3 (achado do D3): D1 grava nota na tarefa sol de OUTRO executor" "$(nota_de p3 dev1-claude TSK-20261218-SOLBBB dev1-claude | grep -c 201)" "1"
cria p3b; $P -d p3b -q -v ON_ERROR_STOP=1 -f "$E/proposta-escopo-sol.sql" >/dev/null 2>&1
$P -d p3b -q -v ON_ERROR_STOP=1 -f "$K/p3-nota-sol.sql" >/dev/null 2>&1; t "Q1 P-3 aplica" "$?" "0"
t "Q2 D1 grava nota na tarefa sol em que É executor" "$(nota_de p3b dev1-claude TSK-20261218-SOLAAA dev1-claude)" "201"
t "Q3 revisor-auto grava na tarefa sol em que É revisor" "$(nota_de p3b revisor-auto TSK-20261218-SOLAAA revisor-auto)" "201"
t "Q4 NEGATIVO: D1 NÃO grava na tarefa sol de outro executor" "$(nota_de p3b dev1-claude TSK-20261218-SOLBBB dev1-claude | grep -c 201)" "0"
t "Q5 NEGATIVO: revisor-auto NÃO grava na tarefa sol em que não é revisor" "$(nota_de p3b revisor-auto TSK-20261218-SOLBBB revisor-auto | grep -c 201)" "0"
t "Q6 orquestrador (solutions-estudio) continua gravando em qualquer tarefa sol" "$(nota_de p3b solutions-estudio TSK-20261218-SOLBBB orquestrador)" "201"
t "Q7 projeto teste NÃO muda: D1 grava na tarefa teste de outro executor como antes" "$(nota_de p3b dev1-claude TSK-20261218-TSTBBB dev1-claude)" "$(nota_de p3 dev1-claude TSK-20261218-TSTBBB dev1-claude)"
a=$($P -d p3b -At -c "select md5(pg_get_functiondef('pts_hml._evento_sol_participante()'::regprocedure))"); $P -d p3b -q -v ON_ERROR_STOP=1 -f "$K/p3-nota-sol.sql" >/dev/null 2>&1
t "Q8 idempotente" "$($P -d p3b -At -c "select md5(pg_get_functiondef('pts_hml._evento_sol_participante()'::regprocedure)) || ':' || (select count(*) from pg_trigger where tgname='evento_sol_participante')")" "$a:1"
$P -d p3b -q -v ON_ERROR_STOP=1 -f "$K/p3-nota-sol-volta.sql" >/dev/null 2>&1
t "Q9 volta: gatilho e função removidos; o achado volta (como hoje)" "$($P -d p3b -At -c "select count(*) from pg_trigger where tgname='evento_sol_participante'")/$(nota_de p3b dev1-claude TSK-20261218-SOLBBB dev1-claude | grep -c 201)" "0/1"
echo "== TOTAL $ok ok, $falha falha(s)"; [ $falha = 0 ]

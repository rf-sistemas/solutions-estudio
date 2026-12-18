#!/bin/bash
# K4K2A3 · C1 (parecer D3 P-1): testa volta-emergencia-escopo-sol.sql num Postgres 16 DESCARTÁVEL (só socket local).
# Base e auxiliares copiados de entregas/ord-20261218-802lwdaq/testar-escopo-sol.sh (mesma fixture: tarefas sol, iap e mr abertas).
# Base = cadeia do supabase/ORDEM.txt (pts_hml*) + apoio da janela2. Nunca aponta para o banco real.
# Uso (da raiz do repositório): bash entregas/ord-20261218-802lwdaq/testar-escopo-sol.sh
set -uo pipefail
R=$(cd "$(dirname "$0")/../.." && pwd); E="$R/entregas/ord-20261218-802lwdaq"; K="$R/entregas/k4k2a3-preparo"; A="$R/supabase/testes/janela2/apoio"
TMP=$(mktemp -d); PORTA=${PORTA:-55523}; PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}; chmod 755 "$TMP"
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

tar() { q "$1" "select md5(string_agg(id||projeto||estado||coalesce(executor,'')||coalesce(revisor,''), '|' order by id)) from pts_hml.tarefas"; }
outros() { q "$1" "select md5(string_agg(id||array_to_string(projetos,',')||array_to_string(agentes,','), '|' order by id)) from pts_hml.emissores where id not in ('dev1-claude','revisor-auto')"; }
cria hoje
cria em; $P -d em -q -v ON_ERROR_STOP=1 -f "$E/proposta-escopo-sol.sql" >/dev/null 2>&1
t "E0 proposta aplicada e tarefa sol aberta: a volta NORMAL recusa (P-1)" "$($P -d em -q -v ON_ERROR_STOP=1 -f "$E/volta-escopo-sol.sql" >/dev/null 2>&1; echo $?)" "3"
t0=$(tar em); o0=$(outros em)
saida=$($P -d em -q -v ON_ERROR_STOP=1 -f "$K/volta-emergencia-escopo-sol.sql" 2>&1); rc=$?
t "E1 volta de emergência aplica com tarefa sol aberta" "$rc" "0"
t "E1b emissores voltam a {teste} (= hoje)" "$(proj em)" "$(proj hoje)"
t "E2 órfã listada (TSK-20261218-SOLAAA)" "$(echo "$saida" | grep -c 'ficam órfãs: TSK-20261218-SOLAAA (atribuida')" "1"
t "E3 depois: D1 não lê mais a tarefa sol" "$(le em TSK-20261218-SOLAAA dev1-claude)" "nulo"
t "E3b depois: D1 não grava nota na tarefa sol" "$(nota em dev1-claude TSK-20261218-SOLAAA | grep -c 201)" "0"
t "E4 tarefas intactas (estado, executor, revisor)" "$(tar em)" "$t0"
t "E5 outros emissores intactos" "$(outros em)" "$o0"
$P -d em -q -v ON_ERROR_STOP=1 -f "$K/volta-emergencia-escopo-sol.sql" >/dev/null 2>&1; t "E6 idempotente (de novo: 0 mudanças)" "$?/$(proj em)" "0/$(proj hoje)"
# com a tabela de alertas da v5.7 (no HML ela existe): 1 alerta por órfã, sem duplicar ao repetir
cria al; $P -d al -q -v ON_ERROR_STOP=1 -f "$E/proposta-escopo-sol.sql" >/dev/null 2>&1
$P -d al -q -c "create table if not exists pts_hml.alertas (id bigserial primary key, chave text unique not null, tipo text not null, agente text, ordem bigint, caixa bigint, detalhe text not null, em timestamptz not null default now())" >/dev/null 2>&1
$P -d al -q -v ON_ERROR_STOP=1 -f "$K/volta-emergencia-escopo-sol.sql" >/dev/null 2>&1
$P -d al -q -c "update pts_hml.emissores set projetos = array['teste','sol'] where id = 'dev1-claude'" >/dev/null
$P -d al -q -v ON_ERROR_STOP=1 -f "$K/volta-emergencia-escopo-sol.sql" >/dev/null 2>&1
t "E7 alerta piloto_sol_orfa gravado 1 vez por órfã (rodou 2 vezes)" "$(q al "select count(*) || ':' || string_agg(split_part(chave, ':', 2), ',') from pts_hml.alertas where tipo = 'piloto_sol_orfa'")" "1:TSK-20261218-SOLAAA"
# estado inesperado: aborta, nada muda (atômico)
cria inesp; $P -d inesp -q -c "update pts_hml.emissores set projetos = array['teste','mr'] where id = 'revisor-auto'"
$P -d inesp -q -v ON_ERROR_STOP=1 -f "$K/volta-emergencia-escopo-sol.sql" >/dev/null 2>&1; t "E8 recusa estado inesperado ({teste,mr})" "$?" "3"
t "E8b nada mudou" "$(proj inesp)" "dev1-claude=teste revisor-auto=teste,mr"
cria ag; $P -d ag -q -v ON_ERROR_STOP=1 -f "$E/proposta-escopo-sol.sql" >/dev/null 2>&1; $P -d ag -q -c "update pts_hml.emissores set agentes = array['dev1-claude','desenvolvedor-3'] where id = 'dev1-claude'"
$P -d ag -q -v ON_ERROR_STOP=1 -f "$K/volta-emergencia-escopo-sol.sql" >/dev/null 2>&1; t "E9 recusa agentes inesperados (nada muda)" "$?/$(proj ag)" "3/dev1-claude=teste,sol revisor-auto=teste,sol"
echo "== TOTAL $ok ok, $falha falha(s)"; [ $falha = 0 ]

#!/bin/bash
# ORD-20261218-802LWDAQ · testa proposta-escopo-sol.sql e volta-escopo-sol.sql num Postgres 16 DESCARTÁVEL (só socket local).
# Base = cadeia do supabase/ORDEM.txt (pts_hml*) + apoio da janela2. Nunca aponta para o banco real.
# Uso (da raiz do repositório): bash entregas/ord-20261218-802lwdaq/testar-escopo-sol.sh
set -uo pipefail
R=$(cd "$(dirname "$0")/../.." && pwd); E="$R/entregas/ord-20261218-802lwdaq"; A="$R/supabase/testes/janela2/apoio"
TMP=$(mktemp -d); PORTA=${PORTA:-55522}; PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}; chmod 755 "$TMP"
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

cria hoje
t "S0 hoje: D1 não lê tarefa sol (escopo só teste)" "$(le hoje TSK-20261218-SOLAAA dev1-claude)" "nulo"
t "S0b hoje: D1 não grava nota em tarefa sol" "$(nota hoje dev1-claude TSK-20261218-SOLAAA | grep -c 201)" "0"

cria prop; $P -d prop -q -v ON_ERROR_STOP=1 -f "$E/proposta-escopo-sol.sql" >/dev/null 2>"$TMP/p.err"; t "S1 proposta aplica" "$?" "0"
t "S1b só acrescenta sol" "$(proj prop)" "dev1-claude=teste,sol revisor-auto=teste,sol"
t "S1c agentes e poderes intactos" "$(q prop "select string_agg(id||':'||array_to_string(agentes,',')||':'||pode_humano||pode_orquestrar, ' ' order by id) from pts_hml.emissores where id in ('dev1-claude','revisor-auto')")" "dev1-claude:dev1-claude:falsefalse revisor-auto:revisor-auto:falsefalse"
t "S1d outros emissores intocados" "$(q prop "select md5(string_agg(id||array_to_string(projetos,',')||array_to_string(agentes,','), '|' order by id)) from pts_hml.emissores where id not in ('dev1-claude','revisor-auto')")" "$(q base "select md5(string_agg(id||array_to_string(projetos,',')||array_to_string(agentes,','), '|' order by id)) from pts_hml.emissores where id not in ('dev1-claude','revisor-auto')")"
t "S2 depois: D1 lê tarefa sol" "$(le prop TSK-20261218-SOLAAA dev1-claude)" "TSK-20261218-SOLAAA"
t "S2b depois: D1 grava nota em tarefa sol" "$(nota prop dev1-claude TSK-20261218-SOLAAA)" "201"
t "N1 NEGATIVO: D1 continua sem ler iap" "$(le prop TSK-20261218-IAPAAA dev1-claude)" "nulo"
t "N2 NEGATIVO: D1 continua sem ler mr (cliente)" "$(le prop TSK-20261218-MRAAAA dev1-claude)" "nulo"
t "N3 NEGATIVO: D1 não grava nota em iap" "$(nota prop dev1-claude TSK-20261218-IAPAAA | grep -c 201)" "0"
t "N4 NEGATIVO: D1 não grava nota em mr" "$(nota prop dev1-claude TSK-20261218-MRAAAA | grep -c 201)" "0"
t "N5 NEGATIVO: D1 não fala como outro ator (desenvolvedor-3) na tarefa sol" "$(q prop "select coalesce(pts_hml.registrar_evento('dev1-claude','TSK-20261218-SOLAAA',2,'desenvolvedor-3',now(),'{\"tipo\":\"nota\",\"texto\":\"x\"}'::jsonb,null)->>'status','?')" | grep -c 201)" "0"
a=$(proj prop); $P -d prop -q -v ON_ERROR_STOP=1 -f "$E/proposta-escopo-sol.sql" >/dev/null 2>&1; t "S3 idempotente" "$(proj prop)" "$a"

cria inesp; $P -d inesp -q -c "update pts_hml.emissores set projetos = array['teste','mr'] where id = 'revisor-auto'"
$P -d inesp -q -v ON_ERROR_STOP=1 -f "$E/proposta-escopo-sol.sql" >/dev/null 2>"$TMP/i.err"; t "S4 recusa estado inesperado (mr)" "$?" "3"
t "S4b nada mudou (atômico)" "$(proj inesp)" "dev1-claude=teste revisor-auto=teste,mr"
cria humano; $P -d humano -q -c "update pts_hml.emissores set pode_humano = true where id = 'dev1-claude'"
$P -d humano -q -v ON_ERROR_STOP=1 -f "$E/proposta-escopo-sol.sql" >/dev/null 2>&1; t "S5 recusa emissor com poder humano" "$?" "3"
cria semsol; $P -d semsol -q -c "update pts_hml.config set valor = '[\"teste\",\"iap\"]' where chave = 'projetos_hml'"
$P -d semsol -q -v ON_ERROR_STOP=1 -f "$E/proposta-escopo-sol.sql" >/dev/null 2>&1; t "S6 recusa se sol fora de projetos_hml" "$?" "3"

$P -q -c "create database volta template prop"
$P -d volta -q -v ON_ERROR_STOP=1 -f "$E/volta-escopo-sol.sql" >/dev/null 2>&1; t "V1 volta recusa com tarefa sol aberta" "$?" "3"
t "V1b nada mudou" "$(proj volta)" "dev1-claude=teste,sol revisor-auto=teste,sol"
$P -d volta -q -c "set session_replication_role = replica; update pts_hml.tarefas set estado = 'cancelada' where projeto = 'sol'"
$P -d volta -q -v ON_ERROR_STOP=1 -f "$E/volta-escopo-sol.sql" >/dev/null 2>&1; t "V2 volta aplica depois de encerrar" "$?" "0"
t "V2b volta = estado de hoje" "$(proj volta)" "$(proj hoje)"
$P -d volta -q -v ON_ERROR_STOP=1 -f "$E/volta-escopo-sol.sql" >/dev/null 2>&1; t "V3 volta idempotente" "$(proj volta)" "$(proj hoje)"
echo "== TOTAL $ok ok, $falha falha(s)"; [ $falha = 0 ]

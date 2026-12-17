#!/bin/bash
# Concorrência (TSK-20261217-G1EB1T): janela com quantidade 1 e 20 acionamentos SIMULTÂNEOS → exatamente 1 entra.
# Contraprova: a mesma rajada com o gatilho SEM a trava por agente (e uma pausa entre conferir e gravar, para abrir a corrida)
# deixa passar mais de 1 — prova que é a trava que segura, não a sorte.
# Uso: PSQL="psql -X -h <socket> -p <porta> -U postgres" BASE=<banco modelo com a migração> ./20_concorrencia.sh
set -euo pipefail
: "${PSQL:?}" "${BASE:?}"
rajada() {   # $1 banco → imprime quantos acionamentos entraram
  local db=$1
  $PSQL -d "$db" -q -v ON_ERROR_STOP=1 <<'SQL' >/dev/null
update pts_hml.canais set tipo='claude_code_api', ativo=false, limite_dia=12 where agente='dev1-claude';
select public.pts_central_janela('abrir', jsonb_build_object('versao','JANELA/2','ord',jsonb_build_object('ordem_id','ORD-20261217-CONCORR1'),
  'assinatura','{}'::jsonb,'humano','renato.couto','agentes','{"dev1-claude":1}'::jsonb,'teto24','{"dev1-claude":12}'::jsonb,'fim',now()+interval '2 hours'));
create table if not exists public.ordens_rajada (id bigint);
with novas as (insert into pts_hml.ordens (ordem_id, codigo, para, tarefa, tipo, texto, origem, humano, selo, ord, assinatura, emissor_ord, classe, expira_em)
  select 'ORD-20261217-R' || lpad(g::text, 7, '0'), 'R-' || g, 'dev1-claude', 'TSK-20261213-DEV102', 'executar', 't', 'painel', 'renato.couto', '-', '{}', '{}', 'renato.couto', 'hml_baixo_risco', now()+interval '3 hours'
  from generate_series(1, 20) g returning id)
insert into public.ordens_rajada select id from novas;
SQL
  local ids; ids=$($PSQL -d "$db" -At -c "select id from public.ordens_rajada order by id")
  for i in $ids; do $PSQL -d "$db" -q -c "insert into pts_hml.acionamentos_central (ordem, agente) values ($i, 'dev1-claude')" >/dev/null 2>&1 & done
  wait
  $PSQL -d "$db" -At -c "select count(*) from pts_hml.acionamentos_central where agente='dev1-claude' and em > now() - interval '5 minutes'"
}
$PSQL -q -c "drop database if exists conc_a" -c "create database conc_a template $BASE" 2>/dev/null
$PSQL -d conc_a -q -c "create or replace function pts_hml._pausa_teste() returns void language sql as \$\$ select pg_sleep(0.3) \$\$" >/dev/null
# versão real (com trava) + a mesma pausa depois da conferência, para a corrida ficar larga nos dois lados
$PSQL -d conc_a -At -c "select pg_get_functiondef('pts_hml._acionamento_guarda()'::regprocedure)" \
  | sed "s/  select \* into j from pts_hml.janelas/  perform pts_hml._pausa_teste();\n  select * into j from pts_hml.janelas/" | $PSQL -d conc_a -q -v ON_ERROR_STOP=1 >/dev/null
com=$(rajada conc_a)
$PSQL -q -c "drop database if exists conc_b" -c "create database conc_b template $BASE" 2>/dev/null
$PSQL -d conc_b -q -c "create or replace function pts_hml._pausa_teste() returns void language sql as \$\$ select pg_sleep(0.3) \$\$" >/dev/null
$PSQL -d conc_b -At -c "select pg_get_functiondef('pts_hml._acionamento_guarda()'::regprocedure)" \
  | sed -e "/pg_advisory_xact_lock/d" -e "s/  select \* into j from pts_hml.janelas/  perform pts_hml._pausa_teste();\n  select * into j from pts_hml.janelas/" | $PSQL -d conc_b -q -v ON_ERROR_STOP=1 >/dev/null
sem=$(rajada conc_b)
echo "J2-C1 com a trava: $com de 20 entraram (esperado 1)"
echo "J2-C2 contraprova SEM a trava: $sem de 20 entraram (esperado > 1)"
[ "$com" = 1 ] && [ "$sem" -gt 1 ] && echo "CONCORRENCIA OK" || { echo "CONCORRENCIA FALHOU"; exit 1; }

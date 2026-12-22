#!/bin/bash
# D1 · Joana integral v1.6 — a porta do painel num Postgres DESCARTÁVEL no estado da RC5 (banco "ji" do v15/bin/banco-d455.sh).
# Dados FICTÍCIOS nas tabelas do PTS, regras e demandas. Confere: só leitura, só o serviço, filtros, limites, sem PTS e a volta.
# Uso: PSQL="psql -X -h /tmp/ji-d455 -p 55831 -U postgres" bash protocolo/joana-integral/v16/testes/sql-v16.sh
set -uo pipefail
: "${PSQL:?}"; V=$(cd "$(dirname "$0")/.." && pwd); ok=0; falha=0
sim() { if [ "$2" = "$3" ]; then echo "ok   $1"; ok=$((ok+1)); else echo "FALHA $1: esperado [$3], veio [$2]"; falha=$((falha+1)); fi; }
q() { $PSQL -d "$1" -qtA -v ON_ERROR_STOP=1 -c "$2" 2>&1 | tail -1; }
SERV="set local request.jwt.claims = '{\"role\":\"service_role\"}';"
for b in v16 v16_sem_pts; do $PSQL -q -c "drop database if exists $b" >/dev/null; $PSQL -q -c "create database $b template ji" >/dev/null; done
$PSQL -d v16 -q -v ON_ERROR_STOP=1 <<'SQL' >/dev/null
-- fixtures FICTÍCIAS: as tabelas do laboratório (esquema real do PTS, que protege tarefas contra apagar) são renomeadas NESTA cópia
-- e trocadas por tabelas com as mesmas colunas que o painel lê
alter table pts_hml.tarefas rename to tarefas_lab; alter table pts_hml.agentes rename to agentes_lab;
alter table public.regras rename to regras_lab; alter table public.demandas rename to demandas_lab;
create table pts_hml.agentes (id text primary key, ativo boolean, situacao text, modo text, ultimo_batimento timestamptz);
create table pts_hml.tarefas (id text primary key, projeto text, estado text, executor text, revisor text, envelope jsonb, bloqueio jsonb, tentativas int, custo_usd numeric, criado_em timestamptz default now(), atualizado_em timestamptz default now());
create table public.regras (id serial, escopo text, projeto text, titulo text, texto text, status text, criado_em timestamptz default now());
create table public.demandas (id serial, projeto text, titulo text, tipo text, prioridade text, status text, atualizado_em timestamptz default now());
insert into pts_hml.agentes values ('dev1-claude', true, 'parado', 'manual', '2026-12-20T04:23:30Z'), ('desenvolvedor-2', true, 'disponivel', 'manual', now()), ('exec-teste', true, 'disponivel', 'webhook', now());
insert into pts_hml.tarefas (id, projeto, estado, executor, revisor, envelope, bloqueio, atualizado_em)
  select 'TSK-' || lpad(g::text, 3, '0'), 'sol', (array['atribuida','aguardando_aprovacao','erro','publicada'])[1 + g % 4], (array['dev1-claude','desenvolvedor-2','exec-teste'])[1 + g % 3], 'desenvolvedor-3',
         jsonb_build_object('tarefa', jsonb_build_object('titulo', 'Tarefa fictícia ' || g, 'descricao', repeat('d', 900), 'demanda', 20),
                            'status', jsonb_build_object('historico', (select jsonb_agg(jsonb_build_object('seq', h, 'estado', 'e' || h)) from generate_series(1, 8) h))),
         case when g % 4 = 2 then '{"motivo":"sem credencial"}'::jsonb end, now() - (g || ' min')::interval from generate_series(1, 40) g;
insert into public.regras (escopo, titulo, texto, status) values ('ecossistema', 'Sistemas separados', 'MR, NAFS e RF não se misturam.', 'vigente'), ('ecossistema', 'Revogada', 'não vale', 'revogada');
insert into public.demandas (projeto, titulo, prioridade, status) values ('sol', 'Joana integral', 'alta', 'em_desenvolvimento'), ('sol', 'Feita', 'baixa', 'concluida');
SQL
$PSQL -d v16_sem_pts -q -c "alter table pts_hml.tarefas rename to tarefas_x; alter table pts_hml.agentes rename to agentes_x; alter table public.regras rename to regras_x; alter table public.demandas rename to demandas_x" >/dev/null
for b in v16 v16_sem_pts; do $PSQL -d $b -q -v ON_ERROR_STOP=1 -1 -f "$V/joana_integral_v1_6_painel.sql" >/dev/null 2>&1 || echo "FALHA ao aplicar em $b"; done

P="begin; $SERV select public.joana_integral_painel('painel', '{}'::jsonb)"
sim "S-01 status 200 com regras, equipe, Maestro e demandas" "$(q v16 "$P ->> 'status'; rollback")" "200"
sim "S-02 só regras vigentes" "$(q v16 "$P -> 'regras' ->> 0; rollback" | grep -o 'Sistemas separados' ) $(q v16 "$P::text like '%Revogada%'; rollback")" "Sistemas separados f"
sim "S-03 agentes *-teste ficam fora da equipe" "$(q v16 "$P -> 'equipe' ->> 'x'; rollback" >/dev/null; q v16 "begin; $SERV select string_agg(e->>'id', ',' order by e->>'id') from jsonb_array_elements(public.joana_integral_painel('painel','{}') -> 'equipe') e; rollback")" "desenvolvedor-2,dev1-claude"
sim "S-04 Maestro: contagem por estado (40 tarefas)" "$(q v16 "begin; $SERV select (select sum(v::int) from jsonb_each_text(public.joana_integral_painel('painel','{}') #> '{maestro,por_estado}') x(k, v)); rollback")" "40"
sim "S-05 abertas: no máximo 12, nenhuma publicada nem de agente de teste" "$(q v16 "begin; $SERV select count(*) || '/' || count(*) filter (where t->>'estado' = 'publicada' or t->>'executor' like '%-teste') from jsonb_array_elements(public.joana_integral_painel('painel','{}') #> '{maestro,abertas}') t; rollback")" "12/0"
sim "S-06 demandas: só as não concluídas" "$(q v16 "begin; $SERV select string_agg(d->>'titulo', ',') from jsonb_array_elements(public.joana_integral_painel('painel','{}') -> 'demandas') d; rollback")" "Joana integral"
sim "S-07 consulta por tarefa: descrição até 600 e histórico só os 5 últimos" "$(q v16 "begin; $SERV select (t->>'id') || ' ' || length(t->>'descricao') || ' ' || jsonb_array_length(t->'historico') || ' ' || (t->'historico'->0->>'seq') from jsonb_array_elements(public.joana_integral_painel('consulta','{\"tarefa\":\"TSK-002\"}') -> 'tarefas') t; rollback")" "TSK-002 600 5 8"
sim "S-08 consulta com filtros (executor + estado) e limite máximo 15" "$(q v16 "begin; $SERV select jsonb_array_length(public.joana_integral_painel('consulta','{\"executor\":\"dev1-claude\",\"estado\":\"erro\"}') -> 'tarefas') || '/' || jsonb_array_length(public.joana_integral_painel('consulta','{\"limite\":99}') -> 'tarefas'); rollback")" "3/15"
sim "S-09 sem o papel de serviço: 403 (nem o painel, nem a consulta)" "$(q v16 "select (public.joana_integral_painel('painel','{}') ->> 'status') || '/' || (public.joana_integral_painel('consulta','{}') ->> 'status')")" "403/403"
sim "S-10 anon e authenticated não executam; service_role executa" "$(q v16 "select has_function_privilege('anon','public.joana_integral_painel(text,jsonb)','execute') || '/' || has_function_privilege('authenticated','public.joana_integral_painel(text,jsonb)','execute') || '/' || has_function_privilege('service_role','public.joana_integral_painel(text,jsonb)','execute')")" "false/false/true"
sim "S-11 só leitura: a função é STABLE e o painel não grava nada (transação read only)" "$(q v16 "select provolatile from pg_proc where proname = 'joana_integral_painel'") $(q v16 "begin read only; $SERV select public.joana_integral_painel('painel','{}') ->> 'status'; rollback")" "s 200"
sim "S-12 ambiente sem PTS/regras/demandas: 200 sem as seções; consulta 404" "$(q v16_sem_pts "begin; $SERV select (select string_agg(k, ',' order by k) from jsonb_object_keys(public.joana_integral_painel('painel','{}')) k) || ' ' || (public.joana_integral_painel('consulta','{}') ->> 'status'); rollback")" "em,status 404"
sim "S-13 operação desconhecida: 400" "$(q v16 "begin; $SERV select public.joana_integral_painel('apagar','{}') ->> 'status'; rollback")" "400"
sim "S-14 nada da v1.5 mudou (joana_integral e imagens com o mesmo código)" "$(q v16 "select md5(pg_get_functiondef('public.joana_integral(text,jsonb)'::regprocedure)) || md5(pg_get_functiondef('public.joana_integral_imagens(jsonb)'::regprocedure))")" "$(q ji "select md5(pg_get_functiondef('public.joana_integral(text,jsonb)'::regprocedure)) || md5(pg_get_functiondef('public.joana_integral_imagens(jsonb)'::regprocedure))")"
sim "S-15 reaplicar a v1.6 é inofensivo" "$($PSQL -d v16 -q -v ON_ERROR_STOP=1 -1 -f "$V/joana_integral_v1_6_painel.sql" >/dev/null 2>&1 && echo ok)" "ok"
$PSQL -d v16 -q -v ON_ERROR_STOP=1 -1 -f "$V/joana_integral_v1_6_painel_volta.sql" >/dev/null 2>&1
sim "S-16 volta: a porta some e a v1.5 continua igual" "$(q v16 "select to_regprocedure('public.joana_integral_painel(text,jsonb)') is null") $(q v16 "select md5(pg_get_functiondef('public.joana_integral(text,jsonb)'::regprocedure))" | cut -c1-8)" "t $(q ji "select md5(pg_get_functiondef('public.joana_integral(text,jsonb)'::regprocedure))" | cut -c1-8)"
sim "S-17 sem a v1.5 a v1.6 recusa aplicar" "$($PSQL -q -c 'drop database if exists v16_sem_v15' >/dev/null; $PSQL -q -c 'create database v16_sem_v15 template ji14' >/dev/null; $PSQL -d v16_sem_v15 -q -v ON_ERROR_STOP=1 -1 -f "$V/joana_integral_v1_6_painel.sql" 2>&1 | grep -o 'v1.5 ausente' | head -1)" "v1.5 ausente"
echo "== $ok passaram, $falha falharam"; [ $falha -eq 0 ]

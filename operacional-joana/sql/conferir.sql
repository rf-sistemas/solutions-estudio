-- SÓ LEITURA. Antes de aplicar joana_operacional.sql no HML: todos os itens 'antes' em true. Depois: os itens 'depois' em true.
with precisa(t, c) as (values ('janelas','agentes'),('janelas','escopo'),('janelas','fim'),('janelas','encerrada_em'),('janelas','ordem_id'),('janelas','inicio'),('canais','intervalo_min'),('canais','limite_dia'),('canais','ativo'),('canais','emissor'),('canais','tipo'),
    ('emissores','expira_em'),('emissores','ativo'),('acionamentos_central','resultado'),('acionamentos_central','em'),('ordens','ordem_id'),('ordens','texto'),('ordens','expira_em'),('ordens','criada_em'),('ordem_atividade','id'),('ordem_atividade','detalhe'),('ordem_atividade','em'),
    ('eventos','gravado_em'),('eventos','seq'),('eventos','dados'),('tarefas','bloqueio'),('tarefas','projeto'),('decisoes','detalhe'),('decisoes','decidido_em'),('alertas','em'),('alertas','ordem')),
  falta as (select string_agg(t || '.' || c, ', ') f from precisa p where not exists (select 1 from information_schema.columns i where i.table_schema = 'pts_hml' and i.table_name = p.t and i.column_name = p.c)),
  novas(f) as (values ('public.joana_operacional(jsonb)'), ('pts_hml._joana_limpar(text,int)'), ('pts_hml._joana_nome(text)'), ('pts_hml._joana_xid(xid,bigint)'))
select * from (
  select 1 ordem, 'antes: nenhuma das 4 funções existe' item, (select coalesce(string_agg(f, ', '), 'ausentes') from novas where to_regprocedure(f) is not null) valor, (select bool_and(to_regprocedure(f) is null) from novas) ok
  union all select 2, 'antes: saldo e política da Central', concat_ws(' ', to_regprocedure('pts_hml._central_saldo(text)'), to_regprocedure('pts_hml._central_politica(text)'), to_regprocedure('pts_hml.cfg(text)')),
    to_regprocedure('pts_hml._central_saldo(text)') is not null and to_regprocedure('pts_hml._central_politica(text)') is not null and to_regprocedure('pts_hml.cfg(text)') is not null
  union all select 3, 'antes: tabelas e colunas lidas', coalesce((select 'faltam: ' || f from falta), 'todas'), (select f is null from falta)
  union all select 4, 'antes: fases e eventos só recebem linhas novas (o cursor depende disso)', (select string_agg(tgname, ', ') from pg_trigger where tgname in ('ordem_atividade_imutavel', 'eventos_imutavel') and tgenabled = 'O' and tgrelid in (to_regclass('pts_hml.ordem_atividade'), to_regclass('pts_hml.eventos'))),
    (select count(*) = 2 from pg_trigger where tgname in ('ordem_atividade_imutavel', 'eventos_imutavel') and tgenabled = 'O' and tgrelid in (to_regclass('pts_hml.ordem_atividade'), to_regclass('pts_hml.eventos')))
  union all select 5, 'antes: PostgreSQL 14 ou mais, em UTF8', current_setting('server_version') || ' ' || current_setting('server_encoding'), current_setting('server_version_num')::int >= 140000 and current_setting('server_encoding') = 'UTF8'
  union all select 6, 'antes: papel service_role existe', (select string_agg(rolname, ',') from pg_roles where rolname = 'service_role'), exists (select 1 from pg_roles where rolname = 'service_role')
  union all select 7, 'informativo: ritmo pós-piloto', case when to_regprocedure('pts_hml.d1_sessao_encerrada(text)') is null then 'não instalado' else coalesce(pts_hml.cfg('d1_intervalo_por_conclusao')::text, '?') end, null
  union all select 8, 'informativo: transação aberta mais antiga (o cursor repete linhas enquanto ela durar)', coalesce((select (now() - min(xact_start))::text from pg_stat_activity where backend_xid is not null and pid <> pg_backend_pid()), 'nenhuma'), null
  union all select 9, 'depois: anon e authenticated não executam nenhuma das 4; service_role só a pública', (select string_agg(f, ', ') from novas where to_regprocedure(f) is not null),
    (select case when count(to_regprocedure(f)) = 0 then null else count(to_regprocedure(f)) = 4 and bool_and(not has_function_privilege('anon', to_regprocedure(f), 'execute') and not has_function_privilege('authenticated', to_regprocedure(f), 'execute')
      and has_function_privilege('service_role', to_regprocedure(f), 'execute') = (f like 'public.%')) end from novas)
) z order by ordem;

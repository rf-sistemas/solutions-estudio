-- SÓ LEITURA. Antes de aplicar joana_operacional.sql no HML: todos os itens 'antes' em true. Depois: o item 'depois' em true.
select * from (
  select 1 ordem, 'antes: função ainda não existe' item, coalesce(to_regprocedure('public.joana_operacional(jsonb)')::text, 'ausente') valor, to_regprocedure('public.joana_operacional(jsonb)') is null ok
  union all select 2, 'antes: saldo e política da Central', concat_ws(' ', to_regprocedure('pts_hml._central_saldo(text)'), to_regprocedure('pts_hml._central_politica(text)'), to_regprocedure('pts_hml.cfg(text)')),
    to_regprocedure('pts_hml._central_saldo(text)') is not null and to_regprocedure('pts_hml._central_politica(text)') is not null and to_regprocedure('pts_hml.cfg(text)') is not null
  union all select 3, 'antes: tabelas lidas', (select string_agg(t, ', ') from unnest(array['janelas','canais','emissores','acionamentos_central','ordens','ordem_atividade','eventos','tarefas','decisoes','alertas']) t where to_regclass('pts_hml.' || t) is null),
    (select bool_and(to_regclass('pts_hml.' || t) is not null) from unnest(array['janelas','canais','emissores','acionamentos_central','ordens','ordem_atividade','eventos','tarefas','decisoes','alertas']) t)
  union all select 4, 'antes: colunas lidas', (select count(*)::text from information_schema.columns where table_schema = 'pts_hml' and (table_name, column_name) in (
      ('janelas','agentes'),('janelas','escopo'),('janelas','fim'),('janelas','encerrada_em'),('janelas','ordem_id'),('janelas','inicio'),('canais','intervalo_min'),('canais','limite_dia'),('canais','ativo'),('canais','emissor'),('canais','tipo'),
      ('emissores','expira_em'),('emissores','ativo'),('acionamentos_central','resultado'),('acionamentos_central','em'),('ordens','ordem_id'),('ordens','texto'),('ordens','expira_em'),('ordem_atividade','detalhe'),('eventos','gravado_em'),
      ('tarefas','bloqueio'),('decisoes','decidido_em'),('alertas','em'))),
    (select count(*) = 23 from information_schema.columns where table_schema = 'pts_hml' and (table_name, column_name) in (
      ('janelas','agentes'),('janelas','escopo'),('janelas','fim'),('janelas','encerrada_em'),('janelas','ordem_id'),('janelas','inicio'),('canais','intervalo_min'),('canais','limite_dia'),('canais','ativo'),('canais','emissor'),('canais','tipo'),
      ('emissores','expira_em'),('emissores','ativo'),('acionamentos_central','resultado'),('acionamentos_central','em'),('ordens','ordem_id'),('ordens','texto'),('ordens','expira_em'),('ordem_atividade','detalhe'),('eventos','gravado_em'),
      ('tarefas','bloqueio'),('decisoes','decidido_em'),('alertas','em')))
  union all select 5, 'antes: papel service_role existe', (select string_agg(rolname, ',') from pg_roles where rolname = 'service_role'), exists (select 1 from pg_roles where rolname = 'service_role')
  union all select 6, 'informativo: ritmo pós-piloto', case when to_regprocedure('pts_hml.d1_sessao_encerrada(text)') is null then 'não instalado' else coalesce(pts_hml.cfg('d1_intervalo_por_conclusao')::text, '?') end, null
  union all select 7, 'depois: só service_role executa', coalesce((select proacl::text from pg_proc where oid = to_regprocedure('public.joana_operacional(jsonb)')), 'ausente'),
    case when to_regprocedure('public.joana_operacional(jsonb)') is null then null else not has_function_privilege('anon', 'public.joana_operacional(jsonb)', 'execute') and not has_function_privilege('authenticated', 'public.joana_operacional(jsonb)', 'execute') end
) z order by ordem;

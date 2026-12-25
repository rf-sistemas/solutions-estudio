-- Só leitura. Antes de aplicar: 1 a 4 em t. Depois de aplicar: 5 a 7 também em t.
select 1 item, 'public.pts_hml_joana(text, jsonb) existe' o_que, to_regprocedure('public.pts_hml_joana(text, jsonb)') is not null ok
union all select 2, 'pts_hml.ordens tem ordem_id', exists (select 1 from information_schema.columns where table_schema = 'pts_hml' and table_name = 'ordens' and column_name = 'ordem_id')
union all select 3, 'ordem_id é único em pts_hml.ordens', exists (select 1 from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0] where i.indrelid = to_regclass('pts_hml.ordens') and i.indisunique and i.indnkeyatts = 1 and a.attname = 'ordem_id')
union all select 4, 'joana_op livre, ou já é o desta entrega', to_regnamespace('joana_op') is null or to_regclass('joana_op.operacao') is not null
union all select 5, 'porta public.joana_operacao instalada', to_regprocedure('public.joana_operacao(text, jsonb)') is not null
union all select 6, 'service_role executa a porta', coalesce(has_function_privilege('service_role', to_regprocedure('public.joana_operacao(text, jsonb)'), 'execute'), false)
union all select 7, 'anon e authenticated não executam', not coalesce(has_function_privilege('anon', to_regprocedure('public.joana_operacao(text, jsonb)'), 'execute') or has_function_privilege('authenticated', to_regprocedure('public.joana_operacao(text, jsonb)'), 'execute'), true)
order by 1;

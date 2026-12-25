-- Só leitura. Antes de aplicar: 1 a 3 em t. Depois de aplicar: 4 a 6 também em t.
select 1 item, 'joana_op de identificacao-operacao instalada' o_que, to_regclass('joana_op.operacao') is not null and to_regprocedure('public.joana_operacao(text, jsonb)') is not null ok
union all select 2, 'pts_hml.ordens tem o que a situação da ordem lê', (select count(*) = 5 from information_schema.columns where table_schema = 'pts_hml' and table_name = 'ordens' and column_name in ('id','ordem_id','estado','expira_em','reacionar'))
union all select 3, 'pts_hml.acionamentos_central tem ordem e resultado', (select count(*) = 3 from information_schema.columns where table_schema = 'pts_hml' and table_name = 'acionamentos_central' and column_name in ('id','ordem','resultado'))
union all select 4, 'correção aplicada', to_regprocedure('joana_op.ordem_situacao(text)') is not null and to_regprocedure('joana_op.conferir_em(text)') is not null
union all select 5, 'anon e authenticated não executam a função nova', not coalesce(has_function_privilege('anon', to_regprocedure('joana_op.ordem_situacao(text)'), 'execute') or has_function_privilege('authenticated', to_regprocedure('joana_op.ordem_situacao(text)'), 'execute'), true)
union all select 6, 'service_role segue chegando só pela porta', coalesce(has_function_privilege('service_role', to_regprocedure('public.joana_operacao(text, jsonb)'), 'execute') and not has_schema_privilege('service_role', to_regnamespace('joana_op'), 'usage'), false)
order by 1;

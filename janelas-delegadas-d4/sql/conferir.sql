-- D4 · só leitura, depois de instalar: todas as linhas "t".
select 'porta joana_janelas só para service_role' item, has_function_privilege('service_role', 'public.joana_janelas(text,jsonb)', 'execute') and not has_function_privilege('anon', 'public.joana_janelas(text,jsonb)', 'execute') and not has_function_privilege('authenticated', 'public.joana_janelas(text,jsonb)', 'execute') ok
union all select 'tabelas jd_ fechadas para a chave de serviço', not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'pts_hml' and c.relname ~ '^jd_' and c.relkind = 'r' and has_table_privilege('service_role', c.oid, 'select,insert,update,delete,truncate'))
union all select 'travas ligadas (uma por agente, guarda da delegação, guarda da JANELA/2)', (select count(*) = 3 from pg_trigger where tgname in ('jd_uma_por_agente', 'acionamento_jd', 'acionamento_guarda') and tgenabled = 'O')
union all select 'funções encaixadas sem mudança posterior: ' || funcao, md5(pg_get_functiondef(funcao::regprocedure)) = md5_depois from pts_hml.jd_original
union all select 'no máximo uma janela aberta por agente', not exists (select 1 from pts_hml.janelas j, jsonb_object_keys(j.agentes) k where j.encerrada_em is null group by k having count(*) > 1)
union all select 'rodada agendada', exists (select 1 from cron.job where jobname = 'pts-hml-janelas-delegadas')
union all select 'desligado (esperado logo depois de instalar)', pts_hml.cfg('jd_delegacao')->'ligado' = 'false'::jsonb;

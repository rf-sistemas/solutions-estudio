-- D4 · só leitura, depois de instalar: todas as linhas "t".
select 'porta joana_janelas só para service_role' item, has_function_privilege('service_role', 'public.joana_janelas(text,jsonb)', 'execute') and not has_function_privilege('anon', 'public.joana_janelas(text,jsonb)', 'execute') and not has_function_privilege('authenticated', 'public.joana_janelas(text,jsonb)', 'execute') ok
union all select 'tabelas jd_ fechadas para a chave de serviço', not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'pts_hml' and c.relname ~ '^jd_' and c.relkind = 'r' and has_table_privilege('service_role', c.oid, 'select,insert,update,delete,truncate'))
union all select 'travas ligadas (uma por agente, guarda da delegação, guarda da JANELA/2, espera sem recurso)', (select count(*) = 4 from pg_trigger where tgname in ('jd_uma_por_agente', 'acionamento_jd', 'acionamento_jd_sem_recurso', 'acionamento_guarda') and tgenabled = 'O')
union all select 'funções encaixadas sem mudança posterior: ' || funcao, md5(pg_get_functiondef(funcao::regprocedure)) = md5_depois from pts_hml.jd_original
union all select 'no máximo uma janela aberta por agente', not exists (select 1 from pts_hml.janelas j, jsonb_object_keys(j.agentes) k where j.encerrada_em is null group by k having count(*) > 1)
union all select 'capacidade 24, a de sempre (esperado logo depois de instalar)', pts_hml._jd_capacidade() = 24 and pts_hml._jd_capacidade_janela() = 12
union all select 'nenhuma política acima da capacidade ligada', not exists (select 1 from jsonb_object_keys(pts_hml.cfg('central_politica')) k where pts_hml._central_politica(k) is null)
union all select 'janela conferida no banco (D1) lê 3 algarismos, se instalada', to_regprocedure('pts_hml.d1_janela_pares(text)') is null or exists (select 1 from pts_hml.jd_original where funcao = 'pts_hml.d1_janela_pares(text)')
union all select 'rodada agendada', exists (select 1 from cron.job where jobname = 'pts-hml-janelas-delegadas')
union all select 'desligado (esperado logo depois de instalar)', pts_hml.cfg('jd_delegacao')->'ligado' = 'false'::jsonb;

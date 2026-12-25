-- Depois de limites.sql. SÓ LEITURA. Toda linha com ok = false pede parada; ok vazio é só informação para comparar com o que se espera do HML.
with l as (select pts_hml._central_limites() x), a as (select e from l, jsonb_array_elements(l.x->'agentes') e)
select 1 n, 'formato CENTRAL-LIMITES/1' item, (select x->>'v' from l) valor, (select x->>'v' = 'CENTRAL-LIMITES/1' from l) ok
union all select 2, 'ciclo lido da agenda', (select (x->'ciclo')::text from l), (select x->'ciclo'->>'periodo_s' is not null and x->'ciclo'->>'acionamento_apos_s' is not null from l)
union all select 3, 'todo canal na lista', (select count(*)::text from a), (select count(*) from a) = (select count(*) from pts_hml.canais)
union all select 4, 'nenhum valor sem leitura (null)', (select count(*)::text from a, jsonb_each(a.e) k where k.value = 'null'), not exists (select 1 from a, jsonb_each(a.e) k where k.value = 'null')
union all select 5, 'valores: ' || (e->>'agente'), e::text, null from a
union all select 6, 'só service_role executa', null, has_function_privilege('service_role', 'public.painel_operacional(jsonb)', 'execute') and not has_function_privilege('anon', 'public.painel_operacional(jsonb)', 'execute') and not has_function_privilege('authenticated', 'public.painel_operacional(jsonb)', 'execute')
union all select 7, 'central_ciclo (md5 no HML em 19/12: b847cf5afd2130c341496296dbf256da)', (select md5(prosrc) from pg_proc where oid = 'pts_hml.central_ciclo()'::regprocedure), null
order by 1, 2;

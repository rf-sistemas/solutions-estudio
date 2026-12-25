-- D4 · conferência de leitura_ritmo.sql. SÓ LEITURA. Colunas: item | o quê | esperado antes/depois | ok (t/f).
-- Antes de aplicar: 1 a 5 = t, 6 = t, 7 = f. Depois: 1 a 5 = t, 6 = f, 7 = t, 8 = t. Depois da volta: como antes.
-- O item 8 é a divergência em si: antes de aplicar dá f quando algum agente está com a sessão encerrada comprovada; senão, já dá t.
begin transaction read only;
with f as (select (select md5(prosrc) from pg_proc where oid = to_regprocedure('public.pts_central_leitura(text,jsonb)')) as md5, to_regprocedure('pts_hml.d4_intervalo_informado(text,integer)') as aux)
select 1, 'ritmo instalado (d1_sessao_encerrada, d1_no_intervalo)', 't/t', to_regprocedure('pts_hml.d1_sessao_encerrada(text)') is not null and to_regprocedure('pts_hml.d1_no_intervalo(text,timestamptz,integer)') is not null
union all select 2, 'painel informa o intervalo pela regra do ritmo', 't/t', position($a$'intervalo_min',case when pts_hml.d1_sessao_encerrada(cc.agente) then 0 else cc.intervalo_min end$a$ in pg_get_functiondef(to_regprocedure('public.pts_central(text,jsonb)'))) > 0
union all select 3, 'ritmo ligado', 't/t', pts_hml.cfg('d1_intervalo_por_conclusao') is not distinct from 'true'::jsonb
union all select 4, 'pts_central_leitura: só leitura, definidora, do postgres', 't/t', exists (select 1 from pg_proc where oid = to_regprocedure('public.pts_central_leitura(text,jsonb)') and provolatile = 's' and prosecdef and proowner = 'postgres'::regrole)
union all select 5, 'permissão só da service_role', 't/t', has_function_privilege('service_role', 'public.pts_central_leitura(text,jsonb)', 'execute') and not has_function_privilege('anon', 'public.pts_central_leitura(text,jsonb)', 'execute') and not has_function_privilege('authenticated', 'public.pts_central_leitura(text,jsonb)', 'execute')
union all select 6, 'texto original (504edc64…), sem a correção', 't/f', f.md5 = '504edc64057902560cc95b385a5586bd' and f.aux is null from f
union all select 7, 'correção instalada, auxiliar sem permissão para ninguém', 'f/t', coalesce(f.md5 = 'c72f384a4850baec3b717daf244393af' and not has_function_privilege('service_role', f.aux, 'execute') and not has_function_privilege('anon', f.aux, 'execute') and not has_function_privilege('authenticated', f.aux, 'execute'), false) from f
union all select 8, 'leitura = painel, agente a agente: ' || string_agg(l->>'agente' || ' ' || (l->>'intervalo_min') || '/' || (p->>'intervalo_min'), ', ' order by l->>'agente'), '-/t', bool_and(l->'intervalo_min' = p->'intervalo_min')
  from jsonb_array_elements(public.pts_central_leitura('janela', '{"dias": 1}')->'canais') l full join jsonb_array_elements(public.pts_central('painel', '{"dias": 1}')->'canais') p on p->>'agente' = l->>'agente'
order by 1;
rollback;

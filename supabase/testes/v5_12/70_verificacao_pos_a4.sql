-- ORD-20261216-QB798VR7 · verificação PÓS-MIGRAÇÃO da A4 (v5.12 + v5.13) no pts_hml de HOMOLOGAÇÃO. SÓ LEITURA: roda numa transação
-- "read only" que termina em rollback; não grava nada. Quem roda: o Renato (ou executor autorizado) no SQL Editor do projeto hml,
-- DEPOIS de aplicar a A4. Cada linha deve dar ok = true. Uma linha false = parar e fazer a volta (od016_v5_13_volta → od016_v5_12_volta).
begin transaction read only;
select 'v5.12 portas novas'        as item, (to_regprocedure('public.pts_central_v512(text,jsonb)') is not null
                                            and to_regprocedure('pts_hml._recusa_comprovada(integer)') is not null
                                            and to_regprocedure('pts_hml._fila_consumo(text,timestamp with time zone)') is not null
                                            and to_regclass('pts_hml.fila_intervalo') is not null) as ok
union all select 'v5.13 portas novas', (to_regprocedure('pts_hml.registrar_maestro(text,text,integer,text,text,text,text,text,jsonb)') is not null
                                        or exists (select 1 from pg_proc where proname = 'registrar_maestro' and pronamespace = 'pts_hml'::regnamespace))
                                       and to_regclass('pts_hml.eventos_maestro') is not null and to_regclass('pts_hml.maestro_ancoras') is not null
union all select 'A-01 504 é ambíguo',  pts_hml._recusa_comprovada(504) = false
union all select 'A-01 503 é recusa',   pts_hml._recusa_comprovada(503) = true
union all select 'A-01 408 é ambíguo',  pts_hml._recusa_comprovada(408) = false
union all select 'nada novo exposto: v512 fora do service_role', not has_function_privilege('service_role', 'public.pts_central_v512(text,jsonb)', 'execute')
union all select 'nada novo exposto: anon sem pts_central',      not has_function_privilege('anon', 'public.pts_central(text,jsonb)', 'execute')
union all select 'nada novo exposto: authenticated sem pts_central', not has_function_privilege('authenticated', 'public.pts_central(text,jsonb)', 'execute')
union all select 'porta antiga mantida: service_role com pts_central', has_function_privilege('service_role', 'public.pts_central(text,jsonb)', 'execute')
union all select 'RLS ligada na fila e no MAESTRO', (select bool_and(relrowsecurity) from pg_class where oid in
                                              ('pts_hml.fila_intervalo'::regclass, 'pts_hml.eventos_maestro'::regclass, 'pts_hml.maestro_ancoras'::regclass))
union all select 'TRUNCATE recusado (gatilhos)', (select count(*) = 3 from pg_trigger t where not t.tgisinternal and (t.tgtype & 32) = 32 and t.tgrelid in
                                              ('pts_hml.fila_intervalo'::regclass, 'pts_hml.eventos_maestro'::regclass, 'pts_hml.maestro_ancoras'::regclass))
union all select 'fila vazia logo após aplicar (nada em voo)', not exists (select 1 from pts_hml.fila_intervalo where estado in ('pendente','disparando'))
union all select 'v5.14 (T3) NÃO aplicada na A4', to_regprocedure('pts_hml._central_resultado_v512(bigint,integer,text)') is null
union all select 'v5.15 (A5) NÃO aplicada na A4', to_regprocedure('public.pts_central_v515(text,jsonb)') is null
union all select 'MAESTRO íntegro na DEV102', coalesce((pts_hml.maestro_conferir('TSK-20261213-DEV102')->>'integra')::boolean, false);
-- a central de antes segue igual (só leitura): a lista de reacionamento continua respondendo
select 'reacionar_lista responde' as item, jsonb_typeof(public.pts_central_v57('reacionar_lista', '{}'::jsonb)) = 'array' as ok;
rollback;

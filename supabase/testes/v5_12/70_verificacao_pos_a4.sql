-- Verificação PÓS-A4 (v5.12 + v5.13) no pts_hml de HOMOLOGAÇÃO — UMA ÚNICA CONSULTA (R-1, nota 158).
-- Quem roda: o Renato, no SQL Editor do projeto hml, DEPOIS de aplicar a A4. Cole e execute; aparecem 16 linhas.
-- Resultado esperado: as 16 linhas com ok = true e a coluna "total" = "16 de 16". Qualquer false = parar e fazer a volta
-- (od016_v5_13_volta.sql e depois od016_v5_12_volta.sql).
-- Só leitura: é um único SELECT. As funções chamadas não gravam: maestro_conferir é STABLE (só lê) e
-- pts_central_v57('reacionar_lista') só faz SELECT (v5.11/v5.12). Nada é alterado.
with v(n, item, ok) as (values
  ( 1, 'v5.12 portas novas', to_regprocedure('public.pts_central_v512(text,jsonb)') is not null
        and to_regprocedure('pts_hml._recusa_comprovada(integer)') is not null
        and to_regprocedure('pts_hml._fila_consumo(text,timestamp with time zone)') is not null
        and to_regclass('pts_hml.fila_intervalo') is not null),
  ( 2, 'v5.13 portas novas', exists (select 1 from pg_proc where proname = 'registrar_maestro' and pronamespace = 'pts_hml'::regnamespace)
        and to_regclass('pts_hml.eventos_maestro') is not null and to_regclass('pts_hml.maestro_ancoras') is not null),
  ( 3, 'A-01 504 é ambíguo', pts_hml._recusa_comprovada(504) = false),
  ( 4, 'A-01 503 é recusa',  pts_hml._recusa_comprovada(503) = true),
  ( 5, 'A-01 408 é ambíguo', pts_hml._recusa_comprovada(408) = false),
  ( 6, 'nada novo exposto: v512 fora do service_role', not has_function_privilege('service_role', 'public.pts_central_v512(text,jsonb)', 'execute')),
  ( 7, 'nada novo exposto: anon sem pts_central', not has_function_privilege('anon', 'public.pts_central(text,jsonb)', 'execute')),
  ( 8, 'nada novo exposto: authenticated sem pts_central', not has_function_privilege('authenticated', 'public.pts_central(text,jsonb)', 'execute')),
  ( 9, 'porta antiga mantida: service_role com pts_central', has_function_privilege('service_role', 'public.pts_central(text,jsonb)', 'execute')),
  (10, 'RLS ligada na fila e no MAESTRO', (select bool_and(relrowsecurity) from pg_class where oid in
        ('pts_hml.fila_intervalo'::regclass, 'pts_hml.eventos_maestro'::regclass, 'pts_hml.maestro_ancoras'::regclass))),
  (11, 'TRUNCATE recusado (gatilhos)', (select count(*) = 3 from pg_trigger t where not t.tgisinternal and (t.tgtype & 32) = 32 and t.tgrelid in
        ('pts_hml.fila_intervalo'::regclass, 'pts_hml.eventos_maestro'::regclass, 'pts_hml.maestro_ancoras'::regclass))),
  (12, 'fila vazia logo após aplicar (nada em voo)', not exists (select 1 from pts_hml.fila_intervalo where estado in ('pendente','disparando'))),
  (13, 'v5.14 (T3) NÃO aplicada na A4', to_regprocedure('pts_hml._central_resultado_v512(bigint,integer,text)') is null),
  (14, 'v5.15 (A5) NÃO aplicada na A4', to_regprocedure('public.pts_central_v515(text,jsonb)') is null),
  (15, 'MAESTRO íntegro na DEV102', coalesce((pts_hml.maestro_conferir('TSK-20261213-DEV102')->>'integra')::boolean, false)),
  (16, 'central de antes responde (reacionar_lista)', jsonb_typeof(public.pts_central_v57('reacionar_lista', '{}'::jsonb)) = 'array'))
select n, item, coalesce(ok, false) as ok,
       count(*) filter (where coalesce(ok, false)) over () || ' de ' || count(*) over () as total
from v order by n;

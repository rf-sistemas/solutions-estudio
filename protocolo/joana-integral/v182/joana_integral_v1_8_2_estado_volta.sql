-- Volta da v1.8.2 (banco): tira a função. A Edge volta para a v1.8.1 (824ca80) no mesmo passo — sem a função, a v1.8.2 também funciona (diz "indisponível").
begin;
drop function if exists public.joana_integral_estado(jsonb);
commit;

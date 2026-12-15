-- Volta da v5.11 e reaplicação (roda depois de 10_testes_v5_11.sql, no mesmo banco).
\set ON_ERROR_STOP 1
\set QUIET 1
create or replace function pg_temp.ok(c boolean, nome text) returns void language plpgsql as $$
begin if c is not true then raise exception 'FALHOU: %', nome; end if; raise notice 'ok - %', nome; end $$;
\ir ../../procedimentos/od016_v5_11_volta.sql
select pg_temp.ok(to_regprocedure('public.pts_central_v511(text,jsonb)') is null and to_regclass('pts_hml.central_travas') is null, 'volta: porta e travas removidas');
select pg_temp.ok(to_regprocedure('public.pts_central_v510(text,jsonb)') is null and to_regprocedure('public.pts_central_v57_base(text,jsonb)') is null
  and position('pts_central_v511' in (select prosrc from pg_proc where oid = 'public.pts_central(text,jsonb)'::regprocedure)) = 0, 'volta: pts_central e pts_central_v57 voltam a ser as originais');
select pg_temp.ok(has_function_privilege('service_role', 'public.pts_central(text, jsonb)', 'execute') and not has_function_privilege('authenticated', 'public.pts_central(text, jsonb)', 'execute'), 'volta: permissões originais');
select pg_temp.ok(to_regclass('pts_hml.central_mensagens_hist') is not null and (select count(*) > 0 from pts_hml.central_mensagens_hist), 'volta: histórico de mensagens preservado');
select pg_temp.ok(public.pts_central_v57('conferir_fases', '{"codigo":"ORD-20261215-T1AAAAAA"}')->>'integra' = 'true', 'volta: ordem criada sob a v5.11 continua íntegra na conferência da v5.7');
select pg_temp.ok(position('[âncora:' in (select prosrc from pg_proc where proname = '_central_impedir')) = 0, 'volta: _central_impedir é o texto da v5.10');
select pg_temp.ok(pts_hml.central_ciclo() ? 'reacionar', 'volta: ciclo da v5.7 roda');
select pg_temp.ok(public.pts_central('acionar_checar', jsonb_build_object('id', (select id from pts_hml.ordens where ordem_id = 'ORD-20261215-T5HHHHHH'))) ? 'acionar', 'volta: cancela da v5.10 responde');
\ir ../../pts_hml_v5_11_central_fila.sql
select pg_temp.ok(to_regprocedure('public.pts_central_v511(text,jsonb)') is not null and to_regclass('pts_hml.central_travas') is not null, 'reaplicação da v5.11 depois da volta (idempotente)');
\echo FIM_VOLTA_OK

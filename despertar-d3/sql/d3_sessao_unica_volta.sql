-- VOLTA de d3_sessao_unica.sql. Só com o D3 bloqueado e a guarda do despertar já retirada: sem a barreira, o disparo automático reabre o A-1.
-- As recusas guardadas não são apagadas: a tabela só sai se estiver vazia.
begin;
do $$ begin
  if to_regprocedure('pts_hml.d3_executar_sessao(jsonb)') is null then raise exception 'PARAR: não está instalado'; end if;
  if pts_hml.cfg('d3_despertar') is not null or (pts_hml._central_politica('desenvolvedor-3')->>'bloqueado')::boolean is distinct from true then
    raise exception 'PARAR: aplique antes d3_despertar_volta.sql'; end if;
  execute replace(pg_get_functiondef('public.pts_d3(text,jsonb)'::regprocedure), 'return pts_hml.d3_executar_sessao(p);', 'return pts_hml.d3_executar(p);');
  if (select md5(prosrc) from pg_proc where oid = 'public.pts_d3(text,jsonb)'::regprocedure) <> 'f40eff6b995fd15a79405173138dd149' then raise exception 'PARAR: pts_d3 não voltou à versão conferida'; end if;
end $$;
select cron.unschedule(jobid) from cron.job where jobname = 'pts-hml-d3-parada';
drop trigger d3_fase_da_dona on pts_hml.ordem_atividade;
drop function pts_hml._d3_fase_da_dona();
drop function pts_hml.d3_parada_ciclo();
drop function pts_hml.d3_executar_sessao(jsonb);
drop function pts_hml._d3_sessao_dona(text, text);
delete from pts_hml.config where chave = 'd3_parada_min';
do $$ begin if not exists (select 1 from pts_hml.d3_concorrentes) then drop table pts_hml.d3_concorrentes; end if; end $$;
commit;

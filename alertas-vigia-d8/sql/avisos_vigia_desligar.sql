-- D8 · desliga os avisos na hora e encerra os que ainda não chegaram à Joana. O que ela já recebeu fica no histórico do D1.
-- A vigia do D7, o despertar do D1 e os avisos de mensagem e de desenvolvedor não são afetados. Pode ser rodado de novo.
begin;
select cron.unschedule(jobname) from cron.job where jobname = 'd8-avisos-vigia';
delete from pts_hml.config where chave = 'd8_avisos_vigia';
do $$ begin if to_regprocedure('vigia_d8.encerrar_envios()') is not null then perform vigia_d8.encerrar_envios(); end if; end $$;
commit;

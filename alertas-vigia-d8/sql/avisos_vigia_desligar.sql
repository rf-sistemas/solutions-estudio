-- D8 · desliga os avisos na hora. A vigia do D7, o despertar do D1 e o que estiver em andamento não são afetados.
begin;
select cron.unschedule(jobname) from cron.job where jobname = 'd8-avisos-vigia';
delete from pts_hml.config where chave = 'd8_avisos_vigia';
commit;

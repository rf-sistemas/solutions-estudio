-- D4 · volta só de retomada_nativa.sql (a volta geral também a remove).
begin;
select cron.unschedule(jobid) from cron.job where jobname = 'pts-hml-janelas-retomada';
drop function if exists pts_hml.jd_chamar_nativa(); drop function if exists public.joana_janelas_retomada(text);
commit;

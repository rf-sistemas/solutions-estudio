-- D7 · desliga a vigia na hora. Nada em andamento é afetado; as quedas deixam de ser recuperadas sozinhas.
begin;
select cron.unschedule(jobname) from cron.job where jobname = 'pts-hml-d7-vigia';
delete from pts_hml.config where chave = 'd7_vigia';
commit;

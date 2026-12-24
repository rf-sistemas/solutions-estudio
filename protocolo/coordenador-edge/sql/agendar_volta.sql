-- Volta de agendar.sql: tira só a agenda do coordenador. Não falha se ela já não existir.
select cron.unschedule(jobid) from cron.job where jobname = 'joana-coordenador-agenda';

-- Reversão do registro v5.2 (vigia M-09): desliga a agenda e remove a função. Nada mais muda.
select cron.unschedule('pts-hml-vigia') where exists (select 1 from cron.job where jobname = 'pts-hml-vigia');
drop function if exists pts_hml.vigia_sem_resposta();
delete from pts_hml.config where chave in ('vigia_sem_resposta_min','vigia_reenvios_max');

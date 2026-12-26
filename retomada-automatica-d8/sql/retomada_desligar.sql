-- D8 · desliga na hora e encerra o que ainda não chegou à Joana. Os outros eventos dela não são afetados. Pode ser rodado de novo.
begin;
select cron.unschedule(jobname) from cron.job where jobname = 'd8-retomada';
delete from pts_hml.config where chave = 'd8_retomada';
do $$ declare antes text := current_setting('lock_timeout'); begin
  if to_regprocedure('retomada_d8.ciclo()') is null then return; end if;
  perform pg_advisory_xact_lock(hashtext('d8-retomada'));   -- espera o ciclo em curso
  -- espera, por milissegundos, a nova tentativa do D1 que estiver no meio; se não vier em 3 s, encerra mesmo assim
  begin set local lock_timeout = '3s'; lock table prova_eventos.envios in access exclusive mode; exception when lock_not_available then null; end;
  perform set_config('lock_timeout', antes, true);
  perform retomada_d8.encerrar(id, 'retomada automática desligada') from retomada_d8.avisos;
end $$;
commit;

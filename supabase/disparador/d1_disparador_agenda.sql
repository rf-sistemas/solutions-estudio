-- DEV102 · agenda do disparador (pg_cron + pg_net, a cada 5 min). PREPARADO, NÃO APLICADO. Só depois de: d1_disparador.sql aplicado,
-- Edge joana-disparador implantada com os segredos, chave própria na delegação assinada pelo Renato e ensaio no HML aprovado.
-- O segredo de chamada fica no Vault (nome 'disparador_chamada'), criado pelo Renato; a agenda só o lê na hora da chamada.
-- Mesmo agendado, nada acontece enquanto config.d4_disparador.ligado não for true (interruptor) e não houver JANELA/2 com escopo.
-- Volta: select cron.unschedule(jobid) from cron.job where jobname = 'joana-disparador';
select cron.unschedule(jobid) from cron.job where jobname = 'joana-disparador';
select cron.schedule('joana-disparador', '*/5 * * * *', $c$select net.http_post(
  url := 'https://lxotkjkthjviuectamtl.supabase.co/functions/v1/joana-disparador',
  body := '{}'::jsonb,
  headers := jsonb_build_object('Content-Type', 'application/json',
    'x-disparador', (select decrypted_secret from vault.decrypted_secrets where name = 'disparador_chamada')),
  timeout_milliseconds := 60000)$c$);

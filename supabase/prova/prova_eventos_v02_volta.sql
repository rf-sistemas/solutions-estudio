-- Volta da v0.2: desliga a agenda, tira o ciclo e devolve a função da P0 (prova_eventos_p0.sql). Assinaturas, envios e registro ficam (histórico).
do $$ begin if to_regclass('cron.job') is not null and exists (select 1 from cron.job where jobname = 'eventos-estudio') then perform cron.unschedule('eventos-estudio'); end if; end $$;
drop function if exists public.prova_eventos_ciclo();
-- em seguida: \i supabase/prova/prova_eventos_p0.sql  (recria public.prova_eventos sem as operações da v0.2)

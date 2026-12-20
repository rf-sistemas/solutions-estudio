-- Volta do d1_disparador.sql: remove o gatilho de guarda, as funções, a tabela da vez e a chave de configuração. Repetível.
-- Ordens já emitidas pelo joana-disparador ficam (histórico). Sem o gatilho, o que impede ordem nova desse emissor é a delegação:
-- revogar a chave jdisp1 (roteiro §4) junto com a volta.
-- Os alertas gravados na vigência (tipo 'disparador') ficam: pts_hml.alertas é histórico imutável por desenho.
begin;
drop trigger if exists d1_disparador_guarda on pts_hml.ordens;
drop function if exists pts_hml._d1_disparador_guarda();
drop function if exists pts_hml._d1_disparador_emitir(jsonb);
drop function if exists public.pts_disparador(text, jsonb);
drop table if exists pts_hml.disparador_vez;
delete from pts_hml.config where chave = 'd4_disparador';
commit;
-- 0.3.2 (D3 98ab274 Q4): a volta também tira a agenda, se existir (repetível; sem pg_cron, não faz nada)
do $$ begin
  if to_regclass('cron.job') is not null and exists (select 1 from cron.job where jobname = 'joana-disparador') then perform cron.unschedule('joana-disparador'); end if;
end $$;

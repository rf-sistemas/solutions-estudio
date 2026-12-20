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

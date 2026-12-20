-- Volta do d1_disparador.sql: remove a função e a tabela da vez e a chave de configuração. Repetível.
-- Os alertas gravados na vigência (tipo 'disparador') ficam: pts_hml.alertas é histórico imutável por desenho.
begin;
drop function if exists public.pts_disparador(text, jsonb);
drop table if exists pts_hml.disparador_vez;
delete from pts_hml.config where chave = 'd4_disparador';
commit;

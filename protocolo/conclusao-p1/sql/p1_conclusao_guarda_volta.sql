-- D1 · volta da P-1: tira o gatilho e a função. Não mexe em ordem, atividade nem em outra função. Pode rodar mais de uma vez.
begin;
set local lock_timeout = '3s';
drop trigger if exists guarda_conclusao_p1 on pts_hml.ordem_atividade;
drop function if exists pts_hml.d1_conclusao_guarda();
commit;

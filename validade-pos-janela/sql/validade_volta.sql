-- Volta de validade.sql: tira o gatilho e a função. A Edge volta para a v29 (2229d99 / 5a8cf35) no mesmo passo. Se a P-1 também for sair, esta volta vem ANTES da dela.
begin;
drop trigger if exists d1_fase_na_validade on pts_hml.ordem_atividade;
drop function if exists pts_hml.d1_fase_na_validade();
commit;

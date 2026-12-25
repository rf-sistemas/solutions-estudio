-- Volta de pn10.sql (só ela; PN-05b não é tocada).
begin;
drop trigger if exists d1_sessao_efetiva on pts_hml.ordem_atividade;
drop function if exists pts_hml.d1_sessao_efetiva();
drop function if exists pts_hml.d1_sessao_chave(text, text);
commit;

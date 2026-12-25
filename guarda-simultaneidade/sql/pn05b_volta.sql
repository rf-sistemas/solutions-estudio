-- Volta de pn05b.sql (só ela; PN-10 não é tocada).
begin;
drop trigger if exists d1_acionamento_exclusivo on pts_hml.acionamentos_central;
drop trigger if exists d1_retomada_mantem_marca on pts_hml.ordens;
drop trigger if exists d1_retomada_limpa on pts_hml.ordens;
drop function if exists pts_hml.d1_acionamento_exclusivo();
drop function if exists pts_hml.d1_retomada_mantem_marca();
drop function if exists pts_hml.d1_retomada_limpa_grava();
drop function if exists pts_hml.d1_vaga_ocupada(text, bigint, boolean);
drop table if exists pts_hml.d1_retomada_limpa;
commit;

-- Volta de pn05b.sql (só ela; PN-10 não é tocada).
begin;
drop trigger if exists d1_acionamento_exclusivo on pts_hml.acionamentos_central;
drop function if exists pts_hml.d1_acionamento_exclusivo();
commit;

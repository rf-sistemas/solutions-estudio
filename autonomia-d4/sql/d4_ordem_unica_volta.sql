-- D4 · volta do complemento H-3 (d4_ordem_unica.sql): o gatilho e a função dele, sozinhos (mantém as 4 funções do D4).
-- G-3 (v16 final): sql/d4_volta.sql já derruba os dois primeiro; a ordem entre os dois arquivos deixou de importar.
begin;
drop trigger if exists d4_ordem_unica on pts_hml.ordens;
drop function if exists pts_hml.d4_ordem_unica();
drop trigger if exists d4_ordem_unica_volta_a_viver on pts_hml.ordens;   -- S20-2
drop function if exists pts_hml.d4_ordem_reativa();
commit;

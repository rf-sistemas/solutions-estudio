-- Volta do p3-nota-sol.sql: remove o gatilho e a função. Nada mais muda. Idempotente.
begin;
drop trigger if exists evento_sol_participante on pts_hml.eventos;
drop function if exists pts_hml._evento_sol_participante();
commit;

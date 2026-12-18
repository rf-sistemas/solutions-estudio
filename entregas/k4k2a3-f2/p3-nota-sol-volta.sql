-- Volta do p3-nota-sol.sql (v3): remove os dois gatilhos e as duas funções. Nada mais muda. Idempotente.
begin;
drop trigger if exists evento_sol_participante on pts_hml.eventos;
drop function if exists pts_hml._evento_sol_participante();
drop trigger if exists tarefa_sol_so_painel on pts_hml.tarefas;
drop function if exists pts_hml._tarefa_sol_so_painel();
commit;

-- D4 · volta de d4_projeto_repositorio.sql (S20-1, barreiras no banco). Idempotente; não toca dado.
begin;
drop trigger if exists d4_projeto_auditar on pts_hml.ordens;
drop trigger if exists d4_projeto_entrega on pts_hml.ordem_atividade;
drop function if exists pts_hml.d4_projeto_guarda();
drop function if exists pts_hml.d4_repo_incompativel(text, text);
commit;

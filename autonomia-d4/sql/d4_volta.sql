-- D4 · volta das propostas (H-4 + G-3): as QUATRO funções de d4_fila_classificada.sql e d4_central_seguro.sql e, se existir, o gatilho
-- opcional d4_ordem_unica e a função dele (d4_ordem_unica.sql) — primeiro o gatilho, para nenhuma ordem de volta deixar dependência órfã.
-- Não toca dado, ordem, atividade, política, credencial nem função da Central. Idempotente.
begin;
drop trigger if exists d4_ordem_unica on pts_hml.ordens;
drop trigger if exists d4_ordem_unica_volta_a_viver on pts_hml.ordens;
drop trigger if exists d4_projeto_auditar on pts_hml.ordens;
drop trigger if exists d4_projeto_entrega on pts_hml.ordem_atividade;
drop function if exists pts_hml.d4_ordem_reativa();
drop function if exists pts_hml.d4_projeto_guarda();
drop function if exists pts_hml.d4_repo_incompativel(text, text);
drop function if exists pts_hml.d4_ordem_unica();
drop function if exists public.pts_central_d4(text, jsonb);
drop function if exists public.pts_central_fila(jsonb);
drop function if exists pts_hml.d4_fila_classificada(timestamptz);
drop function if exists pts_hml.d4_finalidade(text, text);
drop function if exists pts_hml.d4_repos_do_projeto(text);
commit;

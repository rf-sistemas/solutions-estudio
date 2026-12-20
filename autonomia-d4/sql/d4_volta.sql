-- D4 · volta das propostas (H-4): as QUATRO funções criadas por d4_fila_classificada.sql e d4_central_seguro.sql, e só elas.
-- Não toca dado, ordem, atividade, política, credencial nem função da Central. Se d4_ordem_unica.sql (H-3) foi aplicado, rode antes a volta dele.
begin;
drop function if exists public.pts_central_d4(text, jsonb);
drop function if exists public.pts_central_fila(jsonb);
drop function if exists pts_hml.d4_fila_classificada(timestamptz);
drop function if exists pts_hml.d4_finalidade(text, text);
commit;

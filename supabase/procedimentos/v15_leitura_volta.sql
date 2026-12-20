-- Volta da leitura do mcp-estudio v15 (supabase/pts_hml_v15_leitura_mcp.sql): só remove a função de leitura. Nenhum dado é tocado.
-- Fazer DEPOIS de voltar a função mcp-estudio para a v14 (a v14 não usa esta função).
drop function if exists public.pts_central_leitura(text, jsonb);

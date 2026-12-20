-- Volta do pts_hml_v17_avisos.sql: só a função de leitura. Repetível; nada mais a desfazer.
drop function if exists public.pts_central_avisos(jsonb);
drop function if exists pts_hml._json_seguro(text);

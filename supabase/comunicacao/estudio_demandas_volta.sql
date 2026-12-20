-- Volta do estudio_demandas.sql: só as funções. Demandas e eventos gravados ficam (histórico); os alertas são imutáveis por desenho.
drop function if exists public.estudio_demanda_abrir(jsonb);
drop function if exists public.estudio_demanda_responder(bigint, text);
drop function if exists public.estudio_demanda_ler(bigint);
drop function if exists public._estudio_quem();

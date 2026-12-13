-- SOL · ROLLBACK do mcp-estudio v3 (OD 011). Volta o banco exatamente ao estado de antes do mcp_estudio_v3.sql.
-- Ordem da volta: (1) republicar o código ativo salvo em functions/mcp-estudio-ativo/index.ts; (2) aplicar este arquivo.
-- Seguro: o código antigo não usa nenhum destes objetos. Os registros de mcp_log/mcp_acessos não são tocados (só as colunas novas).
drop function if exists public.mcp_reservar(uuid, int, int, int, int);
drop table if exists public.mcp_taxa;
alter table public.mcp_acessos drop constraint if exists mcp_acessos_nivel_check;
alter table public.mcp_acessos drop column if exists ferramentas;
alter table public.mcp_acessos drop column if exists nivel;

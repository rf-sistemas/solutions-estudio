-- Reversão do registro v5.6 (ordens assinadas): volta pts_central/central_ciclo da v5.5 rodando de novo supabase/pts_hml_v5_5_central.sql
-- (as colunas novas ficam, sem efeito). Depois: pts-hml v2.8 (732d6f4) e mcp-estudio v2.2 (1748e7f).
-- Antes de reverter, confira que os canais continuam desligados.
select agente, ativo from pts_hml.canais;

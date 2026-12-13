-- Reversão do registro v5.5 (central de acionamento). Depois: pts-hml v2.7 (cea1201) e mcp-estudio v2.1 (882ae3c).
select cron.unschedule(jobid) from cron.job where jobname = 'pts-hml-central';
drop function if exists public.pts_central(text, jsonb);
drop function if exists pts_hml.central_ciclo();
drop function if exists pts_hml.central_acionar(bigint);
-- as tabelas ficam (histórico imutável das ordens); para apagar de vez: drop table pts_hml.ordem_atividade, pts_hml.acionamentos_central, pts_hml.ordens, pts_hml.canais;
update pts_hml.agentes set emissor = 'ia-propria' where id = 'desenvolvedor-2' and emissor = 'd2-hml';

-- D4 · Demanda nº 20 — VOLTA de d4_joana_estudio.sql. Remove só o que a proposta criou.
-- As linhas que a proposta gravou em public.demandas (origem = 'estudio') e public.demanda_eventos ficam: são o histórico que a Joana
-- já leu. Para apagá-las também (só se o Renato decidir), há o bloco comentado no fim.
drop function if exists public.estudio_joana(text, jsonb);
drop function if exists public.estudio_joana_monitor(int);   -- v5.3 (o papel sem login estudio_monitor_leitura fica; drop role é decisão do Renato)
drop schema if exists estudio_joana cascade;
-- delete from public.demanda_eventos where demanda in (select id from public.demandas where origem = 'estudio');
-- delete from public.demandas where origem = 'estudio';

-- Volta da v1.6 → v1.5: só apaga a porta de leitura do painel. Nada mais foi criado ou alterado pela v1.6.
begin;
drop function if exists public.joana_integral_painel(text, jsonb);
commit;

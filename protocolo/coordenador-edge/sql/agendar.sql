-- Recuperação agendada do coordenador (D1, ORD-20261224-62JH7Y5P) — LABORATÓRIO, NÃO APLICADO. Volta: agendar_volta.sql.
-- Antes: protecao.sql. Cada tique pede uma ficha e chama; sem ficha a função não faz a rodada, então chamar o endereço de fora não adianta.
-- Uma chamada a cada 5 min à MESMA função da campainha, em /agenda. A função toma a mesma vez exclusiva: não é outro despachante.
-- Só chama com config.d4_acionamento ligado e com a url da própria plataforma em config.d1_continuacao (a mesma da campainha).
begin;
do $$ begin
  if to_regprocedure('public.pts_d1_continuacao(text,jsonb)') is null then raise exception 'falta a continuação por eventos (continuacao_eventos.sql)'; end if;
  if to_regprocedure('pts_hml.d1_co_pedir(text)') is null then raise exception 'falta a proteção das chamadas (protecao.sql)'; end if;
  if exists (select 1 from cron.job where jobname = 'joana-coordenador-agenda') then raise exception 'a agenda do coordenador já existe'; end if;
end $$;
select cron.schedule('joana-coordenador-agenda', '*/5 * * * *', $c$
  select net.http_post(url := u || '/agenda', body := '{}'::jsonb, headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 15000)
    from (select pts_hml.cfg('d1_continuacao')->>'url' u) x
   where u ~ '^https://[a-z0-9]{20}\.supabase\.co/functions/v1/[a-z0-9-]+$' and coalesce(pts_hml.cfg('d4_acionamento')->'ligado' = 'true'::jsonb, false) and pts_hml.d1_co_pedir('agenda') $c$);
commit;

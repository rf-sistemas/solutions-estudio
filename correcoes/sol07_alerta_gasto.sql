-- SOL-07 (MÉDIO) · alerta diário de gasto da IA do Estúdio. PREPARADO — NÃO APLICADO.
-- Requer a extensão pg_cron (instalar = alteração estrutural → só com aprovação).
-- O aviso vai para a tabela demandas (o Renato vê pela Joana e pelo Estúdio); canal de WhatsApp fica para a Central de Infraestrutura.
create extension if not exists pg_cron;
create or replace function public.estudio_alerta_gasto() returns void language plpgsql security definer set search_path = public as $$
declare ini date := date_trunc('month', (now() at time zone 'America/Bahia'))::date; c json; lim numeric; mes text := to_char(ini,'YYYY-MM');
begin
  c := estudio_custo(ini, (now() at time zone 'America/Bahia')::date);
  select limite_reais into lim from ia_alerta where id = 1;
  if coalesce((c->>'reais')::numeric,0) >= lim and coalesce((select avisado_mes from ia_alerta where id=1),'') <> mes then
    insert into demandas (titulo, descricao, tipo, prioridade, origem) values
      ('Gasto de IA do Estúdio passou do limite', format('Gasto de %s: R$ %s (limite R$ %s).', mes, c->>'reais', lim), 'infraestrutura', 'alta', 'sentinela');
    update ia_alerta set avisado_mes = mes where id = 1;
  end if;
end $$;
revoke all on function public.estudio_alerta_gasto() from public, anon, authenticated;
select cron.schedule('sol-alerta-gasto', '13 21 * * *', 'select public.estudio_alerta_gasto()');   -- 18h13 na Bahia
-- REVERSÃO: select cron.unschedule('sol-alerta-gasto'); drop function public.estudio_alerta_gasto();

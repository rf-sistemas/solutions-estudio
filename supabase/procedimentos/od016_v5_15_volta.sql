-- Volta da v5.15 (ORD-20261216-QB798VR7): a casca volta a chamar a v5.12, como ela era. Nenhum dado é apagado.
-- Ordem de volta com tudo aplicado: função (CENTRAL_FILA_A1 desligada) → v5.15 → v5.14 (se aplicada) → v5.13 → v5.12.
begin;
do $$ begin
  if exists (select 1 from pts_hml.fila_intervalo where estado = 'disparando') then
    raise exception 'volta v5.15 recusada: há disparo em voo (disparando); espere o ciclo fechar'; end if;
end $$;
create or replace function public.pts_central(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
begin
  if op in ('acionar_checar','fila_varrer','fila_resultado','fila_situacao') then return public.pts_central_v512(op, p); end if;
  if op in ('acionamento_resultado','fase') then return public.pts_central_v511(op, p); end if;
  return public.pts_central_v510(op, p);
end $$;
revoke all on function public.pts_central(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_central(text, jsonb) to service_role;
drop function if exists public.pts_central_v515(text, jsonb);
notify pgrst, 'reload schema';
commit;

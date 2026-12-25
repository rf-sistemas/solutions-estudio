-- Volta de preflight_r1.sql: devolve o corpo exato de protecao.sql, md5 fe6f783b76a3987b9f5da140ab4a9099. Nada mais muda. Roda antes de protecao_volta.sql, se as duas saírem.
begin;
do $$ begin
  if (select md5(prosrc) from pg_proc where oid = to_regprocedure('public.pts_d1_coordenador(text,jsonb)')) is distinct from '7241e928b56dd045e3051d59e66ab4ae' then
    raise exception 'R-1: volta recusada, pts_d1_coordenador não é a de preflight_r1.sql'; end if;
end $$;

create or replace function public.pts_d1_coordenador(op text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare lig boolean := pts_hml.d4_ac_ligado(); r text := p->>'rota';
begin
  if op = 'ligado' then return jsonb_build_object('ligado', lig); end if;
  if op = 'entrar' and r in ('campainha', 'agenda', 'preflight') then
    if r = 'campainha' then return jsonb_build_object('ligado', lig, 'vez', lig, 'politica_d3', pts_hml._central_politica('desenvolvedor-3')); end if;
    if r = 'agenda' and not lig then return jsonb_build_object('ligado', false, 'vez', false); end if;
    update d1_co_fichas set atendida_em = clock_timestamp()
      where tipo = r and pedida_em > coalesce(atendida_em, '-infinity') and pedida_em > now() - interval '10 minutes';   -- chamadas simultâneas: a trava da linha deixa uma só
    return jsonb_build_object('ligado', lig, 'vez', found, 'politica_d3', pts_hml._central_politica('desenvolvedor-3'));
  end if;
  if op = 'preflight' then
    return jsonb_build_object('url', pts_hml.cfg('d1_continuacao')->>'url', 'canal_d3', pts_hml.d4_co_canal_d3(), 'politica_d3', pts_hml._central_politica('desenvolvedor-3'),
      'canais', coalesce((select jsonb_agg(jsonb_build_object('agente', agente, 'tipo', tipo) order by agente) from canais), '[]'::jsonb)); end if;
  return jsonb_build_object('status', 400, 'erro', 'operação desconhecida');
end $$;
commit;

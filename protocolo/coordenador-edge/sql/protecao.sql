-- PROTEÇÃO DAS CHAMADAS do coordenador (D1, ORD-20261224-A8VZH7ZB; E-2, E-3 e E-4 do parecer D3) — LABORATÓRIO, NÃO APLICADO.
-- O endereço da função é público e sem credencial. A rodada da agenda e o preflight só andam com uma FICHA pedida aqui dentro: cada pedido vale
-- uma vez, por 10 minutos. Quem chama de fora não consegue pedir ficha; no máximo usa a que o próprio cron acabou de pedir.
-- Não muda função, tabela, política nem interruptor existentes. Antes: continuacao_eventos.sql. Volta: protecao_volta.sql.
begin;
do $$ begin
  if to_regprocedure('public.pts_d1_continuacao(text,jsonb)') is null then raise exception 'falta a continuação por eventos (continuacao_eventos.sql)'; end if;
  if to_regclass('pts_hml.d1_co_fichas') is not null then raise exception 'a proteção já está instalada'; end if;
end $$;
create table pts_hml.d1_co_fichas (tipo text primary key check (tipo in ('agenda', 'preflight')), pedida_em timestamptz, atendida_em timestamptz);
insert into pts_hml.d1_co_fichas (tipo) values ('agenda'), ('preflight');
alter table pts_hml.d1_co_fichas enable row level security;

-- pede uma ficha: só o cron (agenda) e quem instala, pelo editor SQL (preflight)
create function pts_hml.d1_co_pedir(p_tipo text) returns boolean language plpgsql security definer set search_path = pts_hml, pg_temp as $$
begin update d1_co_fichas set pedida_em = clock_timestamp() where tipo = p_tipo; return found; end $$;

create function public.pts_d1_coordenador(op text, p jsonb default '{}'::jsonb) returns jsonb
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
revoke all on pts_hml.d1_co_fichas from public, anon, authenticated, service_role;
revoke all on function pts_hml.d1_co_pedir(text) from public, anon, authenticated, service_role;
revoke all on function public.pts_d1_coordenador(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_d1_coordenador(text, jsonb) to service_role;
commit;

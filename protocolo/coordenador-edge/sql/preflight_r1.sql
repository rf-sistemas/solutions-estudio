-- R-1 do parecer D3 (ORD-20261225-PWAXJT89): o preflight passa a ler se o canal do D3 está ligado e se o emissor dele vale. PROPOSTA DE LABORATÓRIO, NÃO APLICADA.
-- Depois de protecao.sql. Troca só o corpo de public.pts_d1_coordenador, e nele só a operação 'preflight', que ganha a chave 'd3'. Só leitura.
-- Pinos, md5(prosrc): antes fe6f783b76a3987b9f5da140ab4a9099 (protecao.sql); depois 7241e928b56dd045e3051d59e66ab4ae. Permissões não mudam. Volta: preflight_r1_volta.sql.
-- Sem esta peça, o preflight novo responde "não está pronto": estado que não dá para verificar nunca vale como certo.
begin;
do $$ begin
  if (select md5(prosrc) from pg_proc where oid = to_regprocedure('public.pts_d1_coordenador(text,jsonb)')) is distinct from 'fe6f783b76a3987b9f5da140ab4a9099' then
    raise exception 'R-1 NÃO INSTALADO: pts_d1_coordenador não é a de protecao.sql'; end if;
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
      'canais', coalesce((select jsonb_agg(jsonb_build_object('agente', agente, 'tipo', tipo) order by agente) from canais), '[]'::jsonb),
      -- R-1: só a situação sai daqui; nome do emissor, data e token ficam no banco. Mesma regra de validade da pts_api: sem data = não vence
      'd3', (select jsonb_build_object('ativo', c.ativo, 'emissor', case when e.id is null then 'ausente' when e.expira_em <= now() then 'vencido' when e.ativo then 'valido' else 'desligado' end)
        from canais c left join emissores e on e.id = c.emissor where c.agente = 'desenvolvedor-3')); end if;
  return jsonb_build_object('status', 400, 'erro', 'operação desconhecida');
end $$;
commit;

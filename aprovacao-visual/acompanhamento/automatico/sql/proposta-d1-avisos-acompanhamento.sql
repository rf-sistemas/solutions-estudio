-- [PROPOSTA D6 sobre o B9 do D1: + 4 tipos dev_* e o campo 'acompanhamento'; resto idêntico]
-- mcp-estudio v17 (candidata) · B9 — leitura dos AVISOS pela Joana (D1, 20/12/2026). PREPARADO, NÃO APLICADO.
-- Só LEITURA. Uma função nova, public.pts_central_avisos(p), só para service_role (o MCP da Joana já usa service_role).
-- Fonte: pts_hml.alertas (vigia universal da Central: pendente_sem_canal, sem_recebida, recado_parado, ordem_impedida, politica_alterada…;
-- e os avisos do disparador, tipo 'disparador', gravados por pts_disparador('avisar') quando ele existir) + contagem de decisões abertas.
-- PROJEÇÃO FECHADA: o 'detalhe' (texto livre de agente, banco ou parecer) NUNCA sai. Sai: id, tipo, hora, agente (só os conhecidos), código
-- da ordem (formato ORD), um RESUMO FIXO por tipo e, só para o tipo 'disparador', tarefa/ação/etapa/referência lidas do JSON e validadas por
-- formato. Não altera tabela, gatilho, política nem dado. Volta: procedimentos/v17_avisos_volta.sql (drop da função).
-- JSON seguro: texto que não é JSON válido (ou é grande demais) vira null, sem derrubar a leitura
create or replace function pts_hml._json_seguro(t text) returns jsonb language plpgsql immutable as $$
begin if t is null or length(t) > 2000 or left(ltrim(t), 1) <> '{' then return null; end if; return t::jsonb; exception when others then return null; end $$;
revoke all on function pts_hml._json_seguro(text) from public, anon, authenticated;

create or replace function public.pts_central_avisos(p jsonb default '{}'::jsonb) returns jsonb language plpgsql stable security definer
set search_path = pts_hml, pg_temp as $$
declare v_desde timestamptz; v_tipo text := p->>'tipo'; v_lim int; agentes text[] := array['dev1-claude','desenvolvedor-2','desenvolvedor-3'];
begin
  v_desde := case when coalesce(p->>'desde','') ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$' then (p->>'desde')::timestamptz else now() - interval '48 hours' end;
  v_desde := greatest(v_desde, now() - interval '7 days');                                  -- no máximo 7 dias
  v_lim := least(greatest(coalesce(case when p->>'limite' ~ '^\d{1,3}$' then (p->>'limite')::int end, 50), 1), 100);
  if v_tipo is not null and v_tipo !~ '^[a-z_]{1,40}$' then return jsonb_build_object('status', 422, 'erro', 'tipo fora do formato'); end if;
  return jsonb_build_object(
    'lido_em', now(), 'desde', v_desde, 'limite', v_lim,
    'total', (select count(*) from pts_hml.alertas a where a.em >= v_desde and (v_tipo is null or a.tipo = v_tipo)),
    'por_tipo', coalesce((select jsonb_object_agg(tipo, n) from (select a.tipo, count(*) n from pts_hml.alertas a where a.em >= v_desde group by 1) x), '{}'::jsonb),
    'decisoes_abertas', (select count(*) from pts_hml.decisoes where decidido_em is null),
    'avisos', coalesce((select jsonb_agg(x order by (x->>'id')::bigint desc) from (
      select jsonb_build_object(
        'id', a.id, 'tipo', a.tipo, 'em', a.em,
        'agente', case when a.agente = any(agentes) then a.agente end,
        'ordem', (select o.ordem_id from pts_hml.ordens o where o.id = a.ordem and o.ordem_id ~ '^ORD-\d{8}-[0-9A-Z]{8}$'),
        'resumo', case a.tipo
          when 'pendente_sem_canal' then 'ordem pendente há mais de 30 min com o canal do agente desligado'
          when 'sem_recebida'       then 'ordem acionada sem "recebida" do agente'
          when 'recado_parado'      then 'recado parado na caixa de um agente manual'
          when 'ordem_impedida'     then 'ordem impedida: ver a ordem na central_atividade'
          when 'politica_alterada'  then 'política de acionamento de um agente mudou'
          when 'disparador'         then 'o disparador precisa de decisão humana'
          when 'dev_iniciou'        then 'um desenvolvedor começou uma atividade'
          when 'dev_concluiu'       then 'um desenvolvedor concluiu uma atividade'
          when 'dev_impedido'       then 'um desenvolvedor ficou impedido'
          when 'dev_disponivel'     then 'um desenvolvedor está disponível (vale por 10 min)'
          else 'alerta da Central' end,
        'disparador', case when a.tipo = 'disparador' then (
          select jsonb_strip_nulls(jsonb_build_object(
            'tarefa',     case when d->>'tarefa' ~ '^TSK-\d{8}-[0-9A-Z]{6}$' then d->>'tarefa' end,
            'acao',       case when d->>'acao' in ('pedir_decisao','levar_ao_renato','resolver_impedimento') then d->>'acao' end,
            'etapa',      case when d->>'etapa' ~ '^[a-z0-9-]{1,40}$' then d->>'etapa' end,
            'referencia', case when d->>'referencia' ~ '^ORD-\d{8}-[0-9A-Z]{8}$' then d->>'referencia' end))
          from (select pts_hml._json_seguro(a.detalhe) d) j) end,
        -- D6 (acompanhamento D1–D8): só campos validados por formato; o texto livre continua fora
        'acompanhamento', case when a.tipo in ('dev_iniciou','dev_concluiu','dev_impedido','dev_disponivel') then (
          select jsonb_strip_nulls(jsonb_build_object(
            'dev',      case when d->>'dev' ~ '^D[1-8]$' then d->>'dev' end,
            'evento',   case when d->>'tipo' in ('inicio','conclusao','impedimento','disponivel') then d->>'tipo' end,
            'ordem',    case when d->>'ordem' ~ '^ORD-\d{8}-[0-9A-Z]{8}$' then d->>'ordem' end,
            'demanda',  case when d->>'demanda' ~ '^[A-Za-z0-9._:/-]{1,40}$' then d->>'demanda' end,
            'commit',   case when d->'entrega'->>'commit' ~ '^[0-9a-f]{7,40}$' then d->'entrega'->>'commit' end,
            'valido_ate', case when d->>'validoAte' ~ '^\d{4}-\d{2}-\d{2}T' then d->>'validoAte' end,
            'gera_ordem', false))
          from (select pts_hml._json_seguro(a.detalhe) d) j) end) x
      from pts_hml.alertas a where a.em >= v_desde and (v_tipo is null or a.tipo = v_tipo) order by a.id desc limit v_lim) y), '[]'::jsonb));
end $$;
revoke all on function public.pts_central_avisos(jsonb) from public, anon, authenticated;
grant execute on function public.pts_central_avisos(jsonb) to service_role;

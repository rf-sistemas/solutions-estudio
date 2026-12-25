-- Joana integral v1.8.2 (D1, 25/12/2026, TSK-20261225-DKWANV) — ESTADO OPERACIONAL REAL antes do modelo. LABORATÓRIO, NÃO APLICADO.
-- public.joana_integral_estado(p {protocolo, seq}): só a função do Estúdio (service_role), só leitura. A identidade e o projeto saem do PEDIDO
-- gravado no banco (quem abriu o protocolo), nunca do texto da mensagem:
--   titular (pedido aberto pelo Renato, joana_memoria.config renato_uid) → ordens da Central por desenvolvedor (em curso, últimas concluídas,
--     abertas recentes), janela e propostas de memória PENDENTES do escopo do pedido (global, projeto, demanda) — rotuladas como pendentes;
--   qualquer outro → autorizado = false, nada da Central.
-- Lê a Central pela mesma porta da Joana do ChatGPT (public.joana_operacional, e8b99c1, já no HML); não amplia privilégio de ninguém:
-- a função continua executável só pela service_role, como joana_operacional e joana_integral_painel. Volta: joana_integral_v1_8_2_estado_volta.sql.
-- r2 (ORD-20261225-A6992TN3, parecer D3 ORD-20261225-88HV5US6): M-1 as abertas de 48 h saem direto de pts_hml.ordens (antes: filtro sobre a 1ª página
--   de joana_operacional, que põe as antigas na frente), vigentes e mais novas primeiro, até 40, SEMPRE com o total; M-2 a ordem em curso traz expira_em e vencida.
begin;
do $$ begin
  if to_regprocedure('public.joana_integral_estado(jsonb)') is not null then raise exception 'PARAR: v1.8.2 já instalada'; end if;
  if to_regprocedure('public.joana_operacional(jsonb)') is null or to_regprocedure('pts_hml._joana_nome(text)') is null then raise exception 'PARAR: falta public.joana_operacional (e8b99c1)'; end if;
  if to_regprocedure('joana_memoria._servico()') is null or to_regclass('joana_memoria.estado') is null or to_regclass('estudio_joana.pedidos') is null then
    raise exception 'PARAR: falta a base da Joana integral (joana_memoria / estudio_joana)'; end if;
end $$;
create function public.joana_integral_estado(p jsonb) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $f$
declare pd estudio_joana.pedidos; ev estudio_joana.eventos; titular text; op jsonb; agora timestamptz := now(); recentes jsonb;
begin
  if not joana_memoria._servico() then return jsonb_build_object('status', 403, 'erro', 'só a função do Estúdio'); end if;
  select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
  if pd.protocolo is null then return jsonb_build_object('status', 404, 'erro', 'protocolo inexistente'); end if;
  select * into ev from estudio_joana.eventos where protocolo = pd.protocolo and seq = (p->>'seq')::bigint;
  if ev.seq is null or ev.autor <> 'solicitante' then return jsonb_build_object('status', 404, 'erro', 'mensagem inexistente'); end if;
  select valor #>> '{}' into titular from joana_memoria.config where chave = 'renato_uid';
  if titular is null or pd.solicitante is null or pd.solicitante::text <> titular then
    return jsonb_build_object('status', 200, 'autorizado', false, 'papel', 'outro', 'motivo', 'estado operacional da Central só para o titular', 'lido_em', agora); end if;
  op := public.joana_operacional('{}'::jsonb);
  -- M-1: corte de 48 h ANTES do limite; o total é contado sobre todas, então lista cortada nunca passa por completa. Mesma projeção fechada da porta (nada de texto de ordem).
  with r as materialized (select o.id, o.criada_em, coalesce(o.expira_em <= agora, false) vencida from pts_hml.ordens o
      where o.tipo <> 'controle' and o.estado in ('pendente', 'impedida') and o.criada_em > agora - interval '48 hours'),
    pg as (select r.*, row_number() over (order by r.vencida, r.criada_em desc, r.id desc) n from r order by r.vencida, r.criada_em desc, r.id desc limit 40)
  select jsonb_build_object('total', (select count(*) from r), 'vigentes', (select count(*) from r where not r.vencida),
    'itens', (select coalesce(jsonb_agg(jsonb_build_object('codigo', o.ordem_id, 'para', o.para, 'tarefa', o.tarefa, 'tipo', o.tipo,
        'finalidade', pts_hml._joana_nome(substring(o.texto from '^\[finalidade: *([a-z0-9-]{1,60})\]')), 'estado', o.estado, 'criada_em', o.criada_em, 'expira_em', o.expira_em, 'vencida', pg.vencida,
        'ultima_fase', (select jsonb_build_object('fase', a.fase, 'em', a.em, 'por', pts_hml._joana_nome(a.por)) from pts_hml.ordem_atividade a where a.ordem = o.id order by a.id desc limit 1)) order by pg.n), '[]')
      from pg join pts_hml.ordens o on o.id = pg.id)) into recentes;
  return jsonb_build_object('status', 200, 'autorizado', true, 'papel', 'titular', 'projeto', pd.projeto, 'lido_em', agora,
    'fonte', 'Central (pts_hml) pela porta joana_operacional, mesma da Joana do ChatGPT', 'versao_fonte', op->>'v',
    'janela', op->'janela',
    'agentes', (select coalesce(jsonb_agg(jsonb_build_object('agente', a->>'agente', 'pode_emitir_agora', a->'pode_emitir_agora', 'motivo', a->>'motivo') order by a->>'agente'), '[]')
                  from jsonb_array_elements(op->'agentes') a),
    -- por desenvolvedor: a ordem em curso (acionada, recebida, em execução) e as 2 últimas concluídas em 48 h
    'em_curso', (select coalesce(jsonb_agg(jsonb_build_object('codigo', o.ordem_id, 'para', o.para, 'tarefa', o.tarefa, 'estado', o.estado, 'criada_em', o.criada_em,
                    'expira_em', o.expira_em, 'vencida', coalesce(o.expira_em <= agora, false),   -- M-2: fase real e validade são coisas diferentes
                    'ultima_fase', (select jsonb_build_object('fase', a.fase, 'em', a.em) from pts_hml.ordem_atividade a where a.ordem = o.id and a.por <> 'central' order by a.id desc limit 1)) order by o.para, o.id), '[]')
                  from pts_hml.ordens o where o.tipo <> 'controle' and o.estado in ('acionada', 'recebida', 'em_execucao')),
    'ultimas_concluidas', (select coalesce(jsonb_agg(q.x order by q.x->>'para', q.x->>'concluida_em' desc), '[]') from (
                  select jsonb_build_object('codigo', o.ordem_id, 'para', o.para, 'tarefa', o.tarefa,
                    'concluida_em', (select max(a.em) from pts_hml.ordem_atividade a where a.ordem = o.id and a.fase = 'conclusao')) x,
                    row_number() over (partition by o.para order by o.id desc) rn
                  from pts_hml.ordens o where o.tipo <> 'controle' and o.estado = 'concluida' and o.criada_em > agora - interval '48 hours') q where q.rn <= 2),
    -- abertas paradas: só as de 48 h aparecem uma a uma; as mais antigas vão como contagem (não são "a ordem atual")
    'abertas_recentes', recentes->'itens', 'abertas_recentes_total', recentes->'total', 'abertas_recentes_vigentes', recentes->'vigentes',
    'abertas_antigas', (select count(*) from pts_hml.ordens o where o.tipo <> 'controle' and o.estado in ('pendente', 'impedida') and o.criada_em <= agora - interval '48 hours'),
    'memoria_pendente', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'escopo', s.escopo, 'tipo', s.tipo, 'texto', left(s.texto, 600), 'proposto_por', s.proposto_por, 'em', s.em) order by s.em desc), '[]')
                  from (select * from joana_memoria.estado s where s.situacao = 'pendente' and s.escopo in ('global', 'projeto:' || pd.projeto, 'demanda:' || pd.protocolo) order by s.em desc limit 10) s));
end $f$;
revoke all on function public.joana_integral_estado(jsonb) from public, anon, authenticated;
grant execute on function public.joana_integral_estado(jsonb) to service_role;
commit;

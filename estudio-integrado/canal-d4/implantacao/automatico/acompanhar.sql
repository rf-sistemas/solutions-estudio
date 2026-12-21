-- D8 · Demanda nº 20 · teste automático completo Renato ↔ Joana — ACOMPANHAMENTO (somente leitura).
-- Uma linha por mensagem do Renato (pedido ou mensagem_solicitante), com os 6 cenários, os tempos e os códigos de falha.
-- Não grava nada: só SELECT em estudio_joana (D4), prova_eventos (D1 v0.2) e public.mcp_log / public.mcp_acessos.
-- Janela e filtro (opcionais, antes deste select, na mesma sessão):
--   select set_config('d8.desde', '2026-12-21T10:00:00Z', false);   -- padrão: últimas 24 h
--   select set_config('d8.protocolo', 'DEM-AAAAMMDD-XXXXXXXX', false); -- padrão: todos
-- Limites de tempo (SLA do teste): entrega do evento 3 min; resposta na conversa 10 min (padrão; d8.sla_entrega_s / d8.sla_resposta_s mudam).
with par as (
  select coalesce(nullif(current_setting('d8.desde', true), '')::timestamptz, now() - interval '24 hours') as desde,
         nullif(current_setting('d8.protocolo', true), '') as protocolo,
         make_interval(secs => coalesce(nullif(current_setting('d8.sla_entrega_s', true), '')::int, 180)) as sla_entrega,
         make_interval(secs => coalesce(nullif(current_setting('d8.sla_resposta_s', true), '')::int, 600)) as sla_resposta,
         now() as agora
), joana as (
  select user_id from public.mcp_acessos where papel = 'joana' and ativo
), msgs as (            -- C1: o que o Renato enviou pela tela (canal do D4)
  select ev.seq, ev.protocolo, ev.tipo, ev.em as t0, pe.projeto
    from estudio_joana.eventos ev join estudio_joana.pedidos pe on pe.protocolo = ev.protocolo, par
   where ev.tipo in ('pedido', 'mensagem_solicitante') and ev.em >= par.desde and (par.protocolo is null or ev.protocolo = par.protocolo)
), env as (             -- C2/C6: eventos do D1 (um por assinatura × mensagem; eventId determinístico)
  select v.*, (v.corpo::jsonb -> 'data' ->> 'protocolo') as prot, (v.corpo::jsonb -> 'data' ->> 'seq')::bigint as seqm
    from prova_eventos.envios v where v.event_id like 'evt\_est\_%'
), linha as (
  select m.*,
    (select count(*) from prova_eventos.assinaturas s
      where s.nome = 'solutions.estudio.mensagem' and s.criada_em <= m.t0 and s.verificada_em is not null
        and (s.cancelada_em is null or s.cancelada_em > m.t0) and s.refresh_before > m.t0) as assinaturas_no_momento,
    (select count(*) from env e where e.prot = m.protocolo and e.seqm = m.seq) as n_eventos,
    (select min(e.criado_em) from env e where e.prot = m.protocolo and e.seqm = m.seq) as t1_emitido,
    (select min(e.entregue_em) from env e where e.prot = m.protocolo and e.seqm = m.seq) as t2_entregue,
    (select max(e.tentativas) from env e where e.prot = m.protocolo and e.seqm = m.seq) as tentativas,
    (select string_agg(coalesce(e.status_http::text, '-'), ',' order by e.id) from env e where e.prot = m.protocolo and e.seqm = m.seq) as status_http,
    (select string_agg(nullif(e.erro, ''), ' | ' order by e.id) from env e where e.prot = m.protocolo and e.seqm = m.seq) as erro_entrega,
    (select min(e.confirmado_em) from env e where e.prot = m.protocolo and e.seqm = m.seq) as t5_confirmado,
    (select count(*) from env e where e.prot = m.protocolo and e.seqm = m.seq and e.confirmado_em is not null) as n_confirmados,
    (select min(e.event_id) from env e where e.prot = m.protocolo and e.seqm = m.seq) as event_id,
    (select min(x.seq) from estudio_joana.eventos x where x.protocolo = m.protocolo and x.seq > m.seq and x.tipo in ('pedido', 'mensagem_solicitante')) as proxima_msg
  from msgs m
), l2 as (
  select l.*,
    (select min(x.em) from estudio_joana.eventos x where x.protocolo = l.protocolo and x.seq > l.seq and x.tipo = 'resposta_joana') as t4_resposta,
    (select min(x.seq) from estudio_joana.eventos x where x.protocolo = l.protocolo and x.seq > l.seq and x.tipo = 'resposta_joana') as seq_resposta,
    (select count(*) from estudio_joana.eventos x where x.protocolo = l.protocolo and x.seq > l.seq and x.tipo = 'resposta_joana'
        and (l.proxima_msg is null or x.seq < l.proxima_msg)) as n_respostas,
    -- C3: a Joana lê (ferramenta do servidor de eventos; o registro do D1 guarda só "tools/call") e busca o contexto (estudio_pedido / estudio_caixa)
    (select min(r.em) from prova_eventos.registro r where r.metodo = 'tools/call' and r.user_id in (select user_id from joana)
        and r.em >= coalesce(l.t2_entregue, l.t0)) as t3_leitura,
    (select min(g.quando) from public.mcp_log g where g.ok and g.user_id in (select user_id from joana) and g.quando >= l.t0
        and (g.ferramenta = 'estudio_caixa' or (g.ferramenta = 'estudio_pedido' and g.args ->> 'protocolo' = l.protocolo))) as t3_contexto,
    -- C4: resposta pela ferramenta estudio_responder do conector Solutions Estúdio (mcp-estudio do D1)
    (select min(g.quando) from public.mcp_log g where g.ferramenta = 'estudio_responder' and g.ok and g.user_id in (select user_id from joana)
        and g.args ->> 'protocolo' = l.protocolo and g.quando >= l.t0) as t4_responder,
    (select count(*) from public.mcp_log g where g.ferramenta = 'estudio_responder' and not g.ok and g.user_id in (select user_id from joana)
        and g.args ->> 'protocolo' = l.protocolo and g.quando >= l.t0) as responder_recusado
  from linha l
), v as (
  select l2.*, par.agora, par.sla_entrega, par.sla_resposta,
    case when l2.assinaturas_no_momento = 0 then 'E-SEM-ASSINATURA'
         when l2.n_eventos = 0 and par.agora - l2.t0 > par.sla_entrega then 'E-NAO-EMITIDO'
         when l2.n_eventos > 0 and l2.t2_entregue is null and par.agora - l2.t0 > par.sla_entrega then 'E-ENTREGA'
    end as falha_c2,
    case when l2.t2_entregue is not null and l2.t3_leitura is null and l2.t3_contexto is null and par.agora - l2.t0 > par.sla_resposta then 'J-NAO-LEU' end as falha_c3,
    case when l2.t4_resposta is null and par.agora - l2.t0 > par.sla_resposta then 'J-SEM-RESPOSTA'
         when l2.t4_resposta is not null and l2.t4_responder is null then 'J-RESPOSTA-SEM-MCP'
         when l2.t4_resposta is not null and l2.t2_entregue is not null and l2.t4_resposta < l2.t2_entregue then 'J-RESPOSTA-ANTES-DO-EVENTO'
    end as falha_c4
  from l2, par
)
select v.protocolo, v.seq, v.tipo, v.projeto, v.event_id,
  v.t0 as t0_mensagem, v.t1_emitido, v.t2_entregue, least(v.t3_leitura, v.t3_contexto) as t3_leitura, v.t4_resposta, v.t5_confirmado,
  round(extract(epoch from v.t1_emitido - v.t0)::numeric, 1) as s_emissao,
  round(extract(epoch from v.t2_entregue - v.t0)::numeric, 1) as s_entrega,
  round(extract(epoch from least(v.t3_leitura, v.t3_contexto) - v.t0)::numeric, 1) as s_leitura,
  round(extract(epoch from v.t4_resposta - v.t0)::numeric, 1) as s_resposta,
  round(extract(epoch from v.t5_confirmado - v.t0)::numeric, 1) as s_confirmacao,
  v.assinaturas_no_momento, v.n_eventos, v.tentativas, v.status_http, v.erro_entrega, v.n_confirmados, v.n_respostas, v.seq_resposta, v.responder_recusado,
  -- cenários: ok | falha | aguardando | atencao | fora (anterior à assinatura: não conta para o teste automático)
  'ok' as c1_enviada,
  case when v.assinaturas_no_momento = 0 then 'fora' when v.falha_c2 is not null then 'falha' when v.t2_entregue is null then 'aguardando'
       when v.tentativas > 1 then 'atencao' else 'ok' end as c2_evento_chegou,
  case when v.assinaturas_no_momento = 0 then 'fora' when v.falha_c3 is not null then 'falha'
       when v.t3_leitura is not null and v.t3_contexto is not null then 'ok'
       when v.t3_leitura is not null or v.t3_contexto is not null then 'atencao' else 'aguardando' end as c3_joana_leu,
  case when v.assinaturas_no_momento = 0 then 'fora' when v.falha_c4 is not null then 'falha' when v.t4_responder is null then 'aguardando' else 'ok' end as c4_respondeu_pelo_conector,
  case when v.assinaturas_no_momento = 0 then 'fora' when v.t4_resposta is null then (case when v.agora - v.t0 > v.sla_resposta then 'falha' else 'aguardando' end)
       when v.t4_resposta - v.t0 > v.sla_resposta then 'atencao' else 'ok' end as c5_resposta_na_conversa,
  case when v.assinaturas_no_momento = 0 then 'fora'
       when v.n_eventos > 1 or v.n_respostas > 1 or v.n_confirmados > 1 then 'falha'
       when v.t5_confirmado is null then (case when v.agora - v.t0 > v.sla_resposta then 'falha' else 'aguardando' end)
       else 'ok' end as c6_confirmado_sem_duplicidade,
  array_remove(array[
    v.falha_c2, v.falha_c3, v.falha_c4,
    case when v.assinaturas_no_momento > 1 then 'D-ASSINATURAS' end,
    case when v.n_eventos > 1 then 'D-EVENTO' end,
    case when v.n_respostas > 1 then 'D-RESPOSTA' end,
    case when v.n_confirmados > 1 then 'D-CONFIRMACAO' end,
    case when v.tentativas > 1 then 'E-NOVA-TENTATIVA' end,
    case when v.responder_recusado > 0 then 'J-RESPONDER-RECUSADO' end,
    case when v.assinaturas_no_momento > 0 and v.t5_confirmado is null and v.agora - v.t0 > v.sla_resposta then 'J-SEM-CONFIRMAR' end,
    case when v.t4_resposta is not null and v.t4_resposta - v.t0 > v.sla_resposta then 'T-RESPOSTA-LENTA' end,
    case when v.t2_entregue is not null and v.t2_entregue - v.t0 > v.sla_entrega then 'T-ENTREGA-LENTA' end
  ], null) as codigos
from v
order by v.t0, v.seq;

-- D8 · indicadores M1–M4 da comunicação Renato ↔ Joana (somente leitura). Uma linha por mensagem do Renato que virou evento do D1.
--   M1 entrega do evento       t0 mensagem gravada → t2 ChatGPT aceitou o webhook            (meta: ≤ 15 s)
--   M2 primeira ação da Joana  t0 → t3 1ª ferramenta dela depois da entrega (estudio_mensagem)
--   M3 resposta DEFINITIVA     t0 → t4d resposta que encerra a mensagem (confirmação de recebimento NÃO conta)
--   M4 resposta na tela        t0 → 1ª leitura da tela depois de t4d (vem dos logs: indicadores.mjs junta; aqui só t4d)
-- Resposta definitiva, nesta ordem: (1) a que traz dados.responde_a = esta mensagem (v5.2 do D4); (2) senão, a ÚLTIMA resposta da Joana
-- antes da próxima mensagem do Renato que não esteja marcada como parcial (dados.parcial = true ou dados.natureza = 'recebimento').
-- As anteriores contam como intermediárias (ex.: "recebido, estou analisando"). Funciona no banco v4 e no v5.1/v5.2 (não depende de
-- estudio_joana.recebimento, que na v5.2 marca a PRIMEIRA resposta, mesmo de recebimento, como a resposta — ver o documento).
-- Também traz: confirmação (t5), chamadas MCP da Joana entre a entrega e a definitiva (por ferramenta) e as duplicidades.
-- Janela opcional: select set_config('d8.desde', '…', false); select set_config('d8.ate', '…', false);
with par as (
  select coalesce(nullif(current_setting('d8.desde', true), '')::timestamptz, now() - interval '24 hours') as desde,
         coalesce(nullif(current_setting('d8.ate', true), '')::timestamptz, now()) as ate
), joana as (
  select user_id from public.mcp_acessos where papel = 'joana' and ativo
), env as (
  select v.*, (v.corpo::jsonb -> 'data' ->> 'protocolo') as prot, (v.corpo::jsonb -> 'data' ->> 'seq')::bigint as seqm
    from prova_eventos.envios v where v.event_id like 'evt\_est\_%'
), m as (
  select ev.protocolo, ev.seq, ev.tipo, ev.em as t0,
         (select min(x.seq) from estudio_joana.eventos x where x.protocolo = ev.protocolo and x.seq > ev.seq and x.tipo in ('pedido', 'mensagem_solicitante')) as prox,
         (select count(*) from env e where e.prot = ev.protocolo and e.seqm = ev.seq) as n_eventos,
         (select min(e.criado_em) from env e where e.prot = ev.protocolo and e.seqm = ev.seq) as t1,
         (select min(e.entregue_em) from env e where e.prot = ev.protocolo and e.seqm = ev.seq) as t2,
         (select max(e.tentativas) from env e where e.prot = ev.protocolo and e.seqm = ev.seq) as tentativas,
         (select min(e.confirmado_em) from env e where e.prot = ev.protocolo and e.seqm = ev.seq) as t5,
         (select count(*) from env e where e.prot = ev.protocolo and e.seqm = ev.seq and e.confirmado_em is not null) as n_confirmados
    from estudio_joana.eventos ev, par
   where ev.tipo in ('pedido', 'mensagem_solicitante') and ev.em between par.desde and par.ate
     and exists (select 1 from env e where e.prot = ev.protocolo and e.seqm = ev.seq)
), r as (   -- respostas da Joana à mensagem (até a próxima mensagem do Renato)
  select m.protocolo, m.seq as msg, x.seq, x.em, x.dados, md5(x.texto) as h,
         (x.dados ->> 'responde_a')::bigint as responde_a,
         coalesce((x.dados ->> 'parcial')::boolean, false) or coalesce(x.dados ->> 'natureza' = 'recebimento', false) as parcial
    from m join estudio_joana.eventos x on x.protocolo = m.protocolo and x.seq > m.seq and (m.prox is null or x.seq < m.prox) and x.tipo = 'resposta_joana'
), m2 as (
  select m.*,
    (select count(*) from r where r.protocolo = m.protocolo and r.msg = m.seq) as n_respostas,
    (select count(*) - count(distinct h) from r where r.protocolo = m.protocolo and r.msg = m.seq) as respostas_texto_repetido,
    (select min(r.em) from r where r.protocolo = m.protocolo and r.msg = m.seq) as t4_primeira,
    coalesce(
      (select r.em from r where r.protocolo = m.protocolo and r.msg = m.seq and r.responde_a = m.seq order by r.seq limit 1),
      (select r.em from r where r.protocolo = m.protocolo and r.msg = m.seq and not r.parcial order by r.seq desc limit 1)) as t4d,
    (select min(g.em) from prova_eventos.registro g where g.metodo = 'tools/call' and g.user_id in (select user_id from joana) and g.em >= m.t2) as t3
  from m
), m3 as (
  select m2.*,
    (select jsonb_object_agg(f, n) from (select g.ferramenta as f, count(*) as n from public.mcp_log g where g.user_id in (select user_id from joana)
        and g.quando >= m2.t2 and g.quando <= coalesce(m2.t4d, m2.t2) + interval '2 seconds' group by g.ferramenta) z) as chamadas_mcp,
    (select count(*) from public.mcp_log g where g.user_id in (select user_id from joana) and g.ferramenta = 'estudio_pedido' and g.args ->> 'protocolo' = m2.protocolo
        and g.quando >= m2.t2 and g.quando <= coalesce(m2.t4d, m2.t2) + interval '2 seconds') as leituras_do_pedido,
    (select count(*) from prova_eventos.registro g where g.metodo = 'tools/call' and g.user_id in (select user_id from joana)
        and g.em >= m2.t2 and g.em <= coalesce(m2.t4d, m2.t2) + interval '2 seconds') as chamadas_servidor_eventos
  from m2
)
select protocolo, seq, tipo, t0, t2, t3, t4_primeira, t4d, t5,
  round(extract(epoch from t2 - t0)::numeric, 1) as m1_entrega_s,
  round(extract(epoch from t3 - t0)::numeric, 1) as m2_primeira_acao_s,
  round(extract(epoch from t4d - t0)::numeric, 1) as m3_definitiva_s,
  round(extract(epoch from t4_primeira - t0)::numeric, 1) as primeira_resposta_s,
  round(extract(epoch from t1 - t0)::numeric, 1) as e1_agenda_s,
  round(extract(epoch from t5 - t4d)::numeric, 1) as confirmacao_apos_definitiva_s,
  n_eventos, tentativas, n_confirmados, n_respostas, n_respostas - (t4d is not null)::int as respostas_intermediarias, respostas_texto_repetido,
  chamadas_mcp, leituras_do_pedido, chamadas_servidor_eventos,
  array_remove(array[
    case when t2 is not null and extract(epoch from t2 - t0) > 15 then 'M1-ACIMA-15S' end,
    case when t4d is null then 'SEM-DEFINITIVA' end,
    case when n_respostas > 1 then 'RESPOSTAS-INTERMEDIARIAS' end,
    case when respostas_texto_repetido > 0 then 'D-RESPOSTA-REPETIDA' end,
    case when n_eventos > 1 then 'D-EVENTO' end,
    case when n_confirmados > 1 then 'D-CONFIRMACAO' end,
    case when tentativas > 1 then 'NOVA-TENTATIVA' end,
    case when t5 is null then 'SEM-CONFIRMACAO' when t4d is not null and extract(epoch from t5 - t4d) > 30 then 'CONFIRMACAO-TARDIA' end,
    case when leituras_do_pedido > 1 then 'LEITURA-REDUNDANTE' end
  ], null) as achados
from m3
order by t0;

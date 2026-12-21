-- D8 · desempenho Renato ↔ Joana (meta de 15 s) — TEMPOS POR ETAPA (somente leitura).
-- Uma linha por mensagem do Renato que passou pelo recebimento automático do D1 (tem evento evt_est_…), com cada trecho em segundos:
--   E1 espera da agenda   t0 mensagem gravada        → t1 evento criado pelo ciclo (pg_cron de 1 min)
--   E2 despacho           t1 evento criado           → t2 ChatGPT aceitou o webhook (2xx)
--   E3 ChatGPT acordar    t2 entregue                → t3 1ª ferramenta da Joana no servidor de eventos (estudio_mensagem)
--   E4 leitura/contexto   t3                         → t3b 1º estudio_pedido/estudio_caixa depois da leitura (busca do contexto)
--   E5 análise e redação  t3b                        → t4 resposta gravada na conversa (inclui leituras extras e o tempo de pensar)
--   TOTAL                 t0                         → t4 (o que conta para a meta de 15 s; a tela ainda soma o intervalo de atualização)
--   E6 confirmação        t4                         → t5 estudio_confirmar (fora do caminho que o Renato vê)
-- Janela (opcional, antes deste select): select set_config('d8.desde', '…', false); select set_config('d8.ate', '…', false);
-- Meta (opcional): select set_config('d8.meta_s', '15', false);
with par as (
  select coalesce(nullif(current_setting('d8.desde', true), '')::timestamptz, now() - interval '24 hours') as desde,
         coalesce(nullif(current_setting('d8.ate', true), '')::timestamptz, now()) as ate,
         coalesce(nullif(current_setting('d8.meta_s', true), '')::numeric, 15) as meta
), joana as (
  select user_id from public.mcp_acessos where papel = 'joana' and ativo
), env as (
  select v.*, (v.corpo::jsonb -> 'data' ->> 'protocolo') as prot, (v.corpo::jsonb -> 'data' ->> 'seq')::bigint as seqm
    from prova_eventos.envios v where v.event_id like 'evt\_est\_%'
), m as (
  select ev.protocolo, ev.seq, ev.tipo, ev.em as t0,
         (select min(e.criado_em) from env e where e.prot = ev.protocolo and e.seqm = ev.seq) as t1,
         (select min(e.entregue_em) from env e where e.prot = ev.protocolo and e.seqm = ev.seq) as t2,
         (select min(e.confirmado_em) from env e where e.prot = ev.protocolo and e.seqm = ev.seq) as t5,
         (select max(e.tentativas) from env e where e.prot = ev.protocolo and e.seqm = ev.seq) as tentativas,
         (select min(x.seq) from estudio_joana.eventos x where x.protocolo = ev.protocolo and x.seq > ev.seq and x.tipo = 'resposta_joana') as seq_resp
    from estudio_joana.eventos ev, par
   where ev.tipo in ('pedido', 'mensagem_solicitante') and ev.em between par.desde and par.ate
     and exists (select 1 from env e where e.prot = ev.protocolo and e.seqm = ev.seq)
), m2 as (
  select m.*, (select x.em from estudio_joana.eventos x where x.seq = m.seq_resp) as t4,
         (select min(r.em) from prova_eventos.registro r where r.metodo = 'tools/call' and r.user_id in (select user_id from joana) and r.em >= m.t2) as t3
    from m
), m3 as (
  select m2.*,
         (select min(g.quando) from public.mcp_log g where g.ok and g.user_id in (select user_id from joana) and g.quando >= m2.t3 and g.quando < m2.t4
             and (g.ferramenta = 'estudio_caixa' or (g.ferramenta = 'estudio_pedido' and g.args ->> 'protocolo' = m2.protocolo))) as t3b,
         (select count(*) from public.mcp_log g where g.user_id in (select user_id from joana) and g.quando >= m2.t3 and g.quando <= m2.t4) as chamadas_mcp
    from m2
)
select protocolo, seq, tipo, tentativas, chamadas_mcp,
  t0, t1, t2, t3, coalesce(t3b, t3) as t3b, t4, t5,
  round(extract(epoch from t1 - t0)::numeric, 1) as e1_agenda_s,
  round(extract(epoch from t2 - t1)::numeric, 1) as e2_despacho_s,
  round(extract(epoch from t3 - t2)::numeric, 1) as e3_chatgpt_acordar_s,
  round(extract(epoch from coalesce(t3b, t3) - t3)::numeric, 1) as e4_leitura_contexto_s,
  round(extract(epoch from t4 - coalesce(t3b, t3))::numeric, 1) as e5_analise_redacao_s,
  round(extract(epoch from t4 - t0)::numeric, 1) as total_s,
  round(extract(epoch from t5 - t4)::numeric, 1) as e6_confirmacao_s,
  case when t4 is null then 'sem resposta' when extract(epoch from t4 - t0) <= (select meta from par) then 'dentro da meta' else 'acima da meta' end as meta
from m3
order by t0;

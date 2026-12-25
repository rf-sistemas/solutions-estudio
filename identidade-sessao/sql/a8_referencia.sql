-- A8 de referência (D1). A AUTORIDADE DE ACEITE é a A8 do D8: claude/d8-criterios-testes-reais @d67957a55df7c748b3a73888d9da4b7d0395b734,
-- testes-reais-hml/conferencias.sql (a A8 é a mesma de e3ecde0). A consulta abaixo é a dela, letra por letra; o teste AR-01 reprova qualquer diferença.
-- Se as duas divergirem um dia, vale a do D8. SÓ LEITURA; roda com ou sem a PN-10 instalada. Janela no CTE "p" (24 horas).
-- Só 'ok' aprova. 'ACIONADA A MAIS' e 'SESSÃO A MAIS' reprovam. Qualquer 'conferir' é inconclusivo: basta UMA fase do agente sem sessão, mesmo
-- a recebida antes do vínculo. Sem acionamento aceito, ou sem nenhuma fase do agente, também não é 'ok'.
-- A versão anterior (459e44e) dava 'ok' indevido em H4, A3, A4, A5 e A6 (parecer D3, ORD-20261225-S7UCNU16).
with p as (select now() - interval '24 hours' as de, now() as ate),
o as (select x.id, x.ordem_id, x.para, x.estado from pts_hml.ordens x, p where x.tipo <> 'controle' and x.criada_em > p.de and x.criada_em <= p.ate),
f as (select a.id, a.ordem, a.fase, a.por, a.em,
    regexp_replace(case
      when nullif(btrim(a.sessao), '') is not null and a.sessao !~* '/actions/runs/' and btrim(a.sessao) !~ '^(gha-)?[0-9]+$' then btrim(a.sessao)
      else (regexp_match(coalesce(a.detalhe, ''), '(?:^|[^[:alpha:]])[Ss]ess[ãa]o:?[[:space:]]+([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}|session_[A-Za-z0-9]+|cse_[A-Za-z0-9]+)'))[1]
      end, '^(session|cse)_', '') as sid,
    a.fase = 'retomada' and a.por <> 'central' and exists (select 1 from pts_hml.ordem_atividade i where i.ordem = a.ordem and i.fase = 'impedimento' and i.id < a.id) as reabre,
    a.por <> 'central' and a.fase in ('recebida', 'sessao_iniciada', 'execucao', 'conclusao', 'impedimento') as do_agente
  from pts_hml.ordem_atividade a join o on o.id = a.ordem),
g as (select f.*, count(*) filter (where reabre) over (partition by ordem order by id) as ciclo from f),
k as (select g.ordem, g.ciclo,
    count(distinct sid) filter (where do_agente) as sessoes,
    count(*) filter (where do_agente and sid is null) as sem_nome,
    count(*) filter (where do_agente) as fases
  from g group by g.ordem, g.ciclo),
r as (select o.*,
    (select count(*) from pts_hml.acionamentos_central c where c.ordem = o.id) as pedidos,
    (select count(*) from pts_hml.acionamentos_central c where c.ordem = o.id and c.status_http between 200 and 299) as aceitos,
    (select max(c.em) from pts_hml.acionamentos_central c where c.ordem = o.id) as ultimo,
    (select count(*) from g where g.ordem = o.id and g.fase = 'retomada' and not g.reabre) as retomadas,
    (select count(*) from g where g.ordem = o.id and g.reabre) as reaberturas,
    coalesce((select max(k.sessoes) from k where k.ordem = o.id), 0) as sessoes,
    coalesce((select sum(k.sem_nome) from k where k.ordem = o.id), 0) as fases_sem_sessao,
    coalesce((select sum(k.fases) from k where k.ordem = o.id), 0) as fases
  from o)
select ordem_id, para, estado, pedidos, aceitos, retomadas, reaberturas, sessoes, fases_sem_sessao,
  case when aceitos > 1 + retomadas + reaberturas then 'ACIONADA A MAIS'
       when sessoes > 1 then 'SESSÃO A MAIS'
       when fases_sem_sessao > 0 then 'conferir: sessão não identificada'
       when aceitos = 0 and fases > 0 then 'conferir: sessão sem acionamento registrado'
       when aceitos = 0 then 'sem acionamento aceito'
       when fases = 0 and ultimo < now() - interval '20 minutes' then 'aceita sem sessão'
       when fases = 0 then 'acionada, aguardando a sessão'
       else 'ok' end as veredito
from r order by id;

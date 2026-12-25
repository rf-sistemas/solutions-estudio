-- A8 de referência (D1): identidade de sessão por ordem, com as MESMAS regras da PN-10 (pn10.sql deste commit). SÓ LEITURA, roda em qualquer banco da Central
-- (com ou sem a PN-10 instalada: a chave está escrita aqui, não chama função nova). Janela no CTE "par".
--   chave  = o campo sessao quando é sessão (D3: estável por sessão; D1 com a ponte nova: CLAUDE_CODE_SESSION_ID); quando o campo é a EXECUÇÃO do
--            GitHub (…/actions/runs/N, N ou gha-N; muda a cada fase), vale "sessão <uuid|session_…|cse_…>" escrito no detalhe; senão, nenhuma.
--            session_X e cse_X são a mesma chave.
--   ciclo  = quantas REABERTURAS antes da fase (retomada gravada por quem não é a Central, depois de um impedimento). A retomada AUTOMÁTICA
--            (por = 'central') não abre ciclo: só libera mais um acionamento.
-- Veredito por ordem (o primeiro que valer):
--   ACIONADA A MAIS            acionamentos aceitos > 1 + retomadas (automáticas + reaberturas)
--   SESSÃO A MAIS              algum ciclo com 2 ou mais chaves diferentes  → execução duplicada
--   conferir: sem identidade   algum ciclo com fase de agente e nenhuma chave
--   conferir: misto            ciclo com 1 chave e fase de agente sem chave DEPOIS do vínculo (só a 1ª recebida, antes do vínculo, pode vir sem)
--   ok
-- Ausência de identidade NUNCA vira "ok".
with par as (select interval '24 hours' as janela),
f as (select o.id, o.ordem_id, o.para, o.estado, a.id as aid, a.fase, a.por,
        regexp_replace(case when nullif(btrim(a.sessao), '') is not null and a.sessao !~* '/actions/runs/' and btrim(a.sessao) !~ '^(gha-)?[0-9]+$' then btrim(a.sessao)
             else (regexp_match(coalesce(a.detalhe, ''), '(?:^|[^[:alpha:]])[Ss]ess[ãa]o:?[[:space:]]+([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}|session_[A-Za-z0-9]+|cse_[A-Za-z0-9]+)'))[1] end, '^(session|cse)_', '') as chave
      from pts_hml.ordens o join pts_hml.ordem_atividade a on a.ordem = o.id, par
      where o.tipo <> 'controle' and o.criada_em > now() - par.janela),
c as (select f.*, (select count(*) from f r where r.id = f.id and r.fase = 'retomada' and r.por <> 'central' and r.aid < f.aid
                     and exists (select 1 from f i where i.id = f.id and i.fase = 'impedimento' and i.aid < r.aid)) as ciclo,
             f.por <> 'central' and f.fase in ('recebida', 'sessao_iniciada', 'execucao', 'conclusao', 'impedimento') as do_agente from f),
v as (select c.*, exists (select 1 from c x where x.id = c.id and x.ciclo = c.ciclo and x.do_agente and x.chave is not null and x.aid < c.aid) as depois_do_vinculo from c),
k as (select id, ciclo, count(distinct chave) filter (where do_agente) as chaves, count(*) filter (where do_agente) as fases,
             count(*) filter (where do_agente and chave is null and depois_do_vinculo) as sem_chave_vinculada from v group by id, ciclo),
o as (select o.id, o.ordem_id, o.para, o.estado,
        (select count(*) from pts_hml.acionamentos_central x where x.ordem = o.id and x.status_http between 200 and 299) as aceitos,
        (select count(*) from pts_hml.ordem_atividade a where a.ordem = o.id and a.fase = 'retomada' and a.por = 'central') as retomadas_auto,
        (select coalesce(max(ciclo), 0) from c where c.id = o.id) as reaberturas,
        (select coalesce(max(chaves), 0) from k where k.id = o.id) as max_chaves_ciclo,
        (select count(*) from k where k.id = o.id and k.fases > 0 and k.chaves = 0) as ciclos_sem_identidade,
        (select coalesce(sum(sem_chave_vinculada), 0) from k where k.id = o.id and k.chaves = 1) as fases_sem_chave_vinculadas
      from pts_hml.ordens o, par where o.tipo <> 'controle' and o.criada_em > now() - par.janela)
select ordem_id, para, estado, aceitos, retomadas_auto, reaberturas, max_chaves_ciclo, ciclos_sem_identidade, fases_sem_chave_vinculadas,
  case when aceitos > 1 + retomadas_auto + reaberturas then 'ACIONADA A MAIS'
       when max_chaves_ciclo > 1 then 'SESSÃO A MAIS'
       when ciclos_sem_identidade > 0 then 'conferir: sem identidade'
       when fases_sem_chave_vinculadas > 0 then 'conferir: misto'
       else 'ok' end as veredito
from o order by id;

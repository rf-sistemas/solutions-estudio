-- D6 · conferência do piloto do D6 no Maestro (Central). SÓ LEITURA: roda em transação "read only" e não muda nada.
-- Uso: psql … -v janela=ORD-AAAAMMDD-XXXXXXXX -At -F ' | ' -f conferir_piloto.sql
-- Resultado por linha: item | sim, NAO ou ainda-nao | detalhe. "ainda-nao" = o fato ainda não aconteceu. Qualquer NAO é motivo de parada (desativar-d6.sql).
begin transaction read only;
with j as (select * from pts_hml.janelas where ordem_id = :'janela'),
fim as (select coalesce((select encerrada_em from j), 'infinity'::timestamptz) f),
o as (select x.* from pts_hml.ordens x, j where x.para = 'desenvolvedor-6' and x.tipo <> 'controle' and (x.criada_em between j.inicio - interval '1 day' and least((select f from fim), now()))
        and exists (select 1 from pts_hml.acionamentos_central a where a.ordem = x.id and a.em >= j.inicio)),
at as (select a.* from pts_hml.ordem_atividade a join o on o.id = a.ordem),
ac as (select a.* from pts_hml.acionamentos_central a, j where a.em >= j.inicio and a.em <= (select f from fim)),
ex as (select e.* from pts_hml.d4_ac_execucoes e join o on o.id = e.ordem),
itens(n, item, ok, det) as (
  select 1, 'janela assinada pelo Renato, com o D6 e com escopo fechado', (select versao = 'JANELA/2' and humano = 'renato.couto' and agentes ? 'desenvolvedor-6' and escopo is not null from j),
    coalesce((select agentes::text || ' ate ' || to_char(fim at time zone 'America/Bahia', 'DD/MM HH24:MI') from j), 'janela nao encontrada')
  union all select 2, 'recebimento: cada ordem acionada uma vez (mais uma por retomada)', case when exists (select 1 from ex) then not exists (select 1 from ex where acionamentos > 1 + retomadas) end, (select count(*) || ' ordem(ns)' from ex)
  union all select 3, 'recebimento: uma sessao por vez, nenhuma recebida em dobro', case when exists (select 1 from at where fase = 'recebida') then
      not exists (select 1 from ex join lateral (select count(*) n, count(distinct sessao) s from at where at.ordem = ex.ordem and fase = 'recebida') r on true where r.n <> ex.geracao or r.s <> ex.geracao) end, (select count(*) || ' recebimento(s)' from at where fase = 'recebida')
  union all select 4, 'execucao: nada foi feito fora da janela assinada em tarefa ou acionamento', case when exists (select 1 from o) then not exists (select 1 from o, j where j.escopo is not null and not j.escopo ? o.tarefa)
      and (select count(*) from ac where agente = 'desenvolvedor-6') <= (select (agentes->>'desenvolvedor-6')::int from j) end, (select count(*) || ' de ' || (select agentes->>'desenvolvedor-6' from j) || ' acionamento(s)' from ac where agente = 'desenvolvedor-6')
  union all select 5, 'conclusao: uma por ordem concluida', case when exists (select 1 from o where estado = 'concluida') then not exists (select 1 from o where estado = 'concluida' and (select count(*) from at where at.ordem = o.id and fase = 'conclusao') <> 1) end, (select count(*) || ' concluida(s)' from o where estado = 'concluida')
  union all select 6, 'conclusao: codigo entregue so no ramo da propria ordem, com commit', case when exists (select 1 from o where estado = 'concluida' and tipo = 'executar') then
      not exists (select 1 from o join at on at.ordem = o.id and at.fase = 'conclusao' where o.tipo = 'executar' and at.detalhe !~ ('\nENTREGA: repo=rf-sistemas/solutions-estudio ramo=claude/d6-' || lower(o.ordem_id) || ' commit=[0-9a-f]{40}$')) end, ''
  union all select 7, 'conclusao e impedimento: um aviso a Joana para cada', case when exists (select 1 from at where fase in ('conclusao', 'impedimento')) then
      not exists (select 1 from at where fase in ('conclusao', 'impedimento') and (select count(*) from prova_eventos.dev_fila q where q.atividade = at.id) <> 1) end, (select count(*) || ' aviso(s)' from prova_eventos.dev_fila q join o on o.id = q.ordem)
  union all select 8, 'cancelamento: depois dele o D6 nao registrou nada', case when exists (select 1 from o where estado = 'cancelada') then
      not exists (select 1 from at c join at p on p.ordem = c.ordem and p.id > c.id where c.fase = 'cancelada' and p.fase in ('recebida', 'sessao_iniciada', 'execucao', 'conclusao', 'impedimento'))
      and not exists (select 1 from o join at on at.ordem = o.id and at.fase = 'conclusao' where o.estado = 'cancelada') end, (select count(*) || ' cancelada(s)' from o where estado = 'cancelada')
  union all select 9, 'cancelamento: o D6 ficou livre para a proxima ordem', case when exists (select 1 from o where estado = 'cancelada') then not exists (select 1 from ex join o on o.id = ex.ordem where o.estado = 'cancelada' and ex.estado in ('aguardando', 'em_curso')) end,
      coalesce((select 'presa em ' || string_agg(o.ordem_id, ', ') from ex join o on o.id = ex.ordem where o.estado = 'cancelada' and ex.estado in ('aguardando', 'em_curso')), '')
  union all select 10, 'isolamento: nenhum outro desenvolvedor de D4 a D8 foi acionado', (select not exists (select 1 from ac where agente ~ '^desenvolvedor-[4578]$') from j), ''
  union all select 11, 'isolamento: o D6 nao escreveu em ordem alheia, nem outro na dele', (select not exists (select 1 from pts_hml.ordem_atividade a, j where a.em >= j.inicio and (a.por = 'desenvolvedor-6') <> (a.agente = 'desenvolvedor-6')
      and a.fase in ('recebida', 'sessao_iniciada', 'execucao', 'conclusao') and 'desenvolvedor-6' in (a.por, a.agente)) from j), ''
  union all select 12, 'encerramento: a janela fechou', (select case when encerrada_em is not null then true end from j), coalesce((select motivo_fim from j), '')
  union all select 13, 'encerramento: canal do D6 desligado e nenhum acionamento dele depois de fechar', (select case when encerrada_em is not null then (exists (select 1 from pts_hml.janelas z where z.encerrada_em is null and z.agentes ? 'desenvolvedor-6') or not (select ativo from pts_hml.canais where agente = 'desenvolvedor-6'))
      and not exists (select 1 from pts_hml.acionamentos_central a where a.agente = 'desenvolvedor-6' and a.em > j.encerrada_em and not exists (select 1 from pts_hml.janelas z where z.agentes ? 'desenvolvedor-6' and z.inicio <= a.em and z.inicio > j.inicio)) end from j), ''
  union all select 14, 'encerramento: nenhuma ordem do D6 ficou aberta', (select case when encerrada_em is not null then not exists (select 1 from o where estado in ('pendente', 'acionada', 'recebida', 'em_execucao')) end from j),
      coalesce((select string_agg(ordem_id || ' ' || estado, ', ') from o where estado in ('pendente', 'acionada', 'recebida', 'em_execucao')), ''))
select lpad(n::text, 2, '0') || ' ' || item, case when ok then 'sim' when not ok then 'NAO' when not exists (select 1 from j) then 'NAO' else 'ainda-nao' end, det from itens order by n;
rollback;

-- PIL-01 (TSK-20261222-00PAB8 · ORD-20261223-SBT1XA84) — pts_hml.resumo_noite: resumo das atividades da Central/PTS num período.
-- PROPOSTA: não aplicada em banco nenhum. Aplicar no HML só depois da auditoria do D3 e da decisão do Renato.
--
-- ESTRITAMENTE LEITURA: função STABLE (o Postgres recusa INSERT/UPDATE/DELETE dentro dela), SECURITY INVOKER (não empresta permissão
-- a quem chama), sem SQL dinâmico e sem chamar nenhuma outra função do pts_hml. Não cria tabela, gatilho, cron nem permissão.
--
-- Período [inicio, fim). Sem período: a última noite que já começou, das 18:00 às 06:00 de Bahia (se ainda não acabou, vai até agora).
-- p_agora só existe para reproduzir um resumo antigo e para os testes; o normal é não informar.
-- Todos os horários saem em horário de Bahia, com o fuso escrito (-03:00).
--
-- O que NÃO se mistura:
--   atividade_no_periodo  = FATOS (fases gravadas em ordem_atividade dentro do período). Uma ordem pode aparecer em mais de um grupo.
--   situacao_no_corte     = ESTADO de cada ordem aberta no corte (fim do período ou agora), refeito a partir das fases até ali.
--   "pendente" é só o estado pendente; acionada, recebida e em_execucao aparecem com o nome delas.
--   Ordem vencida continua "pendente" no registro (ninguém a encerra): por isso cada item leva "vencida" e o total vem separado.
--   Ordem de controle (reabrir/cancelar) nasce "concluida" no registro, mas não é trabalho concluído: só conta em ordens_de_controle.
-- Referência verificável: código da ordem + id da fase + hash da fase (cadeia da v5.7); nos eventos do PTS, tarefa + seq + sha256.

create or replace function pts_hml.resumo_noite(
  p_inicio timestamptz default null, p_fim timestamptz default null, p_agora timestamptz default null)
returns jsonb language plpgsql stable security invoker
set search_path = pg_catalog, pg_temp
set timezone = 'America/Bahia'
as $$
declare
  agora timestamptz := coalesce(p_agora, now());
  ini timestamptz := p_inicio; fim timestamptz := p_fim; corte timestamptz;
  atividade jsonb; situacao jsonb; divergencias jsonb; controle jsonb; pts jsonb;
begin
  if (p_inicio is null) <> (p_fim is null) then
    raise exception 'resumo_noite: informe início e fim, ou nenhum dos dois' using errcode = '22023'; end if;
  if ini is null then
    ini := date_trunc('day', agora - interval '18 hours') + interval '18 hours';
    fim := ini + interval '12 hours';
  end if;
  if not isfinite(ini) or not isfinite(fim) or not isfinite(agora) then
    raise exception 'resumo_noite: datas têm de ser finitas' using errcode = '22023'; end if;
  if fim <= ini then raise exception 'resumo_noite: o fim tem de ser depois do início' using errcode = '22023'; end if;
  if fim - ini > interval '7 days' then raise exception 'resumo_noite: período máximo de 7 dias' using errcode = '22023'; end if;
  if ini > agora then raise exception 'resumo_noite: o período ainda não começou' using errcode = '22023'; end if;
  corte := least(fim, agora);

  with fases as (      -- fases que mudam o estado, com a mesma tabela de pts_hml._fase
    select a.id, a.ordem, case a.fase when 'acionamento' then 'acionada' when 'recebida' then 'recebida' when 'sessao_iniciada' then 'recebida'
        when 'execucao' then 'em_execucao' when 'impedimento' then 'impedida' when 'conclusao' then 'concluida'
        when 'retomada' then 'pendente' when 'cancelada' then 'cancelada' end as novo, a.em < corte as ate_corte
      from pts_hml.ordem_atividade a
     where a.fase in ('acionamento','recebida','sessao_iniciada','execucao','impedimento','conclusao','retomada','cancelada')
  ), ult_retomada as (
    select ordem, max(id) as id from fases where novo = 'pendente' and ate_corte group by ordem
  ), validas as (      -- concluída/cancelada é final: o que vier depois não muda o estado, até uma retomada
    select f.*, min(f.id) filter (where f.novo in ('concluida','cancelada')) over (partition by f.ordem) as final_id
      from fases f left join ult_retomada r on r.ordem = f.ordem where f.ate_corte and f.id >= coalesce(r.id, 0)
  ), estado as (
    select distinct on (ordem) ordem, novo from validas where final_id is null or id <= final_id order by ordem, id desc
  ), ordens as (
    select o.id, coalesce(o.ordem_id, o.codigo) as codigo, o.para, o.tarefa, o.tipo, o.prioridade, o.criada_em, o.expira_em, o.estado as estado_registro,
           coalesce(e.novo, 'pendente') as estado_corte,
           coalesce(o.expira_em <= corte, false) as vencida,
           exists (select 1 from fases f where f.ordem = o.id and not f.ate_corte) as mudou_depois
      from pts_hml.ordens o left join estado e on e.ordem = o.id
     where o.tipo <> 'controle' and o.criada_em < corte
  ), fatos as (
    select case a.fase when 'emitida' then 'emitidas' when 'recebida' then 'recebidas' when 'conclusao' then 'concluidas'
             when 'impedimento' then 'impedidas' when 'cancelada' then 'canceladas' when 'retomada' then 'retomadas' end as grupo,
           a.ordem, a.id, jsonb_build_object('ordem', o.codigo, 'tarefa', o.tarefa, 'para', o.para, 'tipo', o.tipo, 'em', a.em, 'por', a.por,
             'detalhe', left(a.detalhe, 200), 'estado_no_corte', o.estado_corte, 'fase_id', a.id, 'fase_hash', a.hash) as item
      from pts_hml.ordem_atividade a join ordens o on o.id = a.ordem
     where a.em >= ini and a.em < corte and a.fase in ('emitida','recebida','conclusao','impedimento','cancelada','retomada')
  ), grupos(grupo) as (values ('emitidas'),('recebidas'),('concluidas'),('impedidas'),('canceladas'),('retomadas')
  ), estados(estado) as (values ('pendente'),('acionada'),('recebida'),('em_execucao'),('impedida'))
  select
    (select jsonb_object_agg(g.grupo, (select jsonb_build_object('ordens', count(distinct f.ordem), 'registros', count(f.id),
        'itens', coalesce(jsonb_agg(f.item order by f.id), '[]'::jsonb)) from fatos f where f.grupo = g.grupo)) from grupos g),
    (select jsonb_object_agg(s.estado, (select jsonb_build_object('ordens', count(*), 'validas', count(*) filter (where not o.vencida),
        'vencidas', count(*) filter (where o.vencida),
        'itens', coalesce(jsonb_agg(jsonb_build_object('ordem', o.codigo, 'tarefa', o.tarefa, 'para', o.para, 'tipo', o.tipo, 'prioridade', o.prioridade,
          'criada_em', o.criada_em, 'expira_em', o.expira_em, 'vencida', o.vencida) order by o.id), '[]'::jsonb))
        from ordens o where o.estado_corte = s.estado)) from estados s),
    -- conferência: sem fase posterior ao corte, o estado refeito tem de ser igual ao gravado na ordem
    (select coalesce(jsonb_agg(jsonb_build_object('ordem', o.codigo, 'pelas_fases', o.estado_corte, 'no_registro', o.estado_registro) order by o.id), '[]'::jsonb)
       from ordens o where not o.mudou_depois and o.estado_corte <> o.estado_registro)
    into atividade, situacao, divergencias;

  select jsonb_build_object('ordens', count(*), 'itens', coalesce(jsonb_agg(jsonb_build_object('ordem', coalesce(o.ordem_id, o.codigo),
      'classe', o.classe, 'referencia', o.referencia, 'criada_em', o.criada_em) order by o.id), '[]'::jsonb))
    into controle from pts_hml.ordens o where o.tipo = 'controle' and o.criada_em >= ini and o.criada_em < corte;

  select jsonb_build_object('tarefas', count(*), 'eventos', coalesce(sum(t.n), 0), 'itens', coalesce(jsonb_agg(jsonb_build_object('tarefa', t.tarefa,
      'eventos', t.n, 'seq_inicial', t.s1, 'seq_final', t.s2, 'por_tipo', t.tipos, 'sha256_final', t.sha) order by t.tarefa), '[]'::jsonb))
    into pts from (
      select x.tarefa, sum(x.n)::int as n, min(x.s1) as s1, max(x.s2) as s2, jsonb_object_agg(x.tipo, x.n) as tipos,
             (select e2.sha256 from pts_hml.eventos e2 where e2.tarefa = x.tarefa and e2.seq = max(x.s2)) as sha
        from (select e.tarefa, e.tipo, count(*)::int as n, min(e.seq) as s1, max(e.seq) as s2 from pts_hml.eventos e
               where e.gravado_em >= ini and e.gravado_em < corte group by e.tarefa, e.tipo) x group by x.tarefa) t;

  return jsonb_build_object('v', 'PTS-RESUMO-NOITE/1', 'fuso', 'America/Bahia',
    'periodo', jsonb_build_object('inicio', ini, 'fim', fim, 'corte', corte, 'em_andamento', agora < fim),
    'atividade_no_periodo', atividade, 'situacao_no_corte', situacao, 'ordens_de_controle', controle, 'eventos_pts', pts,
    'divergencias', divergencias);
end $$;

-- Permissões: nenhuma concessão. Só o dono do esquema executa; abrir para a pts-hml ou para o MCP é outra decisão do Renato.
revoke all on function pts_hml.resumo_noite(timestamptz, timestamptz, timestamptz) from public, anon, authenticated, service_role;

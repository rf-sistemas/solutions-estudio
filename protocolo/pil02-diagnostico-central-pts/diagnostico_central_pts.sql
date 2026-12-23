-- PIL-02 (TSK-20261223-PJCHZD · ORD-20261223-Y24Z30CX) — pts_hml.diagnostico_central_pts: divergências entre a Central e o PTS.
-- PROPOSTA: não aplicada em banco nenhum. Aplicar no HML só depois da auditoria do D3 e da decisão do Renato.
--
-- ESTRITAMENTE LEITURA: STABLE (o Postgres recusa INSERT/UPDATE/DELETE dentro dela), SECURITY INVOKER, sem SQL dinâmico e sem chamar
-- outra função do pts_hml. Não cria tabela, gatilho, cron nem permissão. Não devolve texto de ordem, detalhe de fase, nota nem envelope.
--
-- Compara o que a CENTRAL diz (ordens + ordem_atividade) com o que o PTS diz (tarefas + eventos), ordem por ordem.
-- Não refaz o que já existe: ordem × fases é o resumo_noite (PIL-01); a leitura de UM evento é o despertar v0.3; mover estado é o C-8.
--
-- natureza (o que falta fazer):
--   trabalho_real            = o trabalho não terminou ou voltou: alguém tem de executar ou destravar
--   pendencia_administrativa = o trabalho terminou na Central; falta só o registro
--   a_verificar              = os registros não bastam para dizer qual dos dois; alguém tem de olhar
-- Uma ordem gera no máximo um item por código. Fase repetida não repete item (aparece em "registros").

create or replace function pts_hml.diagnostico_central_pts(p_desde timestamptz default null, p_tarefa text default null)
returns jsonb language plpgsql stable security invoker
set search_path = pg_catalog, pg_temp
set timezone = 'America/Bahia'
as $$
declare desde timestamptz := coalesce(p_desde, now() - interval '30 days'); r jsonb;
begin
  if not isfinite(desde) or desde > now() then
    raise exception 'diagnostico_central_pts: o início tem de ser uma data finita e passada' using errcode = '22023'; end if;

  with alvo as (       -- ordens de trabalho (controle fica fora) com alguma fase, ou criadas, desde o início pedido
    select o.id, coalesce(o.ordem_id, o.codigo) as codigo, o.para, o.tarefa, o.tipo, o.estado,
           o.estado in ('pendente','acionada','recebida','em_execucao') as aberta, coalesce(o.expira_em <= now(), false) as vencida, o.criada_em,
           t.estado as pts_estado, t.seq as pts_seq, t.bloqueio
      from pts_hml.ordens o left join pts_hml.tarefas t on t.id = o.tarefa
     where o.tipo <> 'controle' and (p_tarefa is null or o.tarefa = p_tarefa)
       and (o.criada_em >= desde or exists (select 1 from pts_hml.ordem_atividade a where a.ordem = o.id and a.em >= desde))
  ), fato as (         -- a última conclusão (ordem concluída) ou o último impedimento (ordem impedida)
    select x.*, f.id as fase_id, f.hash as fase_hash, f.em as fase_em, f.registros, e.n_linhas, e.ramo, e.sha, e.n_commits
      from alvo x
      left join lateral (select a.id, a.hash, a.em, a.detalhe, count(*) over () as registros from pts_hml.ordem_atividade a
          where a.ordem = x.id and a.fase = case x.estado when 'concluida' then 'conclusao' when 'impedida' then 'impedimento' end
          order by a.id desc limit 1) f on true
      -- linha ENTREGA: mesma forma exigida pelo Maestro e pela regra C-8; vale só com UMA linha na última conclusão
      left join lateral (select count(*) filter (where a.id = f.id) as n_linhas, count(distinct m[3]) as n_commits,
            max(m[2]) filter (where a.id = f.id) as ramo, max(m[3]) filter (where a.id = f.id) as sha
          from pts_hml.ordem_atividade a,
            regexp_matches(a.detalhe, '^[ \t]*ENTREGA:[ \t]*repo=([\w.-]+/[\w.-]+)[ \t]+ramo=(\S+)[ \t]+commit=([0-9a-f]{40})[ \t\r]*$', 'gn') m
          where a.ordem = x.id and a.fase = 'conclusao') e on true
  ), visto as (        -- o que o PTS registrou a respeito
    select f.*, coalesce(f.n_linhas, 0) = 1 as entrega_ok, c.seq_cita, c.cita_depois, s.seq_estado, s.devolvida, s.avancou_em,
           -- ordem de execução mais nova na mesma tarefa, ainda valendo: é ela que explica o estado da tarefa
           exists (select 1 from pts_hml.ordens n where n.tarefa = f.tarefa and n.tipo = 'executar' and n.id > f.id
                     and n.estado not in ('cancelada','recusada')
                     and not (n.estado in ('pendente','acionada','recebida','em_execucao') and coalesce(n.expira_em <= now(), false))) as superada
      from fato f
      left join lateral (select max(v.seq) as seq_cita, coalesce(bool_or(v.gravado_em >= f.fase_em), false) as cita_depois
          from pts_hml.eventos v where v.tarefa = f.tarefa and strpos(v.dados::text, f.codigo) > 0) c on true
      left join lateral (select max(v.seq) as seq_estado,
            coalesce(bool_or(v.dados->>'estado' in ('erro','atribuida') and v.gravado_em > f.fase_em), false) as devolvida,
            max(v.gravado_em) filter (where v.dados->>'estado' = 'executada') as avancou_em
          from pts_hml.eventos v where v.tarefa = f.tarefa and v.tipo = 'estado') s on true
  ), item as (
    select v.*, d.codigo_div, d.natureza, d.falta from visto v cross join lateral (values
      -- conclusão na Central, PTS parado
      ('conclusao_sem_transicao', 'pendencia_administrativa', 'registrar no PTS os estados que a entrega já cumpriu',
        v.tipo = 'executar' and v.estado = 'concluida' and v.entrega_ok and not v.superada and not v.devolvida and v.pts_estado in ('criada','atribuida','em_execucao')),
      ('conclusao_sem_evidencia', 'a_verificar', 'conferir se houve entrega: a última conclusão não tem uma única linha ENTREGA válida',
        v.tipo = 'executar' and v.estado = 'concluida' and not v.entrega_ok),
      ('entregas_diferentes', 'a_verificar', 'dizer qual commit vale: a ordem foi concluída com commits diferentes',
        v.estado = 'concluida' and v.n_commits > 1),
      ('devolvida_sem_ordem_nova', 'trabalho_real', 'corrigir: a tarefa voltou depois da conclusão e não há ordem nova valendo',
        v.tipo = 'executar' and v.estado = 'concluida' and v.devolvida and not v.superada and v.pts_estado in ('erro','atribuida','em_execucao')),
      ('conclusao_sem_nota', 'pendencia_administrativa', 'registrar no PTS a nota da conclusão',
        v.estado = 'concluida' and v.pts_estado is not null and v.fase_id is not null and not v.cita_depois),
      -- impedimento na Central
      ('impedimento_sem_nota', 'trabalho_real', 'destravar a ordem; o PTS nem sabe do impedimento',
        v.estado = 'impedida' and v.pts_estado is not null and not v.superada and not v.cita_depois),
      ('impedida_com_pts_adiante', 'a_verificar', 'conferir se o trabalho foi feito por outro caminho: a ordem está impedida e a tarefa foi entregue depois dela',
        v.tipo = 'executar' and v.estado = 'impedida' and v.pts_estado in ('executada','em_teste','aguardando_aprovacao','aprovada','publicada') and v.avancou_em >= v.criada_em),
      -- PTS adiante de ordem aberta
      ('pts_adiante_da_central', 'a_verificar', 'conferir a entrega: o PTS diz executada e a Central não tem a conclusão',
        v.tipo = 'executar' and v.aberta and v.pts_estado in ('executada','em_teste','aguardando_aprovacao','aprovada') and v.avancou_em >= v.criada_em),
      ('tarefa_encerrada_com_ordem_aberta', 'pendencia_administrativa', 'encerrar a ordem: a tarefa já acabou no PTS',
        v.aberta and v.pts_estado in ('publicada','rejeitada','cancelada')),
      ('ordem_sem_tarefa', 'a_verificar', 'dizer a que tarefa a ordem pertence', v.pts_estado is null and v.estado in ('concluida','impedida'))
    ) d(codigo_div, natureza, falta, vale) where d.vale
  )
  select jsonb_build_object('v', 'PTS-DIAG-CENTRAL/1', 'desde', desde, 'lido_em', now(), 'tarefa', p_tarefa,
    'ordens_lidas', (select count(*) from visto),
    'ordens_coerentes', (select count(*) from visto v where not exists (select 1 from item i where i.id = v.id)),
    'ordens_divergentes', (select count(distinct i.id) from item i),
    -- concluídas cujo estado no PTS é explicado por ordem mais nova: contadas, para não sumirem caladas
    'cobertas_por_ordem_mais_nova', (select count(*) from visto v where v.tipo = 'executar' and v.estado = 'concluida' and v.superada),
    'por_natureza', (select jsonb_object_agg(n, (select count(*) from item i where i.natureza = n)) from unnest(array['trabalho_real','pendencia_administrativa','a_verificar']) n),
    'por_codigo', (select coalesce(jsonb_object_agg(k.codigo_div, k.n), '{}'::jsonb) from (select codigo_div, count(*) n from item group by 1) k),
    'itens', (select coalesce(jsonb_agg(jsonb_build_object('codigo', i.codigo_div, 'natureza', i.natureza, 'falta', i.falta,
        'ordem', i.codigo, 'tarefa', i.tarefa, 'para', i.para, 'tipo', i.tipo,
        'central', jsonb_build_object('estado', i.estado, 'vencida', i.aberta and i.vencida, 'fase_id', i.fase_id, 'fase_hash', i.fase_hash, 'em', i.fase_em, 'registros', coalesce(i.registros, 0)),
        'pts', jsonb_build_object('estado', i.pts_estado, 'seq', i.pts_seq, 'seq_ultimo_estado', i.seq_estado, 'seq_ultima_citacao', i.seq_cita, 'bloqueio', i.bloqueio),
        'entrega', case when i.entrega_ok then jsonb_build_object('ramo', i.ramo, 'commit', i.sha) end)
        order by array_position(array['trabalho_real','a_verificar','pendencia_administrativa'], i.natureza), i.id, i.codigo_div), '[]'::jsonb) from item i))
  into r;
  return r;
end $$;

-- Permissões: nenhuma concessão. Abrir para a pts-hml ou para o MCP é outra decisão do Renato.
revoke all on function pts_hml.diagnostico_central_pts(timestamptz, text) from public, anon, authenticated, service_role;

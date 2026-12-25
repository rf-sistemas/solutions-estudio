-- Estado operacional da Central para a Joana, numa leitura só (D1 · ordem urgente de 24/12/2026 · TSK-20261223-PYGHAP). LABORATÓRIO, NÃO APLICADO.
-- O que resolve: a Joana deixa de pedir ao Renato leituras no banco (conferir.sql, canais, emissores, gatilhos) e deixa de repetir pts_tarefa,
-- central_atividade, central_janela e central_fila a cada passo, que eram a maior parte das chamadas e esgotavam o limite de 60/h.
-- SÓ LEITURA: função STABLE (o Postgres recusa INSERT/UPDATE/DELETE dentro dela); o único EXECUTE tem texto fixo (a prova do ritmo, só se instalado).
-- Projeção FECHADA: nenhum texto de ordem, envelope, assinatura, token, URL de canal ou hash de token sai daqui; detalhe e nota saem cortados em 300.
-- Permissão: só service_role (a Edge mcp-estudio, que já confere o login e o papel da Joana). anon e authenticated: nada.
-- "pode_emitir_agora" usa as MESMAS contas da Central: _central_saldo (política, janela, quantidade, teto 24 h, orçamento), agente ocupado, intervalo do canal e, com o
-- ritmo pós-piloto (ad4908c) instalado e ligado, a mesma prova de conclusão (pts_hml.d1_sessao_encerrada). É informação: quem decide é a Central.
-- Volta: joana_operacional_volta.sql.
begin;
do $$ begin
  if to_regprocedure('public.joana_operacional(jsonb)') is not null then raise exception 'PARAR: joana_operacional já existe'; end if;
  if to_regprocedure('pts_hml._central_politica(text)') is null or to_regclass('pts_hml.janelas') is null or to_regclass('pts_hml.acionamentos_central') is null then
    raise exception 'PARAR: a Central (JANELA/2) não está instalada neste banco'; end if;
end $$;

create function public.joana_operacional(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare
  desde timestamptz; tarefas text[]; j pts_hml.janelas; r jsonb; ritmo boolean := false; lim int := 40; prova jsonb := '{}'::jsonb; a text; v boolean;
begin
  begin desde := coalesce((p->>'desde')::timestamptz, now() - interval '2 hours'); exception when others then raise exception 'desde inválido' using errcode = '22023'; end;
  desde := greatest(desde, now() - interval '48 hours');
  if jsonb_typeof(coalesce(p->'tarefas', '[]')) <> 'array' or jsonb_array_length(coalesce(p->'tarefas', '[]')) > 5 then
    raise exception 'tarefas: lista de até 5 códigos' using errcode = '22023'; end if;
  select coalesce(array_agg(x), '{}') into tarefas from jsonb_array_elements_text(coalesce(p->'tarefas', '[]')) x where x ~ '^TSK-[0-9]{8}-[A-Z0-9]{5,8}$';
  select * into j from janelas where encerrada_em is null and fim > now() order by id desc limit 1;
  ritmo := to_regprocedure('pts_hml.d1_sessao_encerrada(text)') is not null and pts_hml.cfg('d1_intervalo_por_conclusao') = 'true'::jsonb;
  if ritmo then   -- a mesma prova de conclusão do ritmo pós-piloto (ad4908c); sem ele instalado e ligado, ninguém fica dispensado do intervalo
    for a in select agente from canais loop execute 'select pts_hml.d1_sessao_encerrada($1)' into v using a; prova := prova || jsonb_build_object(a, coalesce(v, false)); end loop;
  end if;

  with ag as (
    select c.agente, c.ativo, c.tipo, c.intervalo_min, c.limite_dia, pts_hml._central_saldo(c.agente) sal,
      (select max(x.em) from acionamentos_central x where x.agente = c.agente) ult,
      (select x.resultado from acionamentos_central x where x.agente = c.agente order by x.em desc, x.id desc limit 1) ult_res,
      (select array_agg(o.ordem_id order by o.id) from ordens o where o.para = c.agente and o.tipo <> 'controle' and o.estado in ('acionada', 'recebida', 'em_execucao')) curso,
      coalesce((prova->>c.agente)::boolean, false) conclusao_ok
    from canais c
  ), mot as (
    select g.*, case when g.ult is not null then g.ult + make_interval(mins => g.intervalo_min) end livre_em,
      case
        when not coalesce((g.sal->>'pode')::boolean, false) then coalesce(g.sal->>'detalhe', 'a Central não aciona: ' || coalesce(g.sal->>'motivo', '?'))
        when not g.ativo then 'canal inativo: a ordem fica para a rotina do próprio agente'
        when g.curso is not null then 'agente com ordem em curso: ' || array_to_string(g.curso, ', ')
        when g.ult is not null and g.ult > now() - make_interval(mins => g.intervalo_min) and not g.conclusao_ok
          then 'intervalo do canal até ' || to_char((g.ult + make_interval(mins => g.intervalo_min)) at time zone 'America/Bahia', 'HH24:MI') || ' (Bahia)'
      end motivo from ag g
  )
  select jsonb_build_object('v', 'JOANA-OPERACIONAL/1', 'lido_em', now(), 'desde', desde, 'cursor', now(),
    'como_usar', 'Uma chamada traz o que antes pedia central_janela, central_fila, central_atividade e pts_tarefa. Passe "desde" = o "cursor" da leitura anterior para receber só o que mudou. pode_emitir_agora=true: emita a próxima ordem sem esperar o Renato; false: o motivo diz o que falta.',
    'janela', case when j.id is null then null else jsonb_build_object('ordem', j.ordem_id, 'inicio', j.inicio, 'fim', j.fim,
        'minutos_restantes', floor(extract(epoch from j.fim - now()) / 60)::int, 'agentes', j.agentes, 'tarefas_no_escopo', case when j.escopo is null then null else jsonb_array_length(j.escopo) end) end,
    'ritmo_pos_piloto', case when to_regprocedure('pts_hml.d1_sessao_encerrada(text)') is null then 'não instalado' when ritmo then 'ligado' else 'instalado, desligado' end,
    'agentes', (select coalesce(jsonb_agg(jsonb_build_object('agente', m.agente, 'pode_emitir_agora', m.motivo is null,
        'motivo', coalesce(m.motivo, case when m.conclusao_ok then 'livre: a última sessão terminou com conclusão comprovada' else 'livre' end),
        'canal', jsonb_build_object('ativo', m.ativo, 'tipo', m.tipo, 'intervalo_min', m.intervalo_min, 'limite_dia', m.limite_dia),
        'saldo', jsonb_build_object('bloqueado', m.sal->'bloqueado', 'max_janela', m.sal->'max_janela', 'teto_24h', m.sal->'teto_24h', 'usados_24h', m.sal->'usados_24h',
          'janela', m.sal->'janela', 'quantidade_janela', m.sal->'quantidade_janela', 'usados_janela', m.sal->'usados_janela', 'saldo', m.sal->'saldo'),
        'acionamentos', jsonb_build_object('ultimo_em', m.ult, 'ultimo_resultado', m.ult_res, 'intervalo_livre_em', m.livre_em),
        'em_curso', to_jsonb(m.curso)) order by m.agente), '[]') from mot m),
    'ordens_abertas', (select coalesce(jsonb_agg(x order by x->>'criada_em'), '[]') from (select jsonb_build_object('codigo', o.ordem_id, 'para', o.para, 'tarefa', o.tarefa, 'tipo', o.tipo,
        'finalidade', substring(o.texto from '^\[finalidade: *([a-z0-9-]{1,60})\]'), 'estado', o.estado, 'criada_em', o.criada_em, 'expira_em', o.expira_em, 'vencida', coalesce(o.expira_em <= now(), false),
        'ultima_fase', (select jsonb_build_object('fase', a.fase, 'em', a.em, 'por', a.por) from ordem_atividade a where a.ordem = o.id order by a.id desc limit 1)) x
      from ordens o where o.tipo <> 'controle' and o.estado in ('pendente', 'acionada', 'recebida', 'em_execucao', 'impedida') and o.criada_em > now() - interval '7 days'
      order by o.id desc limit lim) z),
    'novidades', jsonb_build_object(
      'fases', (select coalesce(jsonb_agg(x order by x->>'em'), '[]') from (select jsonb_build_object('codigo', o.ordem_id, 'para', o.para, 'tarefa', o.tarefa, 'fase', a.fase, 'por', a.por, 'em', a.em, 'detalhe', case when a.fase in ('emitida', 'retomada', 'reaberta') then null else left(a.detalhe, 300) end) x
          from ordem_atividade a join ordens o on o.id = a.ordem where a.em > desde order by a.id desc limit 80) z),
      'eventos', (select coalesce(jsonb_agg(x order by x->>'gravado_em'), '[]') from (select jsonb_build_object('tarefa', e.tarefa, 'seq', e.seq, 'tipo', e.tipo, 'por', e.por, 'gravado_em', e.gravado_em,
            'estado', e.dados->>'estado', 'texto', left(coalesce(e.dados->>'texto', e.dados->>'obs'), 300)) x from eventos e where e.gravado_em > desde order by e.gravado_em desc limit 60) z),
      'entregas_confirmadas', (select coalesce(jsonb_agg(x order by x->>'em'), '[]') from (select jsonb_build_object('codigo', o.ordem_id, 'para', o.para, 'tarefa', o.tarefa, 'tipo', o.tipo, 'em', a.em,
            'finalidade', substring(o.texto from '^\[finalidade: *([a-z0-9-]{1,60})\]'),
            'entrega', (select jsonb_build_object('repo', m[1], 'ramo', m[2], 'commit', m[3]) from regexp_matches(a.detalhe, '(?n)^[ \t]*ENTREGA:[ \t]*repo=([\w.-]+/[\w.-]+)[ \t]+ramo=(\S+)[ \t]+commit=([0-9a-f]{40})[ \t\r]*$') m limit 1),
            'conclusao_do_proprio_agente', exists (select 1 from canais c where c.agente = o.para and c.emissor = a.por)) x
          from ordem_atividade a join ordens o on o.id = a.ordem where a.fase = 'conclusao' and a.em > desde and o.estado = 'concluida' order by a.id desc limit 30) z)),
    'tarefas', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'projeto', t.projeto, 'estado', t.estado, 'seq', t.seq, 'executor', t.executor, 'revisor', t.revisor, 'bloqueio', t.bloqueio,
        'atualizado_em', t.atualizado_em, 'ultimos_eventos', (select coalesce(jsonb_agg(jsonb_build_object('seq', e.seq, 'tipo', e.tipo, 'por', e.por, 'gravado_em', e.gravado_em, 'estado', e.dados->>'estado',
          'texto', left(coalesce(e.dados->>'texto', e.dados->>'obs'), 300)) order by e.seq desc), '[]') from (select * from eventos x where x.tarefa = t.id order by x.seq desc limit 5) e)) order by t.id), '[]')
      from tarefas t where t.id = any (tarefas)),
    'decisoes_pendentes', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'tarefa', d.tarefa, 'motivo', d.motivo, 'criado_em', d.criado_em, 'detalhe', left(d.detalhe, 200)) order by d.id), '[]')
      from decisoes d where d.decidido_em is null),
    'alertas_24h', (select coalesce(jsonb_agg(jsonb_build_object('tipo', a.tipo, 'agente', a.agente, 'em', a.em, 'detalhe', left(a.detalhe, 200)) order by a.em desc), '[]')
      from (select * from alertas where em > now() - interval '24 hours' order by em desc limit 20) a),
    -- o que o Renato conferia à mão para a Joana: cada item com ok; nada aqui muda estado
    'protecoes', jsonb_build_array(
      jsonb_build_object('item', 'S20: 4 gatilhos de proteção ativos', 'ok', (select count(*) = 4 from pg_trigger where tgname in ('d4_projeto_auditar', 'd4_projeto_entrega', 'd4_ordem_unica', 'd4_ordem_unica_volta_a_viver') and tgenabled = 'O')),
      jsonb_build_object('item', 'S20: nenhuma chave com duas ordens ativas', 'ok', case when to_regprocedure('pts_hml.d4_fila_classificada(timestamptz)') is null then null else
        not exists (select 1 from pts_hml.d4_fila_classificada(now()) where categoria in ('pendente_valida', 'em_andamento', 'duplicada', 'sem_validade_legado') group by chave having count(*) > 1) end),
      jsonb_build_object('item', 'Guardas da JANELA/2 e do piloto ativas', 'ok', (select count(*) = 2 from pg_trigger where tgrelid = 'pts_hml.acionamentos_central'::regclass and tgname in ('acionamento_guarda', 'd3_despertar_guarda') and tgenabled = 'O')),
      jsonb_build_object('item', 'C-8 instalado e desligado', 'ok', case when to_regprocedure('pts_hml.c8_conciliar(text,boolean,boolean)') is null then null else pts_hml.cfg('c8_estados_central') is distinct from 'true'::jsonb end),
      jsonb_build_object('item', 'D3: canal ativo e emissor válido (R-1)', 'ok', exists (select 1 from canais c join emissores e on e.id = c.emissor where c.agente = 'desenvolvedor-3' and c.ativo and e.ativo and coalesce(e.expira_em > now() + interval '24 hours', true)),
        'emissor_expira_em', (select e.expira_em from canais c join emissores e on e.id = c.emissor where c.agente = 'desenvolvedor-3')),
      jsonb_build_object('item', 'D1: canal ativo e emissor válido', 'ok', exists (select 1 from canais c join emissores e on e.id = c.emissor where c.agente = 'dev1-claude' and c.ativo and e.ativo and coalesce(e.expira_em > now() + interval '24 hours', true))),
      jsonb_build_object('item', 'Piloto do D3 (d3_despertar)', 'ok', coalesce((pts_hml.cfg('d3_despertar')->>'ativo')::boolean, false)),
      jsonb_build_object('item', 'Ritmo pós-piloto (ad4908c)', 'ok', ritmo, 'estado', case when to_regprocedure('pts_hml.d1_sessao_encerrada(text)') is null then 'não instalado' when ritmo then 'ligado' else 'desligado' end))
  ) into r;
  return r;
end $$;
comment on function public.joana_operacional(jsonb) is 'JOANA-OPERACIONAL/1 (D1): leitura consolidada e fechada da Central para a Joana. Só leitura. Volta: joana_operacional_volta.sql';
revoke all on function public.joana_operacional(jsonb) from public, anon, authenticated;
grant execute on function public.joana_operacional(jsonb) to service_role;
commit;

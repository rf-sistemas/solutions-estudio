-- Volta de c8_fechamento.sql: devolve letra por letra as duas funções de 04cb4fb, tira as duas novas e a chave c8_focal.
-- O C-8 de 04cb4fb fica instalado, como estava. Estados já gravados ficam: são eventos da cadeia. Rodar ANTES de c8_conciliacao_volta.sql.
begin;
do $c8$ declare q text; begin
  select string_agg(f.nome || ' (lido: ' || coalesce(md5(p.prosrc), 'ausente') || ')', '; ') into q from (values
    ('pts_hml.c8_conciliar(text,boolean,boolean)', '283041e7607d06bba0bec666877457c7', 'plpgsql v invoker search_path=pts_hml, extensions, pg_temp'),
    ('pts_hml.d1_fato_estado(text,text)', 'a62ba86775463a45ff055ecbb4649bc7', 'plpgsql s invoker search_path=pts_hml, pg_temp')) f(nome, m, a) left join pg_proc p on p.oid = to_regprocedure(f.nome) left join pg_language l on l.oid = p.prolang
   where (md5(p.prosrc), concat_ws(' ', l.lanname, p.provolatile::text, case when p.prosecdef then 'definer' else 'invoker' end, array_to_string(p.proconfig, ';'))) is distinct from (f.m, f.a);
  if q is not null then raise exception 'C-8 focal: o que está instalado não é este delta: %. Nada mudou', q; end if;
end $c8$;
create or replace function pts_hml.c8_conciliar(p_tarefa text, p_gravar boolean default false, p_acorda_revisor boolean default false) returns jsonb
language plpgsql volatile security invoker set search_path = pts_hml, extensions, pg_temp as $$
declare t pts_hml.tarefas; o pts_hml.ordens; acorda text; d jsonb; it jsonb; f jsonb; r jsonb; k jsonb; v_em text; para text; falta text; duvida text; quebras int; proprias int; ent text[]; aut text; retidos jsonb := '[]'::jsonb;
  coord boolean := false; feitos jsonb := '[]'::jsonb; plano jsonb := '[]'::jsonb; ordens jsonb; base jsonb;
begin
  if (pts_hml.cfg('c8_estados_central')) is distinct from 'true'::jsonb then
    return jsonb_build_object('status', 409, 'gravados', '[]'::jsonb, 'falta', 'C-8 desligado: c8_estados_central não é true (decisão do Renato)'); end if;
  if p_gravar is true then
    select * into t from pts_hml.tarefas where id = p_tarefa for update;   -- uma conciliação por vez; a segunda já lê o que a primeira gravou
  else
    select * into t from pts_hml.tarefas where id = p_tarefa;   -- simulação: não trava
  end if;
  if t.id is null then return jsonb_build_object('status', 404, 'gravados', '[]'::jsonb, 'falta', 'tarefa inexistente'); end if;
  if to_regclass('pts_hml.d4_co_itens') is not null then execute 'select exists (select 1 from pts_hml.d4_co_itens where tarefa = $1)' into coord using p_tarefa; end if;
  if coord then return jsonb_build_object('status', 409, 'tarefa', p_tarefa, 'gravados', '[]'::jsonb, 'falta', 'tarefa da coordenação: quem registra é d4_c8_registrar'); end if;

  -- o que cada ordem da tarefa pode provar: só a de execução move estado
  select coalesce(jsonb_agg(jsonb_build_object('ordem', x.ordem_id, 'tipo', x.tipo, 'para', x.para, 'estado', x.estado, 'natureza',
      case x.tipo when 'executar' then 'execucao' when 'revisar' then 'revisao' when 'auditar' then 'auditoria' when 'informar' then 'informacao' else 'outra' end,
      'move_estado', x.tipo = 'executar') order by x.id), '[]'::jsonb) into ordens from pts_hml.ordens x where x.tarefa = p_tarefa and x.tipo <> 'controle';
  base := jsonb_build_object('tarefa', p_tarefa, 'estado_antes', t.estado, 'ordens', ordens);
  d := pts_hml.c8_ler(p_tarefa);
  select x into it from jsonb_array_elements(d->'itens') x where x->>'codigo' = 'conclusao_sem_transicao';
  if it is null then
    return base || jsonb_build_object('status', 200, 'gravados', feitos, 'estado', t.estado, 'falta', null, 'motivo', 'nada a conciliar: nenhuma ordem de execução concluída está à frente do PTS',
      'diagnostico', d->'por_codigo'); end if;

  -- a ordem do fato: autêntica, do responsável pela tarefa e sem dúvida em aberto. Tudo é conferido ANTES da primeira gravação
  select * into o from pts_hml.ordens where ordem_id = it->>'ordem';
  select a.emissor into v_em from pts_hml.agentes a join pts_hml.emissores e on e.id = a.emissor and e.ativo and a.id = any (e.agentes) and t.projeto = any (e.projetos)
   where a.id = t.executor;
  select string_agg(x->>'codigo', ', ') into duvida from jsonb_array_elements(d->'itens') x where x->>'ordem' = o.ordem_id and x->>'natureza' <> 'pendencia_administrativa';
  -- as fases da ordem: cadeia de hash íntegra (mesma conta de _fase_hash), recebida e conclusão gravadas pelo próprio agente
  select count(*) into quebras from (select a.*, lag(a.hash) over (order by a.id) as ant from pts_hml.ordem_atividade a where a.ordem = o.id) a
   where a.hash_anterior is distinct from a.ant or a.hash is distinct from encode(extensions.digest(coalesce(a.hash_anterior, 'PTS-FASE/1') || '|' || a.ordem || '|' || a.agente || '|' || a.fase
     || '|' || coalesce(a.detalhe, '') || '|' || coalesce(a.sessao, '') || '|' || a.por || '|' || to_char(a.em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'sha256'), 'hex');
  select count(distinct a.fase) into proprias from pts_hml.ordem_atividade a where a.ordem = o.id and a.agente = t.executor and a.por = v_em
     and (a.fase = 'recebida' or a.id = (it#>>'{central,fase_id}')::bigint);
  -- o repositório: lido da linha ENTREGA da própria conclusão e comparado com o autorizado para ESTA ordem. Nada é deduzido do projeto
  select m into ent from pts_hml.ordem_atividade a,
      regexp_matches(a.detalhe, '^[ \t]*ENTREGA:[ \t]*repo=([\w.-]+/[\w.-]+)[ \t]+ramo=(\S+)[ \t]+commit=([0-9a-f]{40})[ \t\r]*$', 'gn') m
   where a.id = (it#>>'{central,fase_id}')::bigint;
  aut := case when jsonb_typeof(pts_hml.cfg('c8_repos_autorizados') -> o.ordem_id) = 'string' then pts_hml.cfg('c8_repos_autorizados') ->> o.ordem_id end;
  -- 'executada' abre item para o revisor e aviso para a auditoria independente (caixa_substitui): o motor aciona sozinho quem não for manual
  select string_agg(a.id, ', ' order by a.id) into acorda from pts_hml.agentes a where a.id in (t.revisor, pts_hml.cfg('agente_auditoria') #>> '{}') and a.ativo and a.modo <> 'manual';
  falta := case
    when t.estado = 'criada' then 'a tarefa ainda não foi atribuída: isso é do orquestrador'
    when duvida is not null then 'a ordem ' || o.ordem_id || ' tem dúvida em aberto no diagnóstico: ' || duvida
    when o.para <> t.executor then 'a ordem ' || o.ordem_id || ' é de ' || o.para || ', e o responsável pela tarefa é ' || t.executor
    when v_em is null then 'nenhum emissor ativo de ' || t.executor || ' está autorizado no projeto ' || t.projeto
    when o.selo is distinct from pts_hml._selo_ordem(o) then 'o selo da ordem ' || o.ordem_id || ' não confere'
    when quebras > 0 then 'a cadeia de fases da ordem ' || o.ordem_id || ' não confere'
    when proprias <> 2 then 'recebida e conclusão da ordem ' || o.ordem_id || ' não foram as duas gravadas por ' || v_em
    when (ent[2], ent[3]) is distinct from (it#>>'{entrega,ramo}', it#>>'{entrega,commit}') then 'a linha ENTREGA da conclusão não é a que o diagnóstico leu'
    when aut is null then 'a ordem ' || o.ordem_id || ' não tem repositório autorizado registrado em c8_repos_autorizados'
    when ent[1] <> aut then 'a entrega é do repositório ' || ent[1] || ', e o autorizado para a ordem ' || o.ordem_id || ' é ' || aut
    -- se a permissão assinada da tarefa lista repositórios, o da entrega tem de estar entre eles
    when exists (select 1 from jsonb_path_query(t.envelope, '$.permissoes.recursos[*]') x where x #>> '{}' like 'repo:%')
     and not exists (select 1 from jsonb_path_query(t.envelope, '$.permissoes.recursos[*]') x where split_part(x #>> '{}', '#', 1) = 'repo:' || ent[1]) then
      'o repositório ' || ent[1] || ' não está na permissão assinada da tarefa'
    when t.bloqueio is not null then 'tarefa travada: ' || t.bloqueio
    when t.permissao_expira < now() then 'R-PTS-08: permissão da tarefa venceu'
    when acorda is not null and p_acorda_revisor is not true then 'registrar executada faria o motor acionar o agente automático ' || acorda || ': só com p_acorda_revisor' end;
  -- os fatos, pela regra única: um para cada estado que falta
  foreach para in array case t.estado when 'atribuida' then array['em_execucao', 'executada'] else array['executada'] end loop
    exit when falta is not null;
    f := pts_hml.c8_ler(p_tarefa, para);
    if f ? 'erro' or f->'fato' is null then falta := coalesce(f->>'erro', 'a regra única não devolveu fato para ' || para);
    elsif f#>>'{fato,ordem}' <> o.ordem_id or coalesce(f#>>'{fato,commit}', it#>>'{entrega,commit}') <> it#>>'{entrega,commit}' then falta := 'a regra única e o diagnóstico apontam fatos diferentes para ' || para;
    else plano := plano || jsonb_build_object('estado', para, 'por', t.executor, 'emissor', v_em, 'obs', 'C-8, registro pela Central: ordem ' || o.ordem_id || case when para = 'executada'
      then ', repositório ' || ent[1] || ' (autorizado para a ordem), ramo ' || (it#>>'{entrega,ramo}') || ', commit ' || (f#>>'{fato,commit}') || ', fase ' || (it#>>'{central,fase_id}') || ' sha256 ' || (it#>>'{central,fase_hash}') else ' recebida' end); end if;
  end loop;
  if falta is not null then return base || jsonb_build_object('status', 422, 'gravados', feitos, 'estado', t.estado, 'falta', 'C-8: ' || falta); end if;
  if p_gravar is not true then return base || jsonb_build_object('status', 200, 'simulacao', true, 'gravados', feitos, 'gravaria', plano, 'estado', t.estado, 'falta', null); end if;

  -- daqui em diante, qualquer recusa é ERRO e desfaz a transação inteira. Sem bloco EXCEPTION de propósito: a trava E-M3 do registro
  -- só aceita estado gravado na transação principal, e dentro de um bloco desses (ou depois de SAVEPOINT) ela recusa
  for it in select x from jsonb_array_elements(plano) x loop
    select * into t from pts_hml.tarefas where id = p_tarefa;
    r := pts_hml.registrar_evento(v_em, p_tarefa, t.seq + 1, t.executor, now(), jsonb_build_object('tipo', 'estado', 'estado', it->'estado', 'obs', it->'obs'), null);
    if (r->>'status') is distinct from '201' then raise exception 'C-8: % recusado pelo registro: %. Nada foi gravado', it->>'estado', coalesce(r->>'erro', r::text) using errcode = 'C8F01'; end if;
    feitos := feitos || (it || jsonb_build_object('seq', r->'seq'));
  end loop;
  -- A-2: sem aceite explícito, o que ESTA transação abriu na caixa da tarefa fecha aqui. O motor só aciona item sem recebimento
  if p_acorda_revisor is not true then
    with r as (update pts_hml.caixa c set recebido_em = now(), encerrado = 'C-8: retido, conciliado sem aceite para acionar ' || c.agente
        where c.tarefa = p_tarefa and c.recebido_em is null and c.xmin::text = (pg_current_xact_id()::text::numeric % 4294967296)::bigint::text returning c.id, c.agente, c.motivo)
    select coalesce(jsonb_agg(jsonb_build_object('item', r.id, 'agente', r.agente, 'motivo', r.motivo) order by r.id), '[]'::jsonb) into retidos from r;
  end if;
  select * into t from pts_hml.tarefas where id = p_tarefa;
  k := pts_hml.conferir_cadeia(p_tarefa);
  if not coalesce((k->>'cadeia_ok')::boolean and (k->>'seq_continua')::boolean and (k->>'materializado_ok')::boolean and (k->>'transicoes_ok')::boolean, false) then
    raise exception 'C-8: a cadeia da tarefa não confere: %. Nada foi gravado', k using errcode = 'C8F01'; end if;
  -- o passo seguinte é só informado, com as palavras da regra única. Quem registra é o revisor; quem aprova é o Renato
  return base || jsonb_build_object('status', 201, 'gravados', feitos, 'retidos', retidos, 'estado', t.estado, 'falta', null, 'proximo', jsonb_build_object('estado', 'em_teste', 'quem', t.revisor, 'regra', pts_hml.c8_ler(p_tarefa, 'em_teste')));
end $$;

create or replace function pts_hml.d1_fato_estado(p_tarefa text, p_para text) returns jsonb
language plpgsql stable set search_path = pts_hml, pg_temp as $$
declare o record; n int; e text[]; c jsonb; coord boolean := false; pe jsonb; dev timestamptz; feito timestamptz;
begin
  if p_para not in ('em_execucao', 'executada', 'em_teste', 'aguardando_aprovacao') then return '{}'::jsonb; end if;
  if to_regclass('pts_hml.d4_co_itens') is not null then execute 'select exists (select 1 from pts_hml.d4_co_itens i where i.tarefa = $1)' into coord using p_tarefa; end if;
  -- escopo: tarefas da coordenação autônoma (Maestro/Joana, d4_co_itens); 'c8_estados_central' = true estende a toda tarefa com ordem da Central
  if coalesce((pts_hml.cfg('c8_estados_central'))::text, 'false') <> 'true' then
    if not coord then return '{}'::jsonb; end if;
  end if;
  -- fora da coordenação e sem ordem: regra de antes. Na coordenação, sem ordem não há fato nenhum
  if not coord and not exists (select 1 from pts_hml.ordens x where x.tarefa = p_tarefa) then return '{}'::jsonb; end if;
  select x.id, x.ordem_id, x.tipo into o from pts_hml.ordens x where x.tarefa = p_tarefa and (x.tipo = 'executar' or (coord and x.tipo = 'revisar')) order by x.id desc limit 1;
  if o.id is null then return jsonb_build_object('erro', 'a Central não tem ordem de execução para esta tarefa'); end if;
  -- devolvida (estado 'erro'): só fato posterior à devolução move a tarefa de novo
  select max(v.gravado_em) into dev from pts_hml.eventos v where v.tarefa = p_tarefa and v.tipo = 'estado' and v.dados->>'estado' = 'erro';
  select max(a.em) into feito from pts_hml.ordem_atividade a where a.ordem = o.id and a.fase = case p_para when 'em_execucao' then 'recebida' else 'conclusao' end;
  if coord and feito <= dev then return jsonb_build_object('erro', 'a ordem ' || o.ordem_id || ' é anterior à devolução da tarefa: falta trabalho novo'); end if;
  if o.tipo = 'revisar' and p_para <> 'em_execucao' then   -- N-6: revisão termina em executada, sem ENTREGA e sem decisão do Renato
    return case when p_para <> 'executada' then jsonb_build_object('erro', 'item de revisão termina em executada: não há entrega a aprovar')
      when feito is null then jsonb_build_object('erro', 'a ordem ' || o.ordem_id || ' não foi concluída') else jsonb_build_object('fato', jsonb_build_object('ordem', o.ordem_id, 'concluida', true)) end;
  end if;
  if p_para = 'em_execucao' then
    if not exists (select 1 from pts_hml.ordem_atividade a where a.ordem = o.id and a.fase = 'recebida') then
      return jsonb_build_object('erro', 'a ordem ' || o.ordem_id || ' ainda não foi recebida pelo agente'); end if;
    return jsonb_build_object('fato', jsonb_build_object('ordem', o.ordem_id, 'recebida', true));
  elsif p_para = 'executada' then
    select count(distinct m), max(m) into n, e from pts_hml.ordem_atividade a,
      regexp_matches(a.detalhe, '^[ \t]*ENTREGA:[ \t]*repo=([\w.-]+/[\w.-]+)[ \t]+ramo=(\S+)[ \t]+commit=([0-9a-f]{40})[ \t\r]*$', 'gn') m
     where a.ordem = o.id and a.fase = 'conclusao' and a.id = (select max(b.id) from pts_hml.ordem_atividade b where b.ordem = o.id and b.fase = 'conclusao');
    if coalesce(n, 0) <> 1 then return jsonb_build_object('erro', 'a ordem ' || o.ordem_id || ' não foi concluída com uma única linha ENTREGA válida'); end if;
    return jsonb_build_object('fato', jsonb_build_object('ordem', o.ordem_id, 'commit', e[3]));
  end if;
  if to_regprocedure('pts_hml.d4_conteudo_central(text)') is null then
    return jsonb_build_object('erro', 'a Central não confere entrega e parecer neste banco'); end if;
  c := pts_hml.d4_conteudo_central(p_tarefa);
  if c ? 'erro' then return jsonb_build_object('erro', 'sem entrega e parecer APROVADO do auditor para o mesmo commit: ' || (c->>'erro')); end if;
  if coord then   -- na coordenação o parecer é SEMPRE Ed25519, com ou sem so_ed25519
    if to_regprocedure('pts_hml.d4_co_parecer(text)') is null then return jsonb_build_object('erro', 'a coordenação instalada não confere o parecer Ed25519'); end if;
    execute 'select pts_hml.d4_co_parecer($1)' into pe using c#>>'{parecer,ordem}';
    if not coalesce((pe->>'valido')::boolean, false) then return jsonb_build_object('erro', pe->>'motivo'); end if;
  end if;
  return jsonb_build_object('fato', jsonb_build_object('ordem', c->>'ordem', 'commit', c->>'commit', 'parecer', c#>>'{parecer,ordem}', 'auditor', c#>>'{parecer,auditor}',
    'arquivo', c#>>'{parecer,arquivo}', 'sha256', c#>>'{parecer,sha256}'));
end $$;

drop function pts_hml.c8_parecer(text, jsonb);
drop function pts_hml.c8_foco(text);
delete from pts_hml.config where chave = 'c8_focal';
commit;

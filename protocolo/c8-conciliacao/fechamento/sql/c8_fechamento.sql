-- C-8 · fechamento focal: conclusão E parecer comprovados, UMA tarefa autorizada por vez (ORD-20261227-7VF4KD3V · TSK-20261223-PJCHZD)
-- PROPOSTA, NÃO APLICADA. Exige o C-8 de 04cb4fb já instalado. Gerado por montar.py: não editar à mão.
-- INERTE ao instalar: não grava chave, não liga o C-8 para ninguém e não dá permissão. Sem c8_focal, o comportamento é o de antes.
begin;
do $c8$ declare q text; begin
  if to_regprocedure('pts_hml.c8_foco(text)') is not null or to_regprocedure('pts_hml.c8_parecer(text,jsonb)') is not null then raise exception 'C-8 focal: já instalado. Nada foi aplicado'; end if;
  if exists (select 1 from pts_hml.config where chave = 'c8_focal') then raise exception 'C-8 focal: a chave c8_focal já existe. Nada foi aplicado: a instalação tem de nascer desligada'; end if;
  if to_regclass('joana_memoria.intencoes') is null then raise exception 'C-8 focal: a Joana nativa não está instalada. Nada foi aplicado'; end if;
  select string_agg(f.nome || ' (lido: ' || coalesce(md5(p.prosrc), 'ausente') || ')', '; ') into q from (values
    ('pts_hml.c8_conciliar(text,boolean,boolean)', 'a2710fa2d435274041e0d32531b8dc86', 'plpgsql v invoker search_path=pts_hml, extensions, pg_temp'),
    ('pts_hml.d1_fato_estado(text,text)', 'fb08beeeb1e51eff5516a688c2c85be2', 'plpgsql s invoker search_path=pts_hml, pg_temp')) f(nome, m, a) left join pg_proc p on p.oid = to_regprocedure(f.nome) left join pg_language l on l.oid = p.prolang
   where (md5(p.prosrc), concat_ws(' ', l.lanname, p.provolatile::text, case when p.prosecdef then 'definer' else 'invoker' end, array_to_string(p.proconfig, ';'))) is distinct from (f.m, f.a);
  if q is not null then raise exception 'C-8 focal: o C-8 instalado não é o de 04cb4fb: %. Nada foi aplicado', q; end if;
end $c8$;

-- ---------- NOVO 1 de 2 · c8_foco: a autorização de UMA tarefa ----------
-- c8_focal = {"TSK-…": {"ordem": "ORD-…", "repo": "dono/nome", "commit": "<40 hex>", "auditoria": "ORD-…", "ate": "AAAA-MM-DDTHH:MM:SSZ"}}
-- Devolve a autorização só se estiver completa e dentro do prazo (no máximo 24 h à frente). Qualquer defeito = nula = desligado.
create function pts_hml.c8_foco(p_tarefa text) returns jsonb language sql stable security invoker set search_path = pg_catalog, pg_temp as $$
  -- c8_conciliar depende desta função: por este comentário, c8_conciliacao_volta.sql a acha "em uso" e recusa enquanto este delta não voltar
  select v from (select c.valor -> p_tarefa as v from pts_hml.config c where c.chave = 'c8_focal') x
   where jsonb_typeof(v) = 'object' and v->>'ordem' ~ '^ORD-[0-9]{8}-[0-9A-Z]{8}$' and v->>'auditoria' ~ '^ORD-[0-9]{8}-[0-9A-Z]{8}$'
     and v->>'repo' ~ '^[\w.-]+/[\w.-]+$' and v->>'commit' ~ '^[0-9a-f]{40}$'
     and case when v->>'ate' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$' then (v->>'ate')::timestamptz > now() and (v->>'ate')::timestamptz <= now() + interval '24 hours' else false end $$;
revoke all on function pts_hml.c8_foco(text) from public, anon, authenticated, service_role;

-- ---------- NOVO 2 de 2 · c8_parecer: a prova do parecer independente e do retorno nativo ----------
-- SÓ LEITURA. Serve também de preflight, com a autorização passada à mão, ANTES de gravar qualquer chave:
--   select pts_hml.c8_parecer('TSK-…', '{"ordem":"ORD-…","repo":"…","commit":"…","auditoria":"ORD-…"}');
-- Devolve {"parecer": {...}} ou {"erro": "..."}. O que não der para provar é erro, inclusive peça ausente no banco.
-- O parecer é prova da ENTREGA. Não vira teste, evidência, aprovação nem homologação.
create function pts_hml.c8_parecer(p_tarefa text, p_foco jsonb) returns jsonb language plpgsql stable security invoker set search_path = pts_hml, extensions, pg_temp as $$
declare x pts_hml.ordens; a pts_hml.ordens; fx pts_hml.ordem_atividade; fa pts_hml.ordem_atividade; e text[]; m text[]; n int; r record; i joana_memoria.intencoes; msg bigint;
begin
  -- peças de que a prova depende
  if to_regclass('joana_memoria.retornos') is null or to_regclass('joana_memoria.retorno_ordens') is null or to_regprocedure('joana_memoria._ret_veto(joana_memoria.intencoes)') is null
     or to_regprocedure('joana_memoria._enc_nao_lida(text,bigint)') is null then return jsonb_build_object('erro', 'o retorno nativo não está instalado neste banco'); end if;
  if to_regprocedure('public.pts_central_d4(text,jsonb)') is null then return jsonb_build_object('erro', 'a Central deste banco não confere a assinatura do parecer'); end if;
  -- a execução e a sua entrega
  select * into x from pts_hml.ordens where ordem_id = p_foco->>'ordem' and tarefa = p_tarefa and tipo = 'executar';
  if x.id is null or x.estado is distinct from 'concluida' then return jsonb_build_object('erro', 'a ordem ' || coalesce(p_foco->>'ordem', '(nula)') || ' não é uma execução concluída desta tarefa'); end if;
  select * into fx from pts_hml.ordem_atividade where ordem = x.id and fase = 'conclusao' order by id desc limit 1;
  select count(*), max(t) into n, e from regexp_matches(fx.detalhe, '^[ \t]*ENTREGA:[ \t]*repo=([\w.-]+/[\w.-]+)[ \t]+ramo=(\S+)[ \t]+commit=([0-9a-f]{40})[ \t\r]*$', 'gn') t;
  if n <> 1 or (e[1], e[3]) is distinct from (p_foco->>'repo', p_foco->>'commit') then return jsonb_build_object('erro', 'a entrega de ' || x.ordem_id || ' não é a autorizada (repositório ou commit)'); end if;
  -- a auditoria: autêntica, do auditor independente, a mais nova da tarefa
  select * into a from pts_hml.ordens where ordem_id = p_foco->>'auditoria' and tarefa = p_tarefa and tipo = 'auditar';
  if a.id is null or a.estado is distinct from 'concluida' then return jsonb_build_object('erro', 'a ordem ' || coalesce(p_foco->>'auditoria', '(nula)') || ' não é uma auditoria concluída desta tarefa'); end if;
  if a.para is distinct from (pts_hml.cfg('agente_auditoria') #>> '{}') or a.para = x.para or pts_hml.mesmo_emissor(a.para, x.para)
     or exists (select 1 from pts_hml.ordens o where o.tarefa = p_tarefa and o.tipo = 'executar' and o.para = a.para) then
    return jsonb_build_object('erro', 'o auditor (' || a.para || ') não é o auditor independente, ou participou da execução'); end if;
  if exists (select 1 from pts_hml.ordens o where o.tarefa = p_tarefa and o.tipo = 'auditar' and o.id > a.id and o.estado not in ('cancelada', 'recusada')) then
    return jsonb_build_object('erro', 'há auditoria mais nova que ' || a.ordem_id || ': vale o resultado dela'); end if;
  if a.selo is distinct from pts_hml._selo_ordem(a) then return jsonb_build_object('erro', 'o selo da ordem ' || a.ordem_id || ' não confere'); end if;
  if exists (select 1 from (select b.*, lag(b.hash) over (order by b.id) as ant from pts_hml.ordem_atividade b where b.ordem = a.id) b
     where b.hash_anterior is distinct from b.ant or b.hash is distinct from encode(extensions.digest(coalesce(b.hash_anterior, 'PTS-FASE/1') || '|' || b.ordem || '|' || b.agente || '|' || b.fase
       || '|' || coalesce(b.detalhe, '') || '|' || coalesce(b.sessao, '') || '|' || b.por || '|' || to_char(b.em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'sha256'), 'hex')) then
    return jsonb_build_object('erro', 'a cadeia de fases da ordem ' || a.ordem_id || ' não confere'); end if;
  select * into fa from pts_hml.ordem_atividade where ordem = a.id and fase = 'conclusao' order by id desc limit 1;
  if fa.id is null or fa.id < fx.id then return jsonb_build_object('erro', 'o parecer é anterior à última entrega de ' || x.ordem_id); end if;
  if fa.agente <> a.para or not exists (select 1 from pts_hml.emissores s where s.id = fa.por and a.para = any (s.agentes) and not (x.para = any (s.agentes))) then
    return jsonb_build_object('erro', 'o parecer de ' || a.ordem_id || ' não foi gravado pelo próprio auditor'); end if;
  if not coalesce((public.pts_central_d4('parecer_autenticado', jsonb_build_object('codigo', a.ordem_id))->>'autenticado')::boolean, false) then
    return jsonb_build_object('erro', 'o parecer de ' || a.ordem_id || ' não chegou pelo canal assinado do auditor'); end if;
  -- o veredito: mesmo cabeçalho que o retorno nativo exige
  m := regexp_match(fa.detalhe, '^\s*PARECER:[ \t]*(APROVADO|CORRIGIR)[ \t]+ordem=(\S+)[ \t]+commit=([0-9a-f]{40})[ \t]+parecer=([\w.-]+/[\w.-]+@[0-9a-f]{40}/\S+)[ \t]+sha256=([0-9a-f]{64})(?:\s|$)');
  if m is null or array_length(string_to_array(fa.detalhe, 'PARECER:'), 1) <> 2 or m[2] <> a.ordem_id then return jsonb_build_object('erro', 'o parecer de ' || a.ordem_id || ' não traz um único cabeçalho PARECER desta ordem'); end if;
  if m[3] <> e[3] then return jsonb_build_object('erro', 'o parecer de ' || a.ordem_id || ' é do commit ' || left(m[3], 7) || ', e a entrega é ' || left(e[3], 7)); end if;
  if m[1] <> 'APROVADO' then return jsonb_build_object('erro', 'o parecer de ' || a.ordem_id || ' pede correção'); end if;
  -- o retorno nativo: esta auditoria nasceu desta entrega, e o ciclo terminou como apto
  select y.estado, y.decisao, y.codigo, y.intencao into r from joana_memoria.retornos y join joana_memoria.retorno_ordens o on o.ordem_id = y.ordem_codigo and o.intencao = y.intencao
   where y.atividade = fa.id and y.tarefa = p_tarefa and y.ordem_codigo = a.ordem_id and y.fase = 'conclusao' and o.tipo = 'auditar' and o.commit_alvo = e[3] and o.atividade = fx.id;
  if not found then return jsonb_build_object('erro', 'o retorno nativo não liga a auditoria ' || a.ordem_id || ' a esta entrega'); end if;
  if (r.estado, r.decisao, r.codigo) is distinct from ('encerrado', 'concluir', 'apto') then
    return jsonb_build_object('erro', 'o retorno nativo de ' || a.ordem_id || ' não está encerrado como apto: ' || concat_ws('/', r.estado, r.decisao, r.codigo)); end if;
  -- a palavra do titular: veto, desistência, dúvida ou mensagem por ler seguram, pela leitura da própria nativa
  select * into i from joana_memoria.intencoes where id = r.intencao;
  if i.tarefa is distinct from p_tarefa then return jsonb_build_object('erro', 'o pedido do titular não é desta tarefa'); end if;
  if i.estado = 'cancelada' then return jsonb_build_object('erro', 'o titular cancelou o pedido'); end if;
  msg := joana_memoria._enc_nao_lida(i.protocolo, i.autorizada_seq);
  if msg is not null then return jsonb_build_object('erro', 'há mensagem do titular (' || msg || ') ainda não lida'); end if;
  msg := case when i.suspensa_em is not null then i.suspensa_msg else joana_memoria._ret_veto(i) end;
  if msg is not null then return jsonb_build_object('erro', 'o titular segurou o pedido (mensagem ' || msg || ')'); end if;
  return jsonb_build_object('parecer', jsonb_build_object('resultado', m[1], 'ordem', a.ordem_id, 'auditor', a.para, 'commit', m[3], 'arquivo', m[4], 'sha256', m[5], 'fase', fa.id, 'fase_sha256', fa.hash,
    'retorno_nativo', 'encerrado/apto', 'homologa', false));
end $$;
revoke all on function pts_hml.c8_parecer(text, jsonb) from public, anon, authenticated, service_role;

-- ---------- regra única: um trecho trocado (a trava da chave geral aceita a autorização da tarefa) ----------
create or replace function pts_hml.d1_fato_estado(p_tarefa text, p_para text) returns jsonb
language plpgsql stable set search_path = pts_hml, pg_temp as $$
declare o record; n int; e text[]; c jsonb; coord boolean := false; pe jsonb; dev timestamptz; feito timestamptz;
begin
  if p_para not in ('em_execucao', 'executada', 'em_teste', 'aguardando_aprovacao') then return '{}'::jsonb; end if;
  if to_regclass('pts_hml.d4_co_itens') is not null then execute 'select exists (select 1 from pts_hml.d4_co_itens i where i.tarefa = $1)' into coord using p_tarefa; end if;
  -- escopo: tarefas da coordenação autônoma (Maestro/Joana, d4_co_itens); 'c8_estados_central' = true estende a toda tarefa com ordem da Central
  if coalesce((pts_hml.cfg('c8_estados_central'))::text, 'false') <> 'true' then
    if not coord and pts_hml.c8_foco(p_tarefa) is null then return '{}'::jsonb; end if;   -- ou autorização focal desta tarefa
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

-- ---------- conciliador: trava, repositório, parecer e texto do evento ----------
create or replace function pts_hml.c8_conciliar(p_tarefa text, p_gravar boolean default false, p_acorda_revisor boolean default false) returns jsonb
language plpgsql volatile security invoker set search_path = pts_hml, extensions, pg_temp as $$
declare t pts_hml.tarefas; o pts_hml.ordens; acorda text; d jsonb; it jsonb; f jsonb; r jsonb; k jsonb; v_em text; para text; falta text; duvida text; quebras int; proprias int; ent text[]; aut text; retidos jsonb := '[]'::jsonb;
  coord boolean := false; feitos jsonb := '[]'::jsonb; plano jsonb := '[]'::jsonb; ordens jsonb; base jsonb; foco jsonb; pa jsonb;
begin
  foco := pts_hml.c8_foco(p_tarefa);   -- autorização de uma tarefa só; escrita com defeito ou vencida nunca cai na regra geral
  if foco is null and ((pts_hml.cfg('c8_estados_central')) is distinct from 'true'::jsonb or coalesce(pts_hml.cfg('c8_focal') ? p_tarefa, false)) then
    return jsonb_build_object('status', 409, 'gravados', '[]'::jsonb, 'falta', 'C-8 desligado: c8_estados_central não é true e a tarefa não tem autorização focal válida em c8_focal (decisão do Renato)'); end if;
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
  if foco is not null then pa := pts_hml.c8_parecer(p_tarefa, foco); base := base || jsonb_build_object('focal', true, 'parecer', pa->'parecer'); end if;
  aut := case when foco is not null then foco->>'repo' when jsonb_typeof(pts_hml.cfg('c8_repos_autorizados') -> o.ordem_id) = 'string' then pts_hml.cfg('c8_repos_autorizados') ->> o.ordem_id end;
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
    when foco is not null and (foco->>'ordem', foco->>'commit') is distinct from (o.ordem_id, it#>>'{entrega,commit}') then 'a autorização focal é de outra ordem ou commit: a entrega que vale é a de ' || o.ordem_id
    when foco is not null and pa->'parecer' is null then coalesce(pa->>'erro', 'parecer não comprovado')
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
      then ', repositório ' || ent[1] || ' (autorizado para a ordem), ramo ' || (it#>>'{entrega,ramo}') || ', commit ' || (f#>>'{fato,commit}') || ', fase ' || (it#>>'{central,fase_id}') || ' sha256 ' || (it#>>'{central,fase_hash}')
        || coalesce('; parecer ' || (pa#>>'{parecer,resultado}') || ' de ' || (pa#>>'{parecer,auditor}') || ' na ordem ' || (pa#>>'{parecer,ordem}') || ', fase ' || (pa#>>'{parecer,fase}') || ' sha256 ' || (pa#>>'{parecer,fase_sha256}') || ', retorno nativo encerrado/apto: só laboratório, não homologa', '') else ' recebida' end); end if;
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
commit;

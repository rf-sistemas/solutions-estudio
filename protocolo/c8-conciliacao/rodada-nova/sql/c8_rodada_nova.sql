-- C-8 · rodada nova: entrega nova depois de "executada" mantém a dispensa do revisor legado, só com prova do ciclo nativo (achado residual do D3, ORD-20261227-LD50NJTT)
-- ORD-20261227-0FZ8FS3X · TSK-20261223-PJCHZD. PROPOSTA, NÃO APLICADA. Exige o C-8 rodadas de 58fa2e0 e o retorno nativo. Gerado por montar.py: não editar à mão.
-- Troca 2 corpos (c8_dispensa, c8_foco) e cria 3 funções fechadas. Não toca c8_conciliar, c8_parecer, motor, vigia, tarefa, caixa, chave, agenda, tabela nem gatilho. Tudo ou nada.
begin;
do $c8$ declare q text; begin
  if exists (select 1 from pts_hml.config where chave in ('c8_focal', 'c8_estados_central', 'c8_nativos')) then raise exception 'C-8 rodada nova: há chave do C-8 ligada. Nada mudou: rodar com as chaves ausentes'; end if;
  select string_agg(p.oid::regprocedure::text, ', ') into q from pg_proc p where p.pronamespace = 'pts_hml'::regnamespace and p.proname in ('c8_vigente', 'c8_rodada', 'c8_nativos_passo');
  if q is not null then raise exception 'C-8 rodada nova: já existe %. Nada mudou', q; end if;
  if to_regclass('joana_memoria.retornos') is null or to_regclass('joana_memoria.retorno_ordens') is null then raise exception 'C-8 rodada nova: o retorno nativo não está instalado. Nada mudou'; end if;
  select string_agg(f.nome || ' (lido: ' || concat_ws(' ', coalesce(md5(p.prosrc), 'ausente'), 'dono=' || pg_get_userbyid(p.proowner), 'acl=' || coalesce(p.proacl::text, 'padrão')) || ')', '; ') into q from (values
    ('pts_hml.c8_dispensa(text)', array['b6817eb253d0623a64fb93132049c024'], 'plpgsql s invoker search_path=pts_hml, extensions, pg_temp', 'boolean', true),
    ('pts_hml.c8_foco(text)', array['166397a46b8da13925681726c5e1ffa4'], 'sql s invoker search_path=pg_catalog, pg_temp', 'jsonb', true),
    ('pts_hml.c8_conciliar(text,boolean,boolean)', array['0ea2ed707c41b45f7820eed1274b33ab'], 'plpgsql v invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.c8_parecer(text,jsonb)', array['9352b4334cba5a56d8c75e1552236a2b'], 'plpgsql s invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.motor_ciclo()', array['2501373d63decd32b752cf719332655c', 'b9cc11492cfa70ece9462b69ff51b148'], 'plpgsql v definer search_path=pts_hml, extensions, pg_catalog', 'jsonb', false),
    ('pts_hml.vigia_sem_resposta()', array['42b89d67ae2be313435dc3beceb11279'], 'plpgsql v definer search_path=pts_hml, pg_temp', 'jsonb', false)) f(nome, m, a, ret, fechada)
    left join pg_proc p on p.oid = to_regprocedure(f.nome) left join pg_language l on l.oid = p.prolang
   where (md5(p.prosrc) = any (f.m) and p.proowner = (select oid from pg_roles where rolname = current_user) and not p.proisstrict and not p.proleakproof and p.proparallel = 'u' and p.prokind = 'f' and not p.proretset
     and p.prorettype = f.ret::regtype and concat_ws(' ', l.lanname, p.provolatile::text, case when p.prosecdef then 'definer' else 'invoker' end, array_to_string(p.proconfig, ';')) = f.a
     and not exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) g where g.grantee <> p.proowner and (f.fechada or g.grantee = 0 or g.grantee::regrole::text in ('anon', 'authenticated')))) is not true;
  if q is not null then raise exception 'C-8 rodada nova: corpo, atributo, dono ou permissão não é o conferido: %. Nada mudou', q; end if;
  perform set_config('c8.dispensadas', coalesce((select string_agg(id, ', ' order by id) from pts_hml.tarefas where estado = 'executada' and pts_hml.c8_dispensa(id)), ''), true);
end $c8$;

-- ---------- NOVO 1 de 3 · c8_vigente: qual entrega vale hoje, e por que o revisor legado está (ou não) dispensado ----------
-- SÓ LEITURA. c8_dispensa pergunta aqui; serve também de diagnóstico: select pts_hml.c8_vigente('TSK-…');
-- A PROVA ORIGINAL não muda: executada; item do revisor retido por c8_conciliar; evento da cadeia com as mesmas duas fases; hashes conferidos.
-- DEPOIS dela, a entrega que vale é a mais nova autêntica. Entrega nova só mantém a dispensa com prova própria:
--   nova_aprovada = mesmo executor e repositório da original, e APROVADO assinado do auditor independente para ela, sem veto do titular até o parecer;
--   em_curso      = o fato mais novo (entrega, ou CORRIGIR) tem menos de c8_curso_min minutos, ou a ordem assinada que o trata está viva e no prazo.
-- "em_curso" não é aprovação: só evita cobrar o revisor legado em paralelo com a rodada. Venceu, impediu ou parou = a cobrança de antes.
-- c8_curso_min: chave opcional, inteiro de 0 a 240; ausente ou com defeito = 60. Com 0 e sem ordem viva, CORRIGIR e entrega nova derrubam na hora, como antes.
-- Não registra devolução: no PTS, sair de "executada" exige gravar "erro", e uma rodada nova não é erro.
create function pts_hml.c8_vigente(p_tarefa text) returns jsonb language plpgsql stable security invoker set search_path = pts_hml, extensions, pg_temp as $$
declare t pts_hml.tarefas; m text[]; obs text; a pts_hml.ordens; x pts_hml.ordens; fa pts_hml.ordem_atividade; fx pts_hml.ordem_atividade; r record;
  ee text[]; e0 text[]; fe bigint; fh text; eo text; ep text; de bigint; nova boolean := false; v text; vo text; vf bigint; vh text; va text; assin boolean; res jsonb;
  ult bigint; fato_em timestamptz; i joana_memoria.intencoes; prazo int := case when pts_hml.cfg('c8_curso_min') #>> '{}' ~ '^[0-9]{1,3}$' then least((pts_hml.cfg('c8_curso_min') #>> '{}')::int, 240) else 60 end;
  entrega constant text := '^[ \t]*ENTREGA:[ \t]*repo=([\w.-]+/[\w.-]+)[ \t]+ramo=(\S+)[ \t]+commit=([0-9a-f]{40})[ \t\r]*$';
begin
  select * into t from pts_hml.tarefas where id = p_tarefa;
  if t.estado is distinct from 'executada' or t.revisor is null then return '{"dispensa": false, "situacao": "fora_de_executada"}'; end if;
  select regexp_match(c.encerrado, '^C-8: retido, parecer nativo (ORD-[0-9]{8}-[0-9A-Z]{8}) fase ([0-9]{1,18}) sha256 ([0-9a-f]{64}) da entrega (ORD-[0-9]{8}-[0-9A-Z]{8})$') into m
    from pts_hml.caixa c where c.tarefa = p_tarefa and c.agente = t.revisor and c.motivo <> 'informar' order by c.id desc limit 1;
  if m is null then return '{"dispensa": false, "situacao": "sem_prova_original"}'; end if;
  select * into a from pts_hml.ordens where ordem_id = m[1] and tarefa = p_tarefa and tipo = 'auditar' and estado = 'concluida';
  select * into x from pts_hml.ordens where ordem_id = m[4] and tarefa = p_tarefa and tipo = 'executar' and estado = 'concluida';
  select * into fa from pts_hml.ordem_atividade where ordem = a.id and fase = 'conclusao' and id = m[2]::bigint;   -- a fase citada; parecer refeito depois é fato novo
  select * into fx from pts_hml.ordem_atividade where ordem = x.id and fase = 'conclusao' order by id desc limit 1;
  if fa.id is null or fx.id is null or fa.hash is distinct from m[3] or fa.id < fx.id or fa.detalhe !~ '^\s*PARECER:[ \t]*APROVADO[ \t]' then return '{"dispensa": false, "situacao": "prova_original_nao_confere"}'; end if;
  if exists (select 1 from pts_hml.ordem_atividade f where f.id in (fa.id, fx.id) and f.hash is distinct from encode(extensions.digest(coalesce(f.hash_anterior, 'PTS-FASE/1') || '|' || f.ordem || '|' || f.agente || '|' || f.fase
       || '|' || coalesce(f.detalhe, '') || '|' || coalesce(f.sessao, '') || '|' || f.por || '|' || to_char(f.em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'sha256'), 'hex')) then return '{"dispensa": false, "situacao": "prova_original_nao_confere"}'; end if;
  select y.dados->>'obs' into obs from pts_hml.eventos y where y.tarefa = p_tarefa and y.tipo = 'estado' order by y.seq desc limit 1;
  if (strpos(obs, 'fase ' || fx.id || ' sha256 ' || fx.hash || ';') > 0 and strpos(obs, 'na ordem ' || a.ordem_id || ', fase ' || fa.id || ' sha256 ' || fa.hash || ',') > 0) is not true then return '{"dispensa": false, "situacao": "prova_original_nao_confere"}'; end if;
  e0 := regexp_match(fx.detalhe, entrega, 'n'); ee := e0; fe := fx.id; fh := fx.hash; eo := x.ordem_id; ep := x.para; de := fa.id; ult := x.id; fato_em := fa.em;
  -- 1. a entrega que vale: a mais nova autêntica (ordem posterior; hash e selo conferidos; gravada pelo próprio agente). Sem uma única linha ENTREGA, não é entrega
  for r in select o.ordem_id, o.para, o.id as oid, f.id, f.hash, f.em, f.detalhe from pts_hml.ordens o join pts_hml.ordem_atividade f on f.ordem = o.id and f.fase = 'conclusao' and f.agente = o.para
      where o.tarefa = p_tarefa and o.id > x.id and o.tipo = 'executar' and o.estado not in ('cancelada', 'recusada')
        and exists (select 1 from pts_hml.emissores s where s.id = f.por and o.para = any (s.agentes)) and o.selo = pts_hml._selo_ordem(o)
        and f.hash = encode(extensions.digest(coalesce(f.hash_anterior, 'PTS-FASE/1') || '|' || f.ordem || '|' || f.agente || '|' || f.fase
          || '|' || coalesce(f.detalhe, '') || '|' || coalesce(f.sessao, '') || '|' || f.por || '|' || to_char(f.em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'sha256'), 'hex')
      order by f.id desc loop
    continue when (select count(*) from regexp_matches(r.detalhe, entrega, 'gn')) <> 1;
    nova := true; ee := regexp_match(r.detalhe, entrega, 'n'); fe := r.id; fh := r.hash; eo := r.ordem_id; ep := r.para; de := r.id; ult := r.oid; fato_em := r.em;
    if exists (select 1 from pts_hml.ordem_atividade z where z.ordem = r.oid and z.fase = 'conclusao' and z.id > r.id) then return jsonb_build_object('dispensa', false, 'situacao', 'entrega_refeita', 'execucao', eo); end if;
    exit;
  end loop;
  res := jsonb_build_object('nova', nova, 'execucao', eo, 'fase', fe, 'fase_sha256', fh, 'commit', ee[3]);
  if nova and ep is distinct from t.executor then return res || '{"dispensa": false, "situacao": "entrega_de_outro_agente"}'; end if;
  if nova and ee[1] is distinct from e0[1] then return res || '{"dispensa": false, "situacao": "entrega_de_outro_repositorio"}'; end if;   -- o autorizado é o da primeira entrega
  -- 2. o parecer mais novo e autêntico sobre ESTA entrega, dado depois dela (na original, depois da aprovação já provada)
  for r in select o.ordem_id, o.para, o.id as oid, f.id, f.hash, f.em, f.detalhe from pts_hml.ordens o join pts_hml.ordem_atividade f on f.ordem = o.id and f.fase = 'conclusao' and f.agente = o.para
      where o.tarefa = p_tarefa and o.id > x.id and o.tipo = 'auditar' and f.id > de and o.estado not in ('cancelada', 'recusada') and o.para in (a.para, pts_hml.cfg('agente_auditoria') #>> '{}')
        and exists (select 1 from pts_hml.emissores s where s.id = f.por and o.para = any (s.agentes) and not x.para = any (s.agentes)) and o.selo = pts_hml._selo_ordem(o)
        and f.hash = encode(extensions.digest(coalesce(f.hash_anterior, 'PTS-FASE/1') || '|' || f.ordem || '|' || f.agente || '|' || f.fase
          || '|' || coalesce(f.detalhe, '') || '|' || coalesce(f.sessao, '') || '|' || f.por || '|' || to_char(f.em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'sha256'), 'hex')
      order by f.id desc loop
    -- cabeçalho único, desta ordem e do commit desta entrega. O formato admitido é o mesmo do retorno nativo: não foi alargado
    m := regexp_match(r.detalhe, '^\s*PARECER:[ \t]*(APROVADO|CORRIGIR)[ \t]+ordem=(\S+)[ \t]+commit=([0-9a-f]{40})[ \t]+parecer=([\w.-]+/[\w.-]+@[0-9a-f]{40}/\S+)[ \t]+sha256=([0-9a-f]{64})(?:\s|$)');
    continue when m is null or array_length(string_to_array(r.detalhe, 'PARECER:'), 1) <> 2 or m[2] <> r.ordem_id or m[3] is distinct from ee[3];
    -- só o "não" explícito da Central descarta o parecer; sem resposta sobre a assinatura, um CORRIGIR conta
    assin := (public.pts_central_d4('parecer_autenticado', jsonb_build_object('codigo', r.ordem_id))->>'autenticado')::boolean;
    continue when assin is false;
    v := m[1]; vo := r.ordem_id; vf := r.id; vh := r.hash; va := r.para; ult := r.oid; fato_em := r.em; exit;
  end loop;
  res := res || jsonb_build_object('parecer', v, 'auditoria', vo, 'fase_parecer', vf, 'fase_parecer_sha256', vh);
  if not nova and v is distinct from 'CORRIGIR' then return res || '{"dispensa": true, "situacao": "original_aprovada"}'; end if;
  -- 3. entrega nova aprovada: assinatura confirmada (sem resposta não basta), auditor que nunca executou nesta tarefa e titular que não segurou o pedido até o parecer.
  -- Veto posterior ao parecer não derruba, como na entrega original
  if v = 'APROVADO' then
    if assin is not true or exists (select 1 from pts_hml.ordens o where o.tarefa = p_tarefa and o.tipo = 'executar' and o.para = va) then return res || '{"dispensa": false, "situacao": "aprovacao_sem_prova"}'; end if;
    select * into i from joana_memoria.intencoes where tarefa = p_tarefa;
    if i.id is null or i.estado = 'cancelada' or i.suspensa_em <= fato_em or (joana_memoria._ret_veto(i) is not null
       and exists (select 1 from joana_memoria.intencao_leituras l where l.protocolo = i.protocolo and l.seq > i.autorizada_seq and l.efeito <> 'nenhum' and l.em <= fato_em)) then return res || '{"dispensa": false, "situacao": "titular_segurou"}'; end if;
    return res || '{"dispensa": true, "situacao": "nova_aprovada"}'; end if;
  -- 4. a rodada está andando? Fato recente, ou a ordem seguinte viva: correção ao executor depois de CORRIGIR; auditoria ao auditor depois da entrega. Tudo aqui vence sozinho
  if fato_em > now() - make_interval(mins => prazo) or exists (select 1 from pts_hml.ordens z where z.tarefa = p_tarefa and z.id > ult and z.estado in ('pendente', 'acionada', 'recebida', 'em_execucao') and z.expira_em > now()
       and (z.tipo, z.para) = (case when v = 'CORRIGIR' then 'executar' else 'auditar' end, case when v = 'CORRIGIR' then t.executor else pts_hml.cfg('agente_auditoria') #>> '{}' end) and z.selo = pts_hml._selo_ordem(z)) then
    return res || '{"dispensa": true, "situacao": "em_curso"}'; end if;
  return res || jsonb_build_object('dispensa', false, 'situacao', case when v = 'CORRIGIR' then 'correcao_pedida' else 'nova_sem_parecer' end);
end $$;
revoke all on function pts_hml.c8_vigente(text) from public, anon, authenticated, service_role;

-- ---------- c8_dispensa: a mesma pergunta de antes, respondida por c8_vigente ----------
create or replace function pts_hml.c8_dispensa(p_tarefa text) returns boolean language plpgsql stable security invoker set search_path = pts_hml, extensions, pg_temp as $$
begin
  return coalesce((pts_hml.c8_vigente(p_tarefa)->>'dispensa')::boolean, false);
exception when others then return false;   -- o motor atende todas as tarefas: um defeito aqui não pode pará-lo
end $$;

-- ---------- NOVO 2 de 3 · c8_rodada: deixa na cadeia do PTS qual entrega nova foi aprovada ----------
-- Uma NOTA do orquestrador, uma vez por entrega. Não muda estado, não abre item e não é condição da dispensa. Simula por padrão.
create function pts_hml.c8_rodada(p_tarefa text, p_gravar boolean default false) returns jsonb language plpgsql volatile security invoker set search_path = pts_hml, extensions, pg_temp as $$
declare t pts_hml.tarefas; g jsonb; txt text; r jsonb;
begin
  if p_gravar is true then select * into t from pts_hml.tarefas where id = p_tarefa for update; else select * into t from pts_hml.tarefas where id = p_tarefa; end if;
  g := pts_hml.c8_vigente(p_tarefa);
  if g->>'situacao' is distinct from 'nova_aprovada' then return jsonb_build_object('status', 200, 'gravado', false, 'motivo', 'não há entrega nova aprovada a registrar', 'vigente', g); end if;
  txt := 'C-8, rodada nova pela Central: ordem ' || (g->>'execucao') || ', commit ' || (g->>'commit') || ', fase ' || (g->>'fase') || ' sha256 ' || (g->>'fase_sha256') || '; parecer APROVADO na ordem ' || (g->>'auditoria')
    || ', fase ' || (g->>'fase_parecer') || ' sha256 ' || (g->>'fase_parecer_sha256') || '. A tarefa segue executada: só laboratório, não homologa';
  if exists (select 1 from pts_hml.eventos v where v.tarefa = p_tarefa and v.tipo = 'nota' and v.por = 'orquestrador' and v.dados->>'texto' = txt) then return jsonb_build_object('status', 200, 'gravado', false, 'motivo', 'rodada já registrada'); end if;
  if p_gravar is not true then return jsonb_build_object('status', 200, 'gravado', false, 'simulacao', true, 'gravaria', txt); end if;
  r := pts_hml.registrar_evento('solutions-estudio', p_tarefa, t.seq + 1, 'orquestrador', now(), jsonb_build_object('tipo', 'nota', 'texto', txt), null);
  if r->>'status' is distinct from '201' then raise exception 'C-8: nota da rodada recusada pelo registro: %. Nada foi gravado', coalesce(r->>'erro', r::text) using errcode = 'C8F01'; end if;
  return jsonb_build_object('status', 201, 'gravado', true, 'seq', r->'seq');
end $$;
revoke all on function pts_hml.c8_rodada(text, boolean) from public, anon, authenticated, service_role;

-- ---------- c8_foco: a autorização de UMA tarefa; ou, com c8_nativos ligada, a que o próprio ciclo nativo comprova ----------
-- c8_focal   = {"TSK-…": {"ordem": "ORD-…", "repo": "dono/nome", "commit": "<40 hex>", "auditoria": "ORD-…", "ate": "AAAA-MM-DDTHH:MM:SSZ"}}   (como antes, e tem preferência)
-- c8_nativos = {"ligado": true, "repos": ["dono/nome"], "desde": "AAAA-MM-DDTHH:MM:SSZ"}   (NOVA; ausente = desligada. Decisão do Renato)
-- Tarefa citada em c8_focal com defeito ou vencida NÃO cai na regra geral. Aqui só se acha o ciclo; quem prova tudo, inclusive o veto, é c8_parecer.
create or replace function pts_hml.c8_foco(p_tarefa text) returns jsonb language plpgsql stable security invoker set search_path = pg_catalog, pg_temp as $$
-- c8_conciliar depende desta função: por este comentário, c8_conciliacao_volta.sql a acha "em uso" e recusa enquanto este delta não voltar
declare v jsonb; k jsonb;
begin
  select c.valor -> p_tarefa into v from pts_hml.config c where c.chave = 'c8_focal' and c.valor ? p_tarefa;
  if found then   -- citada em c8_focal: vale só ela, completa e no prazo
    return case when jsonb_typeof(v) = 'object' and v->>'ordem' ~ '^ORD-[0-9]{8}-[0-9A-Z]{8}$' and v->>'auditoria' ~ '^ORD-[0-9]{8}-[0-9A-Z]{8}$'
      and v->>'repo' ~ '^[\w.-]+/[\w.-]+$' and v->>'commit' ~ '^[0-9a-f]{40}$'
      and case when v->>'ate' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$' then (v->>'ate')::timestamptz > now() and (v->>'ate')::timestamptz <= now() + interval '24 hours' else false end then v end;
  end if;
  select c.valor into k from pts_hml.config c where c.chave = 'c8_nativos';
  if (jsonb_typeof(k) = 'object' and k->'ligado' = 'true'::jsonb and jsonb_typeof(k->'repos') = 'array' and k->>'desde' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$') is not true then return null; end if;
  select jsonb_build_object('ordem', w.ordem_codigo, 'repo', e.m[1], 'commit', q.commit_alvo, 'auditoria', y.ordem_codigo, 'nativo', true) into v
    from joana_memoria.retornos y join joana_memoria.retorno_ordens q on q.ordem_id = y.ordem_codigo and q.intencao = y.intencao and q.tipo = 'auditar'
    join joana_memoria.retornos w on w.atividade = q.atividade and w.tarefa = p_tarefa join pts_hml.ordem_atividade f on f.id = w.atividade
    cross join lateral (select regexp_match(f.detalhe, '^[ \t]*ENTREGA:[ \t]*repo=([\w.-]+/[\w.-]+)[ \t]+ramo=\S+[ \t]+commit=[0-9a-f]{40}[ \t\r]*$', 'n') as m) e
   where y.tarefa = p_tarefa and (y.estado, y.decisao, y.codigo) = ('encerrado', 'concluir', 'apto') and k->'repos' ? e.m[1] and w.em >= (k->>'desde')::timestamptz
   order by y.atividade desc limit 1;
  return v;
end $$;

-- ---------- NOVO 3 de 3 · c8_nativos_passo: o caminho geral, UMA tarefa por chamada. INERTE sem c8_nativos; este delta não o agenda ----------
-- Só passa por aqui tarefa com ciclo nativo encerrado como apto. Quem confere e grava é c8_conciliar, sem aceite para acionar ninguém.
-- A vez roda com o minuto: tarefa recusada ou com erro perde só a vez dela e não segura as outras.
create function pts_hml.c8_nativos_passo() returns jsonb language plpgsql volatile security invoker set search_path = pts_hml, extensions, pg_temp as $$
declare n int; alvo text; est text; r jsonb;
begin
  if (pts_hml.cfg('c8_nativos') -> 'ligado') is distinct from 'true'::jsonb then return '{"status": 409, "motivo": "c8_nativos desligada (decisão do Renato)"}'; end if;
  with c as (select t.id, t.estado, row_number() over (order by t.id) - 1 as i, count(*) over () as n from pts_hml.tarefas t
      where (t.estado in ('atribuida', 'em_execucao') and pts_hml.c8_foco(t.id)->'nativo' = 'true'::jsonb)
         or (t.estado = 'executada' and exists (select 1 from joana_memoria.intencoes y where y.tarefa = t.id) and pts_hml.c8_rodada(t.id) ? 'gravaria'))
  select c.id, c.estado, c.n into alvo, est, n from c where c.i = floor(extract(epoch from now()) / 60)::bigint % c.n;
  if alvo is null then return '{"status": 200, "motivo": "nenhuma tarefa nativa à espera"}'; end if;
  if est = 'executada' then r := pts_hml.c8_rodada(alvo, true); else r := pts_hml.c8_conciliar(alvo, true); end if;
  return jsonb_build_object('status', r->'status', 'tarefa', alvo, 'a_espera', n, 'falta', r->'falta', 'resultado', r - 'ordens');
end $$;
revoke all on function pts_hml.c8_nativos_passo() from public, anon, authenticated, service_role;

do $c8$ declare q text; begin
  select string_agg(f.nome || ' (lido: ' || concat_ws(' ', coalesce(md5(p.prosrc), 'ausente'), 'dono=' || pg_get_userbyid(p.proowner), 'acl=' || coalesce(p.proacl::text, 'padrão')) || ')', '; ') into q from (values
    ('pts_hml.c8_dispensa(text)', array['9e9d137f6b28aeb83f0025931e83e040'], 'plpgsql s invoker search_path=pts_hml, extensions, pg_temp', 'boolean', true),
    ('pts_hml.c8_foco(text)', array['155e8695c9c054adca150446091b7788'], 'plpgsql s invoker search_path=pg_catalog, pg_temp', 'jsonb', true),
    ('pts_hml.c8_vigente(text)', array['a83d3826c3b3a07139237d59a6fed319'], 'plpgsql s invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.c8_rodada(text,boolean)', array['138e1a67f37e7ae238957f5b0d1aec01'], 'plpgsql v invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.c8_nativos_passo()', array['3313d3e23c0bcb759b450b0140c4d2ea'], 'plpgsql v invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.c8_conciliar(text,boolean,boolean)', array['0ea2ed707c41b45f7820eed1274b33ab'], 'plpgsql v invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.c8_parecer(text,jsonb)', array['9352b4334cba5a56d8c75e1552236a2b'], 'plpgsql s invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.motor_ciclo()', array['2501373d63decd32b752cf719332655c', 'b9cc11492cfa70ece9462b69ff51b148'], 'plpgsql v definer search_path=pts_hml, extensions, pg_catalog', 'jsonb', false),
    ('pts_hml.vigia_sem_resposta()', array['42b89d67ae2be313435dc3beceb11279'], 'plpgsql v definer search_path=pts_hml, pg_temp', 'jsonb', false)) f(nome, m, a, ret, fechada)
    left join pg_proc p on p.oid = to_regprocedure(f.nome) left join pg_language l on l.oid = p.prolang
   where (md5(p.prosrc) = any (f.m) and p.proowner = (select oid from pg_roles where rolname = current_user) and not p.proisstrict and not p.proleakproof and p.proparallel = 'u' and p.prokind = 'f' and not p.proretset
     and p.prorettype = f.ret::regtype and concat_ws(' ', l.lanname, p.provolatile::text, case when p.prosecdef then 'definer' else 'invoker' end, array_to_string(p.proconfig, ';')) = f.a
     and not exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) g where g.grantee <> p.proowner and (f.fechada or g.grantee = 0 or g.grantee::regrole::text in ('anon', 'authenticated')))) is not true;
  if q is not null then raise exception 'C-8 rodada nova: o resultado não é o esperado: %. Nada mudou', q; end if;
  select string_agg(i, ', ') into q from unnest(string_to_array(current_setting('c8.dispensadas'), ', ')) i where not pts_hml.c8_dispensa(i);
  if q is not null then raise exception 'C-8 rodada nova: a troca derrubaria a dispensa já comprovada de %. Nada mudou', q; end if;
end $c8$;
commit;

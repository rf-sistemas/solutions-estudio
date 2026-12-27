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

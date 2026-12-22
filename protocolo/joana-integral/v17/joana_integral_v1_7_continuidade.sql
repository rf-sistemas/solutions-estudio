-- Joana integral v1.7 · CONTINUIDADE ChatGPT ⇄ Solutions (D1, 22/12/2026). PROPOSTA, NÃO APLICADA. Sobre a v1.6 (painel).
-- Princípio: UMA memória — joana_memoria (a que já existe e que a Joana integral já lê). As duas pontas leem e propõem na MESMA base;
-- só o Renato aprova. Nada aqui altera o canal do D4, o Motor ou o PTS: o PTS e o canal são só LIDOS.
--   1. public.joana_memoria_renato(op, p)  → o Renato (login dele no Estúdio, authenticated) transfere, aprova, recusa, revoga e lista.
--      Até hoje essas operações existiam em joana_integral, mas exigem o service_role E o login do Renato na mesma chamada — o navegador
--      nunca consegue (só o service_role executa a porta) → nenhuma memória pôde ser aprovada (0 itens no HML).
--   2. public.joana_memoria_mcp(op, p)     → a Joana do ChatGPT, pelo servidor MCP (service_role + login MCP de papel 'joana'):
--      ler (memória ativa), propor (item pendente), transferir (lote pendente) e pendentes. Limites por hora e por dia.
--   3. joana_memoria.sincronizar_decisoes() → decisões já tomadas pelo Renato (propostas MCP aprovadas, tarefas do PTS aprovadas/publicadas)
--      viram itens PENDENTES de origem 'decisao_pts' (sem repetir). Rodar pelo pg_cron só na implantação autorizada.
--   4. public.joana_integral_painel v1.7   → o painel da v1.6 + documentos de referência (os mesmos da ferramenta 'arquitetura' do MCP),
--      projetos, linha do tempo recente (canal, Maestro, propostas decididas), memória pendente e o modelo de cada camada.
begin;
do $$ begin
  if to_regprocedure('public.joana_integral_painel(text,jsonb)') is null or to_regprocedure('public.joana_integral(text,jsonb)') is null then
    raise exception 'v1.6 ausente: nada aplicado'; end if;
end $$;

-- ---------- 1. porta do Renato (browser, login dele) ----------
-- As mesmas regras das operações do Renato que já existem em joana_integral (formato, item pendente, decisão registrada com quem decidiu),
-- que lá só respondem quando o serviço E o Renato estão na mesma chamada — o navegador nunca consegue. Aqui basta o login dele.
create or replace function public.joana_memoria_renato(op text, p jsonb default '{}'::jsonb) returns jsonb language plpgsql volatile
  security definer set search_path = joana_memoria, public, pg_temp as $$
declare n bigint; l text; m text[]; lote bigint; ids bigint[]; x jsonb; esc text; tp text; txt text;
begin
  if not joana_memoria._renato() then return jsonb_build_object('status', 403, 'erro', 'só o Renato'); end if;
  if p is null or jsonb_typeof(p) <> 'object' then p := '{}'::jsonb; end if;
  if op = 'pendentes' then
    return jsonb_build_object('status', 200, 'itens', coalesce((select jsonb_agg(to_jsonb(s) - 'sha256' order by s.id) from estado s where s.situacao = 'pendente'), '[]'));
  elsif op = 'memoria' then
    return jsonb_build_object('status', 200, 'itens', coalesce((select jsonb_agg(to_jsonb(s) - 'sha256' order by s.id) from estado s
      where p->>'situacao' is null or s.situacao = p->>'situacao'), '[]'::jsonb), 'gasto_hoje_usd', _gasto_hoje());
  elsif op = 'transferir' then   -- texto colado (ex.: o que a Joana do ChatGPT listou); cada linha "[escopo] tipo: texto" vira item PENDENTE
    txt := coalesce(p->>'texto', ''); if length(txt) not between 3 and 200000 then return jsonb_build_object('status', 422, 'erro', 'texto de 3 a 200000 caracteres'); end if;
    insert into lotes (origem, texto, sha256, recebido_por) values (case when p->>'origem' = 'arquivo' then 'arquivo' else 'chatgpt' end, txt, _sha(txt), auth.uid()) returning id into lote;
    ids := '{}'; x := '[]'::jsonb;
    foreach l in array regexp_split_to_array(txt, E'\r?\n') loop
      m := regexp_match(btrim(l), '^\[(global|projeto:[a-z0-9_-]{1,40}|demanda:DEM-[0-9]{8}-[0-9A-Z]{8})\]\s*(regra|decisao|contexto|preferencia|fato)\s*:\s*(.{3,})$');
      if m is null or length(btrim(m[3])) > 2000 then if btrim(l) <> '' then x := x || to_jsonb(left(btrim(l), 120)); end if; continue; end if;
      if exists (select 1 from itens where sha256 = _sha(m[1] || '|' || m[2] || '|' || btrim(m[3]))) then continue; end if;   -- já existe: não duplica
      insert into itens (escopo, tipo, texto, origem, origem_ref, proposto_por, sha256) values (m[1], m[2], btrim(m[3]), 'transferencia', 'lote:' || lote, 'transferencia', _sha(m[1] || '|' || m[2] || '|' || btrim(m[3]))) returning id into n;
      ids := ids || n;
    end loop;
    return jsonb_build_object('status', 201, 'lote', lote, 'itens_pendentes', to_jsonb(ids), 'linhas_ignoradas', x);
  elsif op = 'registrar' then   -- o Renato dita uma memória direto: já nasce aprovada por ele
    esc := p->>'escopo'; tp := p->>'tipo'; txt := btrim(coalesce(p->>'texto', ''));
    if esc is null or esc !~ '^(global|projeto:[a-z0-9_-]{1,40}|demanda:DEM-[0-9]{8}-[0-9A-Z]{8})$' or tp not in ('regra','decisao','contexto','preferencia','fato') or length(txt) not between 3 and 2000 then
      return jsonb_build_object('status', 422, 'erro', 'escopo, tipo e texto de 3 a 2000'); end if;
    insert into itens (escopo, tipo, texto, origem, proposto_por, sha256) values (esc, tp, txt, 'manual', 'renato', _sha(esc || '|' || tp || '|' || txt)) returning id into n;
    insert into decisoes (item, acao, por, assinatura) values (n, 'aprovar', auth.uid(), p->'assinatura');
    return jsonb_build_object('status', 201, 'item', n, 'situacao', 'ativa');
  elsif op = 'decidir' then
    if coalesce(p->>'acao', '') not in ('aprovar', 'recusar', 'revogar') then return jsonb_build_object('status', 422, 'erro', 'acao: aprovar, recusar ou revogar'); end if;
    select array_agg(v2::bigint) into ids from jsonb_array_elements_text(coalesce(p->'itens', '[]'::jsonb)) v2;
    if ids is null or cardinality(ids) = 0 then return jsonb_build_object('status', 422, 'erro', 'itens vazio'); end if;
    if cardinality(ids) > 50 then return jsonb_build_object('status', 422, 'erro', 'no máximo 50 itens por decisão'); end if;
    if exists (select 1 from unnest(ids) i where not exists (select 1 from itens where id = i)) then return jsonb_build_object('status', 404, 'erro', 'item inexistente'); end if;
    insert into decisoes (item, acao, por, assinatura) select i, p->>'acao', auth.uid(), p->'assinatura' from unnest(ids) i;
    return jsonb_build_object('status', 201, 'decididos', cardinality(ids));
  end if;
  return jsonb_build_object('status', 400, 'erro', 'operação: pendentes, memoria, transferir, registrar ou decidir');
end $$;
revoke all on function public.joana_memoria_renato(text, jsonb) from public, anon;
grant execute on function public.joana_memoria_renato(text, jsonb) to authenticated, service_role;

-- ---------- 2. porta da Joana do ChatGPT (servidor MCP) ----------
create or replace function public.joana_memoria_mcp(op text, p jsonb default '{}'::jsonb) returns jsonb language plpgsql volatile
  security definer set search_path = joana_memoria, public, pg_temp as $$
declare login uuid; txt text; esc text; tp text; lote bigint; n bigint; ids bigint[] := '{}'; x jsonb := '[]'; l text; m text[]; feitos int;
begin
  if not joana_memoria._servico() then return jsonb_build_object('status', 403, 'erro', 'só o servidor MCP do Estúdio'); end if;
  if p is null or jsonb_typeof(p) <> 'object' then p := '{}'::jsonb; end if;
  login := case when coalesce(p->>'login_mcp', '') ~ '^[0-9a-f-]{36}$' then (p->>'login_mcp')::uuid end;
  if login is null or to_regclass('public.mcp_acessos') is null
     or not exists (select 1 from public.mcp_acessos a where a.user_id = login and a.ativo and a.papel = 'joana') then
    return jsonb_build_object('status', 403, 'erro', 'só o login MCP ativo de papel joana'); end if;

  if op = 'ler' then
    return jsonb_build_object('status', 200,
      'itens', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'escopo', s.escopo, 'tipo', s.tipo, 'texto', s.texto, 'origem', s.origem, 'em', s.em)
                                 order by (s.escopo = 'global') desc, s.escopo, s.tipo, s.id)
                           from joana_memoria.estado s where s.situacao = 'ativa'
                            and (p->>'escopo' is null or s.escopo = p->>'escopo' or s.escopo = 'global')), '[]'),
      'pendentes', (select count(*) from joana_memoria.estado where situacao = 'pendente'),
      'regra', 'Memória única do Solutions: o que está aqui vale nas duas pontas (ChatGPT e Estúdio). Só o Renato aprova.');

  elsif op = 'pendentes' then
    return jsonb_build_object('status', 200, 'itens', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'escopo', s.escopo, 'tipo', s.tipo, 'texto', s.texto, 'proposto_por', s.proposto_por, 'em', s.em) order by s.id)
                                                              from joana_memoria.estado s where s.situacao = 'pendente'), '[]'));

  elsif op = 'propor' then
    select count(*) into feitos from joana_memoria.itens where proposto_por = 'joana-chatgpt' and em > now() - interval '1 hour';
    if feitos >= 30 then return jsonb_build_object('status', 429, 'erro', 'limite de 30 propostas por hora'); end if;
    esc := p->>'escopo'; tp := p->>'tipo'; txt := btrim(coalesce(p->>'texto', ''));
    if esc is null or esc !~ '^(global|projeto:[a-z0-9_-]{1,40}|demanda:DEM-[0-9]{8}-[0-9A-Z]{8})$' or tp not in ('regra','decisao','contexto','preferencia','fato') or length(txt) not between 3 and 2000 then
      return jsonb_build_object('status', 422, 'erro', 'escopo (global | projeto:<id> | demanda:<protocolo>), tipo (regra|decisao|contexto|preferencia|fato) e texto de 3 a 2000'); end if;
    if exists (select 1 from joana_memoria.itens where sha256 = joana_memoria._sha(esc || '|' || tp || '|' || txt)) then
      return jsonb_build_object('status', 200, 'repetido', true, 'erro', 'o mesmo item já existe (ativo, pendente ou decidido)'); end if;
    insert into joana_memoria.itens (escopo, tipo, texto, origem, origem_ref, proposto_por, sha256)
      values (esc, tp, txt, 'conversa', left('chatgpt:' || coalesce(p->>'origem_ref', ''), 200), 'joana-chatgpt', joana_memoria._sha(esc || '|' || tp || '|' || txt)) returning id into n;
    return jsonb_build_object('status', 201, 'item', n, 'situacao', 'pendente de aprovação do Renato no Estúdio');

  elsif op = 'transferir' then   -- o conhecimento acumulado no ChatGPT, uma linha "[escopo] tipo: texto" por item; tudo entra PENDENTE
    txt := coalesce(p->>'texto', '');
    if length(txt) not between 3 and 100000 then return jsonb_build_object('status', 422, 'erro', 'texto de 3 a 100000 caracteres'); end if;
    select count(*) into feitos from joana_memoria.lotes where origem = 'chatgpt' and recebido_por = login and em > now() - interval '1 day';
    if feitos >= 5 then return jsonb_build_object('status', 429, 'erro', 'limite de 5 lotes por dia'); end if;
    insert into joana_memoria.lotes (origem, texto, sha256, recebido_por) values ('chatgpt', txt, joana_memoria._sha(txt), login) returning id into lote;
    foreach l in array regexp_split_to_array(txt, E'\r?\n') loop
      m := regexp_match(btrim(l), '^\[(global|projeto:[a-z0-9_-]{1,40}|demanda:DEM-[0-9]{8}-[0-9A-Z]{8})\]\s*(regra|decisao|contexto|preferencia|fato)\s*:\s*(.{3,})$');
      if m is null or length(btrim(m[3])) > 2000 then if btrim(l) <> '' then x := x || to_jsonb(left(btrim(l), 120)); end if; continue; end if;
      if exists (select 1 from joana_memoria.itens where sha256 = joana_memoria._sha(m[1] || '|' || m[2] || '|' || btrim(m[3]))) then continue; end if;   -- já existe: não duplica
      insert into joana_memoria.itens (escopo, tipo, texto, origem, origem_ref, proposto_por, sha256)
        values (m[1], m[2], btrim(m[3]), 'transferencia', 'lote:' || lote, 'joana-chatgpt', joana_memoria._sha(m[1] || '|' || m[2] || '|' || btrim(m[3]))) returning id into n;
      ids := ids || n;
    end loop;
    return jsonb_build_object('status', 201, 'lote', lote, 'itens_pendentes', to_jsonb(ids), 'linhas_ignoradas', x,
                              'situacao', 'pendentes até o Renato aprovar no Estúdio (Memória da Joana)');
  end if;
  return jsonb_build_object('status', 400, 'erro', 'operação: ler, pendentes, propor ou transferir');
end $$;
revoke all on function public.joana_memoria_mcp(text, jsonb) from public, anon, authenticated;
grant execute on function public.joana_memoria_mcp(text, jsonb) to service_role;

-- ---------- 3. decisões do Renato → memória pendente (atualização contínua) ----------
create or replace function joana_memoria.sincronizar_decisoes() returns int language plpgsql volatile
  security definer set search_path = joana_memoria, public, pg_temp as $$
declare n int := 0; r record; esc text; txt text;
begin
  if to_regclass('public.mcp_propostas') is not null then
    for r in execute $q$ select id, tipo, projeto, resumo, decidido_em from public.mcp_propostas where status = 'aprovado' and decidido_em > now() - interval '30 days' $q$ loop
      esc := case when coalesce(r.projeto, '') ~ '^[a-z0-9_-]{1,40}$' then 'projeto:' || r.projeto else 'global' end;
      txt := left(format('Aprovado pelo Renato em %s (%s): %s', to_char(r.decidido_em at time zone 'America/Bahia', 'DD/MM/YYYY'), coalesce(r.tipo, 'proposta'), btrim(coalesce(r.resumo, ''))), 2000);
      if length(btrim(coalesce(r.resumo, ''))) < 3 or exists (select 1 from itens where origem = 'decisao_pts' and origem_ref = 'mcp_proposta:' || r.id) then continue; end if;
      insert into itens (escopo, tipo, texto, origem, origem_ref, proposto_por, sha256) values (esc, 'decisao', txt, 'decisao_pts', 'mcp_proposta:' || r.id, 'sincronizacao', _sha(esc || '|decisao|' || txt));
      n := n + 1;
    end loop;
  end if;
  if to_regclass('pts_hml.tarefas') is not null then
    for r in execute $q$ select id, projeto, estado, executor, envelope #>> '{tarefa,titulo}' titulo, atualizado_em from pts_hml.tarefas
                         where estado in ('aprovada', 'publicada') and atualizado_em > now() - interval '30 days' and executor !~ '-teste$' $q$ loop
      esc := case when coalesce(r.projeto, '') ~ '^[a-z0-9_-]{1,40}$' then 'projeto:' || r.projeto else 'global' end;
      txt := left(format('Tarefa %s (%s) %s pelo Renato em %s; executor %s.', r.id, coalesce(r.titulo, 'sem título'), r.estado, to_char(r.atualizado_em at time zone 'America/Bahia', 'DD/MM/YYYY'), r.executor), 2000);
      if exists (select 1 from itens where origem = 'decisao_pts' and origem_ref = 'pts:' || r.id || ':' || r.estado) then continue; end if;
      insert into itens (escopo, tipo, texto, origem, origem_ref, proposto_por, sha256) values (esc, 'decisao', txt, 'decisao_pts', 'pts:' || r.id || ':' || r.estado, 'sincronizacao', _sha(esc || '|decisao|' || txt));
      n := n + 1;
    end loop;
  end if;
  return n;
end $$;
revoke all on function joana_memoria.sincronizar_decisoes() from public, anon, authenticated;

-- ---------- 4. painel v1.7 (superconjunto da v1.6: mesmas seções + documentos, projetos, linha do tempo, memória pendente, modelos) ----------
create or replace function public.joana_integral_painel(op text, p jsonb default '{}'::jsonb) returns jsonb language plpgsql stable
  security definer set search_path = joana_memoria, public, pg_temp as $$
declare r jsonb := '{}'::jsonb; t jsonb; lim int; aberto text[] := array['criada','atribuida','aceita','em_execucao','aguardando_aprovacao','erro','bloqueada','em_revisao','correcao'];
begin
  if not joana_memoria._servico() then return jsonb_build_object('status', 403, 'erro', 'só a função do Estúdio'); end if;
  if p is null or jsonb_typeof(p) <> 'object' then p := '{}'::jsonb; end if;

  if op = 'painel' then
    if to_regclass('public.regras') is not null then
      execute $q$ select coalesce(jsonb_agg(jsonb_build_object('titulo', titulo, 'texto', left(texto, 1200), 'escopo', escopo, 'projeto', projeto)
                  order by (escopo = 'ecossistema') desc, criado_em), '[]') from public.regras where status = 'vigente' $q$ into t;
      r := r || jsonb_build_object('regras', t);
    end if;
    if to_regclass('pts_hml.agentes') is not null then
      execute $q$ select coalesce(jsonb_agg(jsonb_build_object('id', id, 'ativo', ativo, 'situacao', situacao, 'modo', modo, 'ultimo_sinal', ultimo_batimento)
                  order by ativo desc, id), '[]') from pts_hml.agentes where id !~ '-teste$' $q$ into t;
      r := r || jsonb_build_object('equipe', t);
    end if;
    if to_regclass('pts_hml.tarefas') is not null then
      execute $q$ select jsonb_build_object(
                    'por_estado', (select coalesce(jsonb_object_agg(estado, n), '{}') from (select estado, count(*) n from pts_hml.tarefas group by 1) x),
                    'abertas', (select coalesce(jsonb_agg(x order by x.atualizado desc), '[]') from (
                       select id, projeto, estado, executor, revisor, left(coalesce(envelope #>> '{tarefa,titulo}', ''), 120) titulo,
                              (envelope #>> '{tarefa,demanda}') demanda, left(coalesce(bloqueio::text, ''), 160) bloqueio, atualizado_em atualizado
                         from pts_hml.tarefas where estado = any($1) and executor !~ '-teste$'
                        order by atualizado_em desc limit 12) x),
                    'ultima_atualizacao', (select max(atualizado_em) from pts_hml.tarefas)) $q$ into t using aberto;
      r := r || jsonb_build_object('maestro', t);
    end if;
    if to_regclass('public.demandas') is not null then
      execute $q$ select coalesce(jsonb_agg(x order by x.atualizado desc), '[]') from (
                   select id, projeto, left(titulo, 120) titulo, tipo, prioridade, status, atualizado_em atualizado
                     from public.demandas where status <> 'concluida' order by atualizado_em desc limit 10) x $q$ into t;
      r := r || jsonb_build_object('demandas', t);
    end if;
    if to_regclass('maestro.sugestoes') is not null then
      execute $q$ select coalesce(jsonb_agg(to_jsonb(s) order by s.id desc), '[]') from (select * from maestro.sugestoes order by id desc limit 8) s $q$ into t;
      r := r || jsonb_build_object('sugestoes_maestro', t);
    end if;
    -- v1.7: os mesmos documentos de referência que a Joana do ChatGPT lê pela ferramenta 'arquitetura' do MCP
    if to_regclass('public.documentos') is not null then
      execute $q$ select jsonb_build_object(
                    'lista', (select coalesce(jsonb_agg(jsonb_build_object('chave', chave, 'titulo', titulo, 'versao', versao, 'atualizado', atualizado_em) order by chave), '[]') from public.documentos),
                    'arquitetura_atual', (select left(conteudo::text, 2500) from public.documentos where chave = 'arquitetura-atual')) $q$ into t;
      r := r || jsonb_build_object('documentos', t);
    end if;
    if to_regclass('public.projetos') is not null then
      execute $q$ select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'versao', versao, 'ativo', ativo) order by id), '[]') from public.projetos $q$ into t;
      r := r || jsonb_build_object('projetos', t);
    end if;
    -- v1.7: linha do tempo dos últimos 14 dias (o que aconteceu, não só o que está aberto)
    t := '[]'::jsonb;
    if to_regclass('estudio_joana.eventos') is not null then
      execute $q$ select coalesce(jsonb_agg(x), '[]') from (select 'canal' fonte, protocolo ref, tipo, coalesce(to_jsonb(e)->>'por', autor) quem, left(coalesce(texto, ''), 140) texto, coalesce(origem_em, em) em
                   from estudio_joana.eventos e where tipo in ('entrega','aprovado','correcao_solicitada','impedimento','encaminhado','aprovacao_visual','revisao')
                    and coalesce(origem_em, em) > now() - interval '14 days' order by coalesce(origem_em, em) desc limit 10) x $q$ into t;
    end if;
    if to_regclass('pts_hml.ordem_atividade') is not null then
      execute $q$ select $1 || coalesce(jsonb_agg(x), '[]') from (select 'maestro' fonte, 'ordem ' || ordem ref, fase tipo, agente quem, left(coalesce(detalhe, ''), 140) texto, em
                   from pts_hml.ordem_atividade where em > now() - interval '14 days' order by em desc limit 10) x $q$ into t using t;
    end if;
    if to_regclass('public.mcp_propostas') is not null then
      execute $q$ select $1 || coalesce(jsonb_agg(x), '[]') from (select 'proposta' fonte, coalesce(tipo, '') || ' #' || id ref, status tipo, 'Renato' quem, left(coalesce(resumo, ''), 140) texto, decidido_em em
                   from public.mcp_propostas where decidido_em > now() - interval '14 days' order by decidido_em desc limit 8) x $q$ into t using t;
    end if;
    r := r || jsonb_build_object('historico', (select coalesce(jsonb_agg(h order by (h->>'em') desc), '[]') from (select h from jsonb_array_elements(t) h order by (h->>'em') desc limit 15) z));
    r := r || jsonb_build_object('memoria_pendente', (select count(*) from joana_memoria.estado where situacao = 'pendente'),
                                 'modelos', jsonb_build_object('rapido', joana_memoria.cfg('modelo') #>> '{}', 'profundo', joana_memoria.cfg('modelo_profundo') #>> '{}',
                                                               'esforco_profundo', joana_memoria.cfg('esforco_profundo') #>> '{}'));
    return jsonb_build_object('status', 200, 'em', now()) || r;

  elsif op = 'consulta' then
    if to_regclass('pts_hml.tarefas') is null then return jsonb_build_object('status', 404, 'erro', 'Maestro (PTS) indisponível neste ambiente'); end if;
    lim := least(greatest(coalesce((p->>'limite')::int, 10), 1), 15);
    execute $q$ select coalesce(jsonb_agg(x order by x.atualizado desc), '[]') from (
                 select id, projeto, estado, executor, revisor, (envelope #>> '{tarefa,titulo}') titulo, left(coalesce(envelope #>> '{tarefa,descricao}', ''), 600) descricao,
                        (envelope #>> '{tarefa,demanda}') demanda, left(coalesce(bloqueio::text, ''), 300) bloqueio, tentativas, custo_usd,
                        (select coalesce(jsonb_agg(h order by (h->>'seq')::int desc), '[]') from (select h from jsonb_array_elements(coalesce(envelope #> '{status,historico}', '[]')) h
                           order by (h->>'seq')::int desc limit 5) z) historico, criado_em criada, atualizado_em atualizado
                   from pts_hml.tarefas
                  where ($1 is null or id = $1) and ($2 is null or executor = $2) and ($3 is null or estado = $3) and ($4 is null or projeto = $4)
                  order by atualizado_em desc limit $5) x $q$
      into t using nullif(p->>'tarefa', ''), nullif(p->>'executor', ''), nullif(p->>'estado', ''), nullif(p->>'projeto', ''), lim;
    return jsonb_build_object('status', 200, 'tarefas', t);
  end if;
  return jsonb_build_object('status', 400, 'erro', 'operação desconhecida');
end $$;
revoke all on function public.joana_integral_painel(text, jsonb) from public, anon, authenticated;
grant execute on function public.joana_integral_painel(text, jsonb) to service_role;

-- modelo da camada profunda (item 5): DESLIGADO por padrão (null) — só o Renato liga, porque muda o custo
insert into joana_memoria.config (chave, valor, por) values ('modelo_profundo', 'null', 'v1.7'), ('esforco_profundo', '"low"', 'v1.7') on conflict (chave) do nothing;
-- preços (US$ por milhão de tokens, tabela da OpenAI em 22/12/2026) dos candidatos à camada profunda, para o custo ser contado e o teto valer;
-- só ACRESCENTA chaves que faltam — não muda o preço dos modelos já cadastrados
update joana_memoria.config set valor = jsonb_build_object('gpt-5.4-mini', jsonb_build_object('entrada', 0.75, 'saida', 4.50), 'gpt-5.4', jsonb_build_object('entrada', 2.50, 'saida', 15.00)) || valor
 where chave = 'preco_usd_por_milhao';
commit;

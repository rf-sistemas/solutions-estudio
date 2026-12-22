-- Joana integral v1.8 · MEMÓRIA DE LONGO PRAZO (D1, 22/12/2026) · PROPOSTA, NÃO APLICADA.
-- Recuperação por assunto, projeto, data, pessoa, decisão e contexto, mesmo depois de meses ou anos, sobre o que JÁ existe:
-- memória da Joana (itens + decisões), regras, demandas e o acompanhamento delas, conversas do Estúdio, documentos,
-- propostas do MCP e tarefas do Maestro. Só Postgres nativo: busca textual em português (tsvector) + busca por trecho
-- sem acento (para nomes, siglas e palavras que o radical não pega). Sem extensão, sem serviço pago, sem custo.
-- Um ÍNDICE próprio (joana_memoria.indice) é atualizado de forma INCREMENTAL na hora da busca (marca por fonte): nenhuma
-- tabela de outro desenvolvedor ganha gatilho, coluna ou índice. As fontes continuam sendo a verdade; o índice só aponta.
-- Porta única: public.joana_memoria_busca(op, p) · só o papel de serviço (servidor MCP e função da Joana do Estúdio).
--   buscar         assunto/consulta + filtros (projeto, desde, ate, fontes, pessoa, tipo, situacao) · vigentes primeiro · paginado
--   registro       um registro inteiro com a ORIGEM e o HISTÓRICO (decisões da memória, acompanhamento da demanda, conversa)
--   linha_do_tempo o mesmo filtro em ordem de data (como uma decisão evoluiu)
--   memoria        a memória inteira paginada (sem o teto de 200 da visao_geral), com total
--   reindexar      refaz o índice (completo) · normalmente não é preciso
-- Permissão: login MCP ativo de papel joana ou renato vê todos os projetos; quem chama com projetos_permitidos (a Joana do
-- Estúdio, no projeto do pedido) vê só esses + o que é global. Itens de memória recusados nunca voltam como orientação.
-- Compatível com a IA própria: contrato JSON estável e índice independente de fornecedor; vetores (pgvector, gratuito) podem
-- entrar depois numa coluna nova, sem mudar a porta.
begin;

create schema if not exists joana_memoria;

-- texto normalizado: minúsculo e sem acento, com o MESMO comprimento do original (o trecho devolvido usa a mesma posição)
create or replace function joana_memoria._norm(t text) returns text language sql immutable parallel safe as $$
  select lower(translate(coalesce(t, ''),
    'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ',
    'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn'))
$$;

create table if not exists joana_memoria.indice (
  id         bigint generated always as identity primary key,
  fonte      text not null check (fonte in ('memoria','regra','demanda','acompanhamento','conversa','documento','proposta','tarefa')),
  ref        text not null,                       -- chave na fonte (id, protocolo#seq, chave do documento…)
  projeto    text,                                -- null = global / ecossistema
  titulo     text not null default '',
  texto      text not null default '',
  pessoas    text[] not null default '{}',
  em         timestamptz not null,                -- data do fato (criação, decisão, mensagem)
  situacao   text not null default 'registro',    -- vigente | ativa | pendente | recusada | revogada | aberta | concluida | historico | registro…
  tipo       text,                                -- regra, decisao, contexto… (memória) · pedido, resposta… (conversa)
  origem     text not null default '',            -- de onde veio, legível
  norm       text not null default '',            -- titulo + texto normalizados (busca por trecho)
  tsv        tsvector not null default ''::tsvector,
  assinatura text not null default '',            -- md5 do conteúdo indexado (só reescreve o que mudou)
  indexado_em timestamptz not null default now(),
  unique (fonte, ref)
);
create index if not exists indice_tsv on joana_memoria.indice using gin (tsv);
create index if not exists indice_projeto_em on joana_memoria.indice (projeto, em desc);
create index if not exists indice_em on joana_memoria.indice (em desc);
revoke all on joana_memoria.indice from public, anon, authenticated;

-- ---------- coleta: uma linha por registro de cada fonte (só leitura das fontes) ----------
create or replace function joana_memoria._coletar(m jsonb) returns table (
  fonte text, ref text, projeto text, titulo text, texto text, pessoas text[], em timestamptz, situacao text, tipo text, origem text, mudou timestamptz)
language plpgsql stable security definer set search_path = joana_memoria, public, pg_temp as $$
#variable_conflict use_column
declare
  desde timestamptz := coalesce((m->>'tempo')::timestamptz, '-infinity') - interval '2 minutes';   -- alterações (folga de 2 min)
  i_id bigint := coalesce((m->>'itens')::bigint, 0); d_id bigint := coalesce((m->>'decisoes')::bigint, 0);
  e_seq bigint := coalesce((m->>'eventos')::bigint, 0); a_id bigint := coalesce((m->>'acompanhamento')::bigint, 0);
  p_id bigint := coalesce((m->>'propostas')::bigint, 0); dm_id bigint := coalesce((m->>'demandas')::bigint, 0);
begin
  -- memória da Joana: situação vem da última decisão (estado)
  return query select 'memoria'::text, i.id::text,
      case when i.escopo like 'projeto:%' then substr(i.escopo, 9) end,
      initcap(i.tipo) || ' · ' || i.escopo, i.texto, array_remove(array[i.proposto_por], null), i.em, s.situacao, i.tipo,
      'memória #' || i.id || ' · ' || i.origem || coalesce(' · ' || nullif(i.origem_ref, ''), ''),
      greatest(i.em, coalesce((select max(d.em) from joana_memoria.decisoes d where d.item = i.id), i.em))
    from joana_memoria.itens i join joana_memoria.estado s on s.id = i.id
   where i.id > i_id or exists (select 1 from joana_memoria.decisoes d where d.item = i.id and d.id > d_id);

  if to_regclass('public.regras') is not null then   -- poucas linhas e sem data de alteração: sempre recoletadas
    return query execute $q$ select 'regra'::text, r.id::text, r.projeto, coalesce(r.titulo, ''), coalesce(r.texto, ''), '{}'::text[],
        r.criado_em, coalesce(r.status, 'registro'), 'regra'::text, 'regra #' || r.id || ' · ' || coalesce(r.escopo, '') || coalesce(' · ' || r.origem, ''), now()
      from public.regras r $q$;
  end if;
  if to_regclass('public.demandas') is not null then
    return query execute $q$ select 'demanda'::text, d.id::text, d.projeto, coalesce(d.titulo, ''), coalesce(d.descricao, ''), '{}'::text[],
        d.criado_em, coalesce(d.status, 'registro'), d.tipo, 'demanda #' || d.id || coalesce(' · ' || d.origem, '') || ' · prioridade ' || coalesce(d.prioridade, '-'),
        coalesce(d.atualizado_em, d.criado_em)
      from public.demandas d where d.id > $2 or coalesce(d.atualizado_em, d.criado_em) > $1 $q$ using desde, dm_id;
  end if;
  if to_regclass('public.demanda_eventos') is not null then
    return query execute $q$ select 'acompanhamento'::text, e.id::text, d.projeto, 'Acompanhamento da demanda #' || e.demanda || coalesce(': ' || d.titulo, ''),
        coalesce(e.texto, ''), array_remove(array[e.por], null), e.quando, 'historico'::text, 'acompanhamento'::text,
        'demanda #' || e.demanda || ' · evento #' || e.id, e.quando
      from public.demanda_eventos e left join public.demandas d on d.id = e.demanda where e.id > $1 $q$ using a_id;
  end if;
  if to_regclass('estudio_joana.eventos') is not null then
    return query execute $q$ select 'conversa'::text, e.protocolo || '#' || e.seq, p.projeto,
        'Conversa ' || e.protocolo || ' · ' || replace(e.tipo, '_', ' '), coalesce(e.texto, ''),
        array_remove(array[nullif(e.autor, ''), nullif(p.solicitante_nome, '')], null), e.em, 'historico'::text, e.tipo,
        'canal do Estúdio · ' || e.protocolo || ' · ' || e.autor, e.em
      from estudio_joana.eventos e left join estudio_joana.pedidos p on p.protocolo = e.protocolo
     where e.seq > $1 and coalesce(e.texto, '') <> '' $q$ using e_seq;
  end if;
  if to_regclass('public.documentos') is not null then
    return query execute $q$ select 'documento'::text, d.chave, null::text, coalesce(d.titulo, d.chave), coalesce(d.conteudo, ''), '{}'::text[],
        d.atualizado_em, 'vigente'::text, 'documento'::text, 'documento ' || d.chave || ' · versão ' || coalesce(d.versao, 1), d.atualizado_em
      from public.documentos d where d.atualizado_em > $1 $q$ using desde;
  end if;
  if to_regclass('public.mcp_propostas') is not null then
    return query execute $q$ select 'proposta'::text, m.id::text, m.projeto, coalesce(m.resumo, ''),
        coalesce(m.dados ->> 'texto', '') || coalesce(E'\nMotivo: ' || (m.dados ->> 'motivo'), '') || coalesce(E'\nResultado: ' || m.resultado, ''),
        '{}'::text[], coalesce(m.decidido_em, m.criado_em), coalesce(m.status, 'registro'), m.tipo,
        'proposta MCP #' || m.id || ' · ' || coalesce(m.status, ''), greatest(m.criado_em, coalesce(m.decidido_em, m.criado_em))
      from public.mcp_propostas m where m.id > $2 or coalesce(m.decidido_em, m.criado_em) > $1 $q$ using desde, p_id;
  end if;
  if to_regclass('pts_hml.tarefas') is not null then
    return query execute $q$ select 'tarefa'::text, t.id, t.projeto,
        coalesce(t.envelope #>> '{tarefa,titulo}', t.envelope #>> '{tarefa,resumo}', t.id),
        left(coalesce(t.envelope #>> '{tarefa,descricao}', t.envelope #>> '{tarefa,objetivo}', '') ||
             coalesce(E'\nDecisão: ' || (t.envelope #>> '{decisao}'), ''), 4000),
        array_remove(array[t.executor, t.revisor, t.emissor], null), t.criado_em, coalesce(t.estado, 'registro'), 'tarefa'::text,
        'Maestro/PTS ' || t.id || ' · executor ' || coalesce(t.executor, '-') || ' · revisor ' || coalesce(t.revisor, '-'),
        coalesce(t.atualizado_em, t.criado_em)
      from pts_hml.tarefas t where coalesce(t.atualizado_em, t.criado_em) > $1 $q$ using desde;
  end if;
end $$;
revoke all on function joana_memoria._coletar(jsonb) from public, anon, authenticated, service_role;

-- ---------- atualização incremental do índice (só o que mudou desde a última marca) ----------
create or replace function joana_memoria.indexar(completo boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = joana_memoria, public, pg_temp as $$
declare m jsonb; novo jsonb; agora timestamptz := clock_timestamp(); n int := 0; apagados int := 0; v bigint;
begin
  -- marcas pela ORDEM DE GRAVAÇÃO (id/seq) e pela hora de alteração, nunca pela data do fato: registro antigo gravado hoje entra
  select valor into m from joana_memoria.config where chave = 'indice_marca';
  if completo or m is null or jsonb_typeof(m) <> 'object' then m := '{}'::jsonb; end if;
  novo := jsonb_build_object('tempo', agora,
    'itens', (select coalesce(max(id), 0) from joana_memoria.itens), 'decisoes', (select coalesce(max(id), 0) from joana_memoria.decisoes));
  if to_regclass('estudio_joana.eventos') is not null then execute 'select coalesce(max(seq), 0) from estudio_joana.eventos' into v; novo := novo || jsonb_build_object('eventos', v); end if;
  if to_regclass('public.demanda_eventos') is not null then execute 'select coalesce(max(id), 0) from public.demanda_eventos' into v; novo := novo || jsonb_build_object('acompanhamento', v); end if;
  if to_regclass('public.mcp_propostas') is not null then execute 'select coalesce(max(id), 0) from public.mcp_propostas' into v; novo := novo || jsonb_build_object('propostas', v); end if;
  if to_regclass('public.demandas') is not null then execute 'select coalesce(max(id), 0) from public.demandas' into v; novo := novo || jsonb_build_object('demandas', v); end if;
  with c as (select * from joana_memoria._coletar(m)),
  linhas as (
    select c.*, joana_memoria._norm(c.titulo || ' ' || c.texto) as nrm,
           md5(concat_ws('|', c.projeto, c.titulo, c.texto, c.pessoas::text, c.em, c.situacao, c.tipo, c.origem)) as ass from c),
  up as (
    insert into joana_memoria.indice as x (fonte, ref, projeto, titulo, texto, pessoas, em, situacao, tipo, origem, norm, tsv, assinatura, indexado_em)
    select fonte, ref, projeto, titulo, texto, pessoas, em, situacao, tipo, origem, nrm,
           setweight(to_tsvector('portuguese', joana_memoria._norm(titulo)), 'A') ||
           setweight(to_tsvector('portuguese', joana_memoria._norm(texto)), 'B') ||
           setweight(to_tsvector('simple', joana_memoria._norm(array_to_string(pessoas, ' ') || ' ' || coalesce(projeto, ''))), 'C'),
           ass, agora
      from linhas
    on conflict (fonte, ref) do update set projeto = excluded.projeto, titulo = excluded.titulo, texto = excluded.texto,
       pessoas = excluded.pessoas, em = excluded.em, situacao = excluded.situacao, tipo = excluded.tipo, origem = excluded.origem,
       norm = excluded.norm, tsv = excluded.tsv, assinatura = excluded.assinatura, indexado_em = excluded.indexado_em
     where x.assinatura <> excluded.assinatura
    returning 1)
  select count(*) into n from up;
  -- regras apagadas na fonte saem do índice (as demais fontes só acrescentam)
  if to_regclass('public.regras') is not null then
    execute $q$ delete from joana_memoria.indice i where i.fonte = 'regra' and not exists (select 1 from public.regras r where r.id::text = i.ref) $q$;
    get diagnostics apagados = row_count;
  end if;
  insert into joana_memoria.config (chave, valor) values ('indice_marca', novo)
    on conflict (chave) do update set valor = excluded.valor;
  return jsonb_build_object('gravados', n, 'removidos', apagados, 'total', (select count(*) from joana_memoria.indice), 'marca', novo);
end $$;
revoke all on function joana_memoria.indexar(boolean) from public, anon, authenticated, service_role;

-- ---------- porta da busca ----------
create or replace function public.joana_memoria_busca(op text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = joana_memoria, public, pg_temp as $$
declare
  login uuid; papel text; permitidos text[]; todos boolean := false;
  consulta text; qn text; q tsquery; termos text[]; desde timestamptz; ate timestamptz; fontes text[]; pessoa text; tipo_f text;
  sit text; limite int; pagina int; proj text; total bigint; itens jsonb; ord text; r record; hist jsonb; idx jsonb;
begin
  if not joana_memoria._servico() then return jsonb_build_object('status', 403, 'erro', 'só o serviço do Estúdio'); end if;
  if p is null or jsonb_typeof(p) <> 'object' then p := '{}'::jsonb; end if;

  -- quem pergunta: login MCP (joana/renato vê tudo) ou chamada interna com a lista de projetos permitidos
  login := case when coalesce(p->>'login_mcp', '') ~ '^[0-9a-f-]{36}$' then (p->>'login_mcp')::uuid end;
  if login is not null then
    select a.papel into papel from public.mcp_acessos a where a.user_id = login and a.ativo;
    if papel is null or papel not in ('joana', 'renato') then return jsonb_build_object('status', 403, 'erro', 'login MCP sem permissão para a memória'); end if;
    todos := true;
  elsif jsonb_typeof(p->'projetos_permitidos') = 'array' then
    select coalesce(array_agg(lower(x)), '{}') into permitidos from jsonb_array_elements_text(p->'projetos_permitidos') x;
  else
    return jsonb_build_object('status', 403, 'erro', 'informe login_mcp ou projetos_permitidos');
  end if;

  if op = 'reindexar' then
    if not todos then return jsonb_build_object('status', 403, 'erro', 'reindexar só pelo login MCP'); end if;
    return jsonb_build_object('status', 200) || joana_memoria.indexar(coalesce((p->>'completo')::boolean, true));
  end if;
  idx := joana_memoria.indexar(false);   -- incremental: só o que mudou desde a última busca

  limite := least(greatest(coalesce((p->>'limite')::int, 10), 1), case when op = 'memoria' then 100 else 30 end);
  pagina := greatest(coalesce((p->>'pagina')::int, 1), 1);
  proj := nullif(lower(btrim(coalesce(p->>'projeto', ''))), '');
  if proj is not null and not todos and not (proj = any(permitidos)) then
    return jsonb_build_object('status', 403, 'erro', 'projeto fora da permissão desta consulta');
  end if;

  if op = 'memoria' then   -- a memória inteira, paginada (sem o teto de 200)
    sit := coalesce(nullif(p->>'situacao', ''), 'ativa');
    select count(*) into total from joana_memoria.estado s
     where (sit = 'todas' or s.situacao = sit)
       and (p->>'escopo' is null or s.escopo = p->>'escopo')
       and (todos or s.escopo = 'global' or substr(s.escopo, 9) = any(permitidos));
    select coalesce(jsonb_agg(x order by x.id), '[]') into itens from (
      select s.id, s.escopo, s.tipo, s.texto, s.situacao, s.origem, s.em from joana_memoria.estado s
       where (sit = 'todas' or s.situacao = sit)
         and (p->>'escopo' is null or s.escopo = p->>'escopo')
         and (todos or s.escopo = 'global' or substr(s.escopo, 9) = any(permitidos))
       order by s.id limit limite offset (pagina - 1) * limite) x;
    return jsonb_build_object('status', 200, 'total', total, 'pagina', pagina, 'por_pagina', limite,
      'paginas', greatest(ceil(total::numeric / limite), 1), 'itens', itens);
  end if;

  if op = 'registro' then
    select * into r from joana_memoria.indice i where i.fonte = p->>'fonte' and i.ref = p->>'ref';
    if not found then return jsonb_build_object('status', 404, 'erro', 'registro não encontrado no índice', 'suficiente', false); end if;
    if not todos and r.projeto is not null and not (r.projeto = any(permitidos)) then
      return jsonb_build_object('status', 403, 'erro', 'registro de outro projeto'); end if;
    hist := case r.fonte
      when 'memoria' then (select coalesce(jsonb_agg(jsonb_build_object('em', d.em, 'acao', d.acao, 'por', coalesce(a.nome, d.por::text)) order by d.em), '[]')
                             from joana_memoria.decisoes d left join public.mcp_acessos a on a.user_id = d.por where d.item = r.ref::bigint)
      when 'demanda' then (select coalesce(jsonb_agg(jsonb_build_object('em', i.em, 'por', i.pessoas[1], 'texto', left(i.texto, 600)) order by i.em), '[]')
                             from joana_memoria.indice i where i.fonte = 'acompanhamento' and i.origem like 'demanda #' || r.ref || ' ·%')
      when 'conversa' then (select coalesce(jsonb_agg(jsonb_build_object('em', i.em, 'quem', i.pessoas[1], 'tipo', i.tipo, 'texto', left(i.texto, 600)) order by i.em), '[]')
                             from joana_memoria.indice i where i.fonte = 'conversa' and split_part(i.ref, '#', 1) = split_part(r.ref, '#', 1))
      else '[]'::jsonb end;
    return jsonb_build_object('status', 200, 'suficiente', true,
      'registro', jsonb_build_object('fonte', r.fonte, 'ref', r.ref, 'projeto', r.projeto, 'titulo', r.titulo, 'texto', r.texto, 'em', r.em,
        'situacao', r.situacao, 'tipo', r.tipo, 'origem', r.origem, 'pessoas', r.pessoas,
        'vigente', r.situacao in ('vigente', 'ativa')),
      'historico', hist);
  end if;

  if op not in ('buscar', 'linha_do_tempo') then
    return jsonb_build_object('status', 400, 'erro', 'operação: buscar, registro, linha_do_tempo, memoria ou reindexar');
  end if;

  consulta := btrim(coalesce(p->>'consulta', ''));
  qn := joana_memoria._norm(consulta);
  if qn <> '' then
    q := websearch_to_tsquery('portuguese', qn);
    select coalesce(array_agg(t), '{}') into termos from regexp_split_to_table(regexp_replace(qn, '[^a-z0-9 _-]', ' ', 'g'), '\s+') t where length(t) >= 3;
  end if;
  desde := nullif(p->>'desde', '')::timestamptz;
  ate := nullif(p->>'ate', '')::timestamptz;
  if ate is not null and (p->>'ate') ~ '^\d{4}-\d{2}-\d{2}$' then ate := ate + interval '1 day'; end if;
  select coalesce(array_agg(x), null) into fontes from jsonb_array_elements_text(case when jsonb_typeof(p->'fontes') = 'array' then p->'fontes' else '[]' end) x;
  pessoa := nullif(joana_memoria._norm(p->>'pessoa'), '');
  tipo_f := nullif(lower(p->>'tipo'), '');
  sit := coalesce(nullif(p->>'situacao', ''), 'todas');   -- todas | vigentes
  ord := case when op = 'linha_do_tempo' then 'data' else coalesce(nullif(p->>'ordem', ''), 'relevancia') end;

  create temp table if not exists _achados (fonte text, ref text, projeto text, titulo text, texto text, norm text, pessoas text[], em timestamptz,
    situacao text, tipo text, origem text, nota real, prioridade int) on commit drop;
  truncate _achados;
  insert into _achados
  select i.fonte, i.ref, i.projeto, i.titulo, i.texto, i.norm, i.pessoas, i.em, i.situacao, i.tipo, i.origem,
         (case when q is not null and i.tsv @@ q then ts_rank_cd(i.tsv, q, 32) * 4 else 0 end)
         + (case when termos <> '{}' then (select count(*) from unnest(termos) t where position(t in i.norm) > 0)::real / greatest(cardinality(termos), 1) else 0 end)
         + (case when qn <> '' and length(qn) >= 6 and position(qn in i.norm) > 0 then 1 else 0 end)
         + 0.3 * exp(-greatest(extract(epoch from now() - i.em) / 86400, 0) / 365.0),
         case when i.fonte in ('regra', 'memoria') and i.situacao in ('vigente', 'ativa') then 3
              when i.fonte = 'documento' then 2
              when i.situacao in ('recusada', 'revogada', 'rejeitado', 'cancelada') then 0 else 1 end
    from joana_memoria.indice i
   where (todos or i.projeto is null or i.projeto = any(permitidos))
     and (proj is null or i.projeto = proj or i.projeto is null)
     and (desde is null or i.em >= desde) and (ate is null or i.em < ate)
     and (fontes is null or i.fonte = any(fontes))
     and (tipo_f is null or i.tipo = tipo_f)
     and (pessoa is null or exists (select 1 from unnest(i.pessoas) x where position(pessoa in joana_memoria._norm(x)) > 0) or position(pessoa in i.norm) > 0)
     and (sit <> 'vigentes' or i.situacao in ('vigente', 'ativa', 'aberta', 'aprovada', 'registrada', 'em_desenvolvimento', 'em_analise'))
     and not (i.fonte = 'memoria' and i.situacao = 'recusada' and coalesce((p->>'incluir_recusadas')::boolean, false) = false)
     and (qn = '' or (q is not null and i.tsv @@ q)
          or (termos <> '{}' and (select count(*) from unnest(termos) t where position(t in i.norm) > 0) * 2 >= cardinality(termos)));
  select count(*) into total from _achados;

  select coalesce(jsonb_agg(jsonb_build_object(
           'fonte', a.fonte, 'ref', a.ref, 'projeto', coalesce(a.projeto, 'global'), 'titulo', a.titulo, 'em', a.em, 'situacao', a.situacao,
           'vigente', a.situacao in ('vigente', 'ativa'), 'tipo', a.tipo, 'origem', a.origem, 'pessoas', a.pessoas, 'nota', round(a.nota::numeric, 3),
           'trecho', joana_memoria._trecho(a.texto, a.norm, termos, length(a.titulo) + 1)) order by a.ord), '[]')
    into itens
    from (select x.*, row_number() over (order by
            case when ord = 'data' then extract(epoch from x.em) end asc,
            case when ord = 'recentes' then extract(epoch from x.em) end desc,
            case when ord = 'relevancia' and coalesce((p->>'vigentes_primeiro')::boolean, true) then x.prioridade end desc,
            x.nota desc, x.em desc) as ord
            from _achados x) a
   where a.ord > (pagina - 1) * limite and a.ord <= pagina * limite;

  return jsonb_build_object('status', 200, 'consulta', consulta, 'total', total, 'pagina', pagina, 'por_pagina', limite,
    'paginas', greatest(ceil(total::numeric / limite), 1), 'ordem', ord, 'suficiente', total > 0,
    'mensagem', case when total = 0 then 'Não encontrei registro sobre isso' ||
                  coalesce(' no projeto ' || proj, '') || coalesce(' desde ' || (p->>'desde'), '') || coalesce(' até ' || (p->>'ate'), '') ||
                  '. Diga isso ao Renato em vez de supor; se for algo que deve valer daqui em diante, proponha como memória.'
                when total > pagina * limite then 'Há mais resultados: peça a página ' || (pagina + 1) || '.' end,
    'regra_de_leitura', 'Vigente (regra vigente ou memória ativa) prevalece sobre histórico. Conversa, acompanhamento e propostas são HISTÓRICO: ' ||
                        'mostram o que foi dito ou decidido na época, não necessariamente o que vale hoje. Cite a origem.',
    'indice', jsonb_build_object('total', (select count(*) from joana_memoria.indice), 'atualizados_agora', idx->'gravados'),
    'itens', itens);
end $$;
revoke all on function public.joana_memoria_busca(text, jsonb) from public, anon, authenticated;
grant execute on function public.joana_memoria_busca(text, jsonb) to service_role;

-- trecho em volta do 1º termo achado (posição no texto normalizado = posição no original: _norm não muda o comprimento)
create or replace function joana_memoria._trecho(texto text, norm text, termos text[], desloc int) returns text
language plpgsql immutable as $$
declare pos int := 0; t text; ini int;
begin
  if termos is not null then
    foreach t in array termos loop
      if position(t in norm) > desloc then pos := position(t in norm) - desloc; exit; end if;
    end loop;
  end if;
  if pos <= 0 then return left(texto, 280) || case when length(texto) > 280 then '…' else '' end; end if;
  ini := greatest(pos - 100, 1);
  return case when ini > 1 then '…' else '' end || substr(texto, ini, 280) || case when ini + 280 <= length(texto) then '…' else '' end;
end $$;

-- 1ª carga do índice (lê as fontes uma vez; nada nelas muda)
select joana_memoria.indexar(true);

commit;

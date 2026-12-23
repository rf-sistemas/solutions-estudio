-- Volta da v1.8.1: devolve a porta public.joana_memoria_busca da v1.8 (041f6da) e retira as 3 funções auxiliares.
-- Índice, memória, decisões e fontes não mudam.
begin;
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
drop function if exists joana_memoria._protocolo(text, text, text, text);
drop function if exists joana_memoria._iso_bahia(timestamptz);
drop function if exists joana_memoria._bahia(timestamptz);
commit;

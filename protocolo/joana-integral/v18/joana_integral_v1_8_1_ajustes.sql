-- Joana integral v1.8.1 · AJUSTES DA HOMOLOGAÇÃO REAL da memória de longo prazo (D1, 22/12/2026) · PROPOSTA, NÃO APLICADA.
-- Só substitui a porta public.joana_memoria_busca (mesmo nome, mesmos parâmetros, mesmo dono e permissões) e acrescenta 3 funções
-- auxiliares. Índice, coleta, memória, decisões e fontes NÃO mudam; nada é reindexado.
--  1. pergunta em linguagem natural: tira as palavras de enchimento e casa por radicais com OU ranqueado (≥ 40% das palavras
--     que importam), em vez de exigir TODAS — no HML, "qual foi minha decisão sobre a meta de 30 caminhões…" não achava a memória #20;
--  2. a conversa em andamento (excluir_protocolo) e a demanda dela não respondem a si mesmas;
--  3. 'protocolo' exato em cada resultado (conversa, demanda e acompanhamento pelo pedido; memória/proposta pelo texto da origem);
--  4. datas no horário da Bahia: 'em' em ISO com -03:00 e 'data' dd/mm/aaaa hh:mm; filtros de dia (AAAA-MM-DD) em dias da Bahia;
--  5. vigente vira BÔNUS na nota (empate → vigente; histórico muito mais relevante ainda aparece) e a resposta avisa que consulta
--     é leitura já autorizada.
begin;

create or replace function joana_memoria._bahia(t timestamptz) returns text language sql immutable parallel safe as $$
  select to_char(t at time zone 'America/Bahia', 'DD/MM/YYYY HH24:MI') $$;
create or replace function joana_memoria._iso_bahia(t timestamptz) returns text language sql immutable parallel safe as $$
  select to_char(t at time zone 'America/Bahia', 'YYYY-MM-DD"T"HH24:MI:SS') || '-03:00' $$;
-- protocolo exato do registro: conversa pelo próprio ref; demanda/acompanhamento pelo pedido do canal; o resto pelo texto da origem
create or replace function joana_memoria._protocolo(fonte text, ref text, origem text, texto text) returns text
language plpgsql stable security definer set search_path = joana_memoria, public, pg_temp as $$
declare d bigint; r text;
begin
  if fonte = 'conversa' then return split_part(ref, '#', 1); end if;
  if fonte = 'tarefa' then return ref; end if;
  if fonte in ('demanda', 'acompanhamento') and to_regclass('estudio_joana.pedidos') is not null then
    d := case when fonte = 'demanda' then nullif(ref, '')::bigint else substring(origem from 'demanda #(\d+)')::bigint end;
    execute 'select protocolo from estudio_joana.pedidos where demanda = $1 order by criado_em limit 1' into r using d;
    if r is not null then return r; end if;
  end if;
  return substring(coalesce(origem, '') || ' ' || coalesce(texto, '') from '(DEM-\d{8}-[0-9A-Z]{8}|TSK-\d{8}-[0-9A-Z]{6,8})');
end $$;
revoke all on function joana_memoria._protocolo(text, text, text, text) from public, anon, authenticated;

create or replace function public.joana_memoria_busca(op text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = joana_memoria, public, pg_temp as $$
declare
  login uuid; papel text; permitidos text[]; todos boolean := false;
  consulta text; qn text; q tsquery; termos text[]; lex text[]; qor tsquery; nlex int := 0; prot text; bonus real; desde timestamptz; ate timestamptz; fontes text[]; pessoa text; tipo_f text;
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
      select s.id, s.escopo, s.tipo, s.texto, s.situacao, s.origem, joana_memoria._iso_bahia(s.em) as em, joana_memoria._bahia(s.em) as data,
             substring(coalesce(s.origem_ref, '') from 'DEM-\d{8}-[0-9A-Z]{8}') as protocolo from joana_memoria.estado s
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
      when 'memoria' then (select coalesce(jsonb_agg(jsonb_build_object('em', joana_memoria._iso_bahia(d.em), 'data', joana_memoria._bahia(d.em), 'acao', d.acao, 'por', coalesce(a.nome, d.por::text)) order by d.em), '[]')
                             from joana_memoria.decisoes d left join public.mcp_acessos a on a.user_id = d.por where d.item = r.ref::bigint)
      when 'demanda' then (select coalesce(jsonb_agg(jsonb_build_object('em', joana_memoria._iso_bahia(i.em), 'data', joana_memoria._bahia(i.em), 'por', i.pessoas[1], 'texto', left(i.texto, 600)) order by i.em), '[]')
                             from joana_memoria.indice i where i.fonte = 'acompanhamento' and i.origem like 'demanda #' || r.ref || ' ·%')
      when 'conversa' then (select coalesce(jsonb_agg(jsonb_build_object('em', joana_memoria._iso_bahia(i.em), 'data', joana_memoria._bahia(i.em), 'protocolo', split_part(i.ref, '#', 1), 'quem', i.pessoas[1], 'tipo', i.tipo, 'texto', left(i.texto, 600)) order by i.em), '[]')
                             from joana_memoria.indice i where i.fonte = 'conversa' and split_part(i.ref, '#', 1) = split_part(r.ref, '#', 1))
      else '[]'::jsonb end;
    return jsonb_build_object('status', 200, 'suficiente', true,
      'registro', jsonb_build_object('fonte', r.fonte, 'ref', r.ref, 'projeto', r.projeto, 'titulo', r.titulo, 'texto', r.texto, 'em', joana_memoria._iso_bahia(r.em), 'data', joana_memoria._bahia(r.em),
        'protocolo', joana_memoria._protocolo(r.fonte, r.ref, r.origem, r.texto),
        'situacao', r.situacao, 'tipo', r.tipo, 'origem', r.origem, 'pessoas', r.pessoas,
        'vigente', r.situacao in ('vigente', 'ativa')),
      'historico', hist);
  end if;

  if op not in ('buscar', 'linha_do_tempo') then
    return jsonb_build_object('status', 400, 'erro', 'operação: buscar, registro, linha_do_tempo, memoria ou reindexar');
  end if;

  consulta := btrim(coalesce(p->>'consulta', ''));
  -- v1.8.1: pergunta em linguagem natural ("Joana, qual foi minha decisão sobre…") vira as palavras que importam
  qn := btrim(regexp_replace(' ' || regexp_replace(joana_memoria._norm(consulta), '[^a-z0-9 _#-]', ' ', 'g') || ' ',
        ' (joana|renato|informe|informar|informacao|informacoes|origem|origens|recupere|recuperar|mostre|mostrar|diga|dizer|lembra|lembrar|lembre|' ||
        'qual|quais|quando|onde|como|quem|porque|por|que|foi|foram|era|eram|ser|sera|seria|passou|passaram|passar|ficou|ficaram|minha|minhas|meu|meus|' ||
        'nossa|nossas|nosso|nossos|sua|suas|seu|seus|sobre|favor|preciso|quero|queria|pode|poderia|vc|voce|me|nos|da|das|do|dos|de|na|nas|no|nos|em|' ||
        'um|uma|uns|umas|o|a|os|as|e|ou|ao|aos|ela|ele|elas|eles|isso|isto|esse|essa|este|esta|aquele|aquela|ja|tambem|entao|pra|para|com|sem|ate|apos|tem|teve)(?= )', ' ', 'g'));
  qn := regexp_replace(qn, '\s+', ' ', 'g');
  if qn <> '' then
    select coalesce(array_agg(distinct x.lexeme), '{}') into lex from unnest(to_tsvector('portuguese', qn)) x;
    nlex := cardinality(lex);
    if nlex > 0 then
      qor := to_tsquery('simple', array_to_string(array(select quote_literal(l) from unnest(lex) l), ' | '));
      q := qor;
    end if;
    select coalesce(array_agg(t), '{}') into termos from regexp_split_to_table(qn, '\s+') t where length(t) >= 3;
  end if;
  -- v1.8.1: datas sem hora são dias do horário da Bahia
  desde := case when (p->>'desde') ~ '^\d{4}-\d{2}-\d{2}$' then ((p->>'desde')::date)::timestamp at time zone 'America/Bahia' else nullif(p->>'desde', '')::timestamptz end;
  ate := case when (p->>'ate') ~ '^\d{4}-\d{2}-\d{2}$' then ((p->>'ate')::date + 1)::timestamp at time zone 'America/Bahia' else nullif(p->>'ate', '')::timestamptz end;
  prot := case when coalesce(p->>'excluir_protocolo', '') ~ '^DEM-\d{8}-[0-9A-Z]{8}$' then p->>'excluir_protocolo' end;
  bonus := case when coalesce((p->>'vigentes_primeiro')::boolean, true) then 1.5 else 0 end;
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
         + (case when nlex > 0 then (select count(*) from unnest(lex) l where i.tsv @@ to_tsquery('simple', quote_literal(l)))::real / nlex else 0 end) * 2
         + (case when termos <> '{}' then (select count(*) from unnest(termos) t where position(t in i.norm) > 0)::real / greatest(cardinality(termos), 1) else 0 end)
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
     -- v1.8.1: a conversa em andamento (e a demanda dela) não responde a si mesma
     and not (prot is not null and (
           (i.fonte = 'conversa' and split_part(i.ref, '#', 1) = prot)
        or (i.fonte = 'demanda' and i.ref in (select pd.demanda::text from estudio_joana.pedidos pd where pd.protocolo = prot))
        or (i.fonte = 'acompanhamento' and substring(i.origem from 'demanda #(\d+)') in (select pd.demanda::text from estudio_joana.pedidos pd where pd.protocolo = prot))))
     -- v1.8.1: basta ter boa parte das palavras que importam (não todas): ≥ 40% dos radicais ou ≥ 50% dos trechos
     and (consulta = '' or qn = '' and false
          or (nlex > 0 and i.tsv @@ qor and (select count(*) from unnest(lex) l where i.tsv @@ to_tsquery('simple', quote_literal(l))) >= greatest(1, ceil(nlex * 0.4)))
          or (termos <> '{}' and (select count(*) from unnest(termos) t where position(t in i.norm) > 0) * 2 >= cardinality(termos)));
  select count(*) into total from _achados;

  select coalesce(jsonb_agg(jsonb_build_object(
           'fonte', a.fonte, 'ref', a.ref, 'protocolo', joana_memoria._protocolo(a.fonte, a.ref, a.origem, a.texto), 'projeto', coalesce(a.projeto, 'global'),
           'titulo', a.titulo, 'em', joana_memoria._iso_bahia(a.em), 'data', joana_memoria._bahia(a.em), 'situacao', a.situacao,
           'vigente', a.situacao in ('vigente', 'ativa'), 'tipo', a.tipo, 'origem', a.origem, 'pessoas', a.pessoas, 'nota', round(a.nota::numeric, 3),
           'trecho', joana_memoria._trecho(a.texto, a.norm, termos, length(a.titulo) + 1)) order by a.ord), '[]')
    into itens
    from (select x.*, row_number() over (order by
            case when ord = 'data' then extract(epoch from x.em) end asc,
            case when ord = 'recentes' then extract(epoch from x.em) end desc,
            x.nota + bonus * (case x.prioridade when 3 then 1 when 2 then 0.35 when 0 then -0.35 else 0 end) desc, x.em desc) as ord
            from _achados x) a
   where a.ord > (pagina - 1) * limite and a.ord <= pagina * limite;

  return jsonb_build_object('status', 200, 'consulta', consulta, 'total', total, 'pagina', pagina, 'por_pagina', limite,
    'paginas', greatest(ceil(total::numeric / limite), 1), 'ordem', ord, 'suficiente', total > 0,
    'mensagem', case when total = 0 then 'Não encontrei registro sobre isso' ||
                  coalesce(' no projeto ' || proj, '') || coalesce(' desde ' || (p->>'desde'), '') || coalesce(' até ' || (p->>'ate'), '') ||
                  '. Diga isso ao Renato em vez de supor; se for algo que deve valer daqui em diante, proponha como memória.'
                when total > pagina * limite then 'Há mais resultados: peça a página ' || (pagina + 1) || '.' end,
    'regra_de_leitura', 'Datas no horário da Bahia (UTC-3). Cite o protocolo exato quando houver. Esta consulta é só leitura e já está autorizada: não peça permissão para consultar. Vigente (regra vigente ou memória ativa) prevalece sobre histórico. Conversa, acompanhamento e propostas são HISTÓRICO: ' ||
                        'mostram o que foi dito ou decidido na época, não necessariamente o que vale hoje. Cite a origem.',
    'indice', jsonb_build_object('total', (select count(*) from joana_memoria.indice), 'atualizados_agora', idx->'gravados'),
    'itens', itens);
end $$;
revoke all on function public.joana_memoria_busca(text, jsonb) from public, anon, authenticated;
grant execute on function public.joana_memoria_busca(text, jsonb) to service_role;

commit;

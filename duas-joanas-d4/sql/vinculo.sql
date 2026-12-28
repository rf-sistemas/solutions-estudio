-- D4 · VINCULO/1: a Joana do Estúdio e a do ChatGPT com os mesmos assuntos (28/12/2026). LABORATÓRIO. NASCE DESLIGADO (joana_memoria.config 'vinculo').
-- Precisa de continuidade.sql e isolamento.sql (já no HML). Só acrescenta: 2 tabelas, funções _vinc_* e a porta public.joana_vinculo.
-- Única troca: joana_memoria._cont_para_chatgpt() vira _cont_para_chatgpt_base() e uma nova, de mesmo nome, soma os assuntos. A volta desfaz o renome.
-- Nada aqui emite ordem, abre janela, aprova memória ou chama modelo. Aplicar com psql -1 -v ON_ERROR_STOP=1.
do $i$ declare h text; begin
  if to_regprocedure('public.joana_vinculo(text,jsonb)') is not null then raise exception 'PARAR: o vínculo já está instalado'; end if;
  if to_regprocedure('joana_memoria._isol_quem(jsonb)') is null or to_regprocedure('joana_memoria._cont_lex(text)') is null then raise exception 'PARAR: instale continuidade.sql e isolamento.sql antes'; end if;
  select md5(prosrc) into h from pg_proc where oid = to_regprocedure('joana_memoria._cont_para_chatgpt()');
  if h is distinct from '72cfb694055764101c74d0628817d6ac' then raise exception 'PARAR: _cont_para_chatgpt não é a versão conferida (%)', h; end if;
end $i$;

create table joana_memoria.assuntos (codigo text primary key check (codigo ~ '^ASS-\d{8}-[0-9A-F]{6}$'), titulo text not null, projeto text, aberto_por text not null check (aberto_por in ('chatgpt', 'estudio')), em timestamptz not null default clock_timestamp());
-- o que cada ponta registrou sobre o assunto; só cresce. A situação do assunto é a do último registro
create table joana_memoria.assunto_registros (id bigint generated always as identity primary key, assunto text not null references joana_memoria.assuntos(codigo), ponta text not null check (ponta in ('chatgpt', 'estudio')),
  resumo text not null, decisoes jsonb not null default '[]', pendencias jsonb not null default '[]', tarefas text[] not null default '{}', situacao text not null check (situacao in ('aberto', 'encerrado')),
  protocolo text, seq bigint, sha256 text not null, em timestamptz not null default clock_timestamp(), unique (protocolo, seq));
create index on joana_memoria.assunto_registros (assunto, id desc);
alter table joana_memoria.assuntos enable row level security; alter table joana_memoria.assunto_registros enable row level security;
revoke all on joana_memoria.assuntos, joana_memoria.assunto_registros from public, anon, authenticated;
create trigger assuntos_imutaveis before update or delete on joana_memoria.assuntos for each row execute function joana_memoria._so_insercao();
create trigger assunto_registros_imutaveis before update or delete on joana_memoria.assunto_registros for each row execute function joana_memoria._so_insercao();
insert into joana_memoria.config (chave, valor) values ('vinculo', 'false') on conflict (chave) do nothing;

create function joana_memoria._vinc_ligado() returns boolean language sql stable set search_path = joana_memoria, pg_temp as $$ select coalesce((select valor = 'true'::jsonb from joana_memoria.config where chave = 'vinculo'), false) $$;
-- senha, documento ou chave não entram; commit (40 hex) pode
create function joana_memoria._vinc_sensivel(t text) returns boolean language sql immutable set search_path = joana_memoria, pg_temp as $$
  select joana_memoria._norm(t) ~ '\m(senha|token|api.?key|chave secreta|cpf|cartao)\M[^\n]*\d' or regexp_replace(coalesce(t, ''), '\m[0-9a-f]{40}\M', '', 'g') ~ '[A-Za-z0-9_-]{32,}' $$;
create function joana_memoria._vinc_lista(j jsonb) returns jsonb language sql immutable set search_path = joana_memoria, pg_temp as $$
  select coalesce(jsonb_agg(left(btrim(x), 400) order by o) filter (where btrim(x) <> ''), '[]') from jsonb_array_elements_text(case when jsonb_typeof(j) = 'array' then j else '[]' end) with ordinality z(x, o) where o <= 10 $$;
create function joana_memoria._vinc_situacao(p_codigo text) returns text language sql stable set search_path = joana_memoria, pg_temp as $$ select situacao from assunto_registros where assunto = p_codigo order by id desc limit 1 $$;

-- tarefas ligadas ao assunto (as declaradas e as que nasceram do pedido do Estúdio), com as ordens abertas lidas AGORA na Central: é o que evita a segunda ordem
create function joana_memoria._vinc_tarefas(p_codigo text) returns jsonb language sql stable set search_path = joana_memoria, pg_temp as $$
  with t as (select unnest(tarefas) id from assunto_registros where assunto = p_codigo union select e.tarefa from assunto_registros r join estudio_joana.encaminhamentos e on e.protocolo = r.protocolo where r.assunto = p_codigo)
  select coalesce(jsonb_agg(jsonb_build_object('tarefa', f.id, 'estado', f.estado, 'ordens_abertas', (select coalesce(jsonb_agg(jsonb_build_object('codigo', o.ordem_id, 'para', o.para, 'estado', o.estado) order by o.id), '[]')
      from pts_hml.ordens o where o.tarefa = f.id and o.tipo not in ('informar', 'controle') and o.estado not in ('concluida', 'cancelada', 'impedida', 'recusada') and not (o.estado = 'pendente' and o.expira_em < now()))) order by f.id desc), '[]')
    from (select * from t order by id desc limit 8) t join pts_hml.tarefas f on f.id = t.id $$;
create function joana_memoria._vinc_ver(p_codigo text, p_regs int, p_corte int) returns jsonb language sql stable set search_path = joana_memoria, pg_temp as $$
  select jsonb_build_object('codigo', a.codigo, 'titulo', a.titulo, 'projeto', a.projeto, 'situacao', _vinc_situacao(a.codigo), 'tarefas', _vinc_tarefas(a.codigo),
    'registros', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'onde', case r.ponta when 'chatgpt' then 'ChatGPT' else 'Estúdio' end, 'em', _bahia(r.em), 'resumo', left(r.resumo, p_corte), 'decisoes', r.decisoes, 'pendencias', r.pendencias, 'protocolo', r.protocolo) order by r.id), '[]')
      from (select * from assunto_registros where assunto = a.codigo order by id desc limit p_regs) r)) from assuntos a where a.codigo = p_codigo $$;
-- abertos, o mais recente primeiro
create function joana_memoria._vinc_abertos(p_max int) returns table (codigo text, titulo text, ult bigint) language sql stable set search_path = joana_memoria, pg_temp as $$
  select a.codigo, a.titulo, r.id from assuntos a cross join lateral (select id, situacao from assunto_registros where assunto = a.codigo order by id desc limit 1) r where r.situacao = 'aberto' order by r.id desc limit p_max $$;

-- de que assunto aberto é a mensagem: o código citado; o título (2 palavras e 60% delas, sem empate); ou, na mesma conversa, a frase curta que continua. Na dúvida, nenhum
create function joana_memoria._vinc_do_texto(p_protocolo text, p_seq bigint, p_texto text) returns text language plpgsql stable set search_path = joana_memoria, pg_temp as $$
declare c text; m text[] := _cont_lex(p_texto); r record; n int := 0; melhor numeric := 0;
begin
  c := substring(upper(p_texto) from 'ASS-\d{8}-[0-9A-F]{6}');
  if c is not null then return (select a.codigo from assuntos a where a.codigo = c); end if;
  for r in select x.codigo, k.i, k.i::numeric / greatest(cardinality(k.l), 1) nota from _vinc_abertos(200) x cross join lateral (select l, (select count(*) from unnest(l) w where w = any (m)) i from (select _cont_lex(x.titulo) l) z) k where k.i >= 2 loop
    if r.nota < 0.6 or r.nota < melhor then continue; end if;
    if r.nota > melhor then melhor := r.nota; n := 1; c := r.codigo; else n := n + 1; end if;
  end loop;
  if n = 1 then return c; elsif n > 1 then return null; end if;
  if length(btrim(p_texto)) >= 80 then return null; end if;
  select x.assunto into c from assunto_registros x where x.protocolo = p_protocolo and x.seq = (select max(e.seq) from estudio_joana.eventos e where e.protocolo = p_protocolo and e.autor = 'solicitante' and e.seq < p_seq);   -- só se a mensagem logo antes era do assunto
  return case when _vinc_situacao(c) = 'aberto' then c end;
end $$;

create function public.joana_vinculo(op text, p jsonb) returns jsonb language plpgsql security definer set search_path = joana_memoria, pg_temp as $$
declare pd estudio_joana.pedidos; ev estudio_joana.eventos; re estudio_joana.eventos; cod text; tit text; res text; dec jsonb; pen jsonb; reg jsonb; tar text[]; h text; n bigint; x record; t text; sit text; mem jsonb := '[]'; visto bigint;
begin
  if not _servico() then return jsonb_build_object('status', 403, 'erro', 'só o servidor do Estúdio'); end if;
  if p is null or jsonb_typeof(p) <> 'object' then return jsonb_build_object('status', 422, 'erro', 'parâmetros'); end if;

  -- ---------- Estúdio: a função da nativa, com a mensagem que ela está respondendo ----------
  if op in ('contexto', 'anotar') then
    if not _vinc_ligado() then return jsonb_build_object('status', 200, 'ligado', false); end if;
    if coalesce(p->>'seq', '') !~ '^[0-9]{1,18}$' then return jsonb_build_object('status', 422, 'erro', 'protocolo e seq'); end if;
    select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
    select * into ev from estudio_joana.eventos where protocolo = pd.protocolo and seq = (p->>'seq')::bigint;
    if ev.seq is null or ev.autor <> 'solicitante' then return jsonb_build_object('status', 404, 'erro', 'mensagem inexistente'); end if;
    if not _isol_titular(pd.solicitante) then return jsonb_build_object('status', 200, 'ligado', true, 'titular', false); end if;   -- outra pessoa: nada muda
    cod := _vinc_do_texto(pd.protocolo, ev.seq, coalesce(ev.texto, ''));
    if op = 'contexto' then
      return jsonb_build_object('status', 200, 'ligado', true, 'titular', true, 'atual', case when cod is not null then _vinc_ver(cod, 5, 700) end,
        'outros', (select coalesce(jsonb_agg(_vinc_ver(a.codigo, 1, 200) order by a.ult desc), '[]') from _vinc_abertos(6) a where a.codigo is distinct from cod));
    end if;
    -- anotar: só o que está gravado na conversa, palavra por palavra; o modelo não escreve aqui
    if cod is null then return jsonb_build_object('status', 200, 'assunto', null); end if;
    select * into re from estudio_joana.eventos where protocolo = pd.protocolo and tipo = 'resposta_joana' and seq > ev.seq and dados->>'responde_a' = ev.seq::text order by seq limit 1;
    if re.seq is null then return jsonb_build_object('status', 409, 'erro', 'a mensagem ainda não tem resposta'); end if;
    if _vinc_sensivel(ev.texto) then return jsonb_build_object('status', 200, 'assunto', cod, 'motivo', 'dado_sensivel'); end if;
    t := _norm(ev.texto);
    sit := case when t ~ '^\s*(joana[, ]+)?(por favor[, ]+)?(pode )?(encerr(e|ar)|feche|fechar) (o |este |esse )?assunto\M' and t !~ '\?' then 'encerrado' else 'aberto' end;
    res := 'Renato: «' || left(regexp_replace(ev.texto, '\s+', ' ', 'g'), 500) || '»' || case when _vinc_sensivel(re.texto) then '' else ' Joana: «' || left(regexp_replace(re.texto, '\s+', ' ', 'g'), 400) || '»' end;
    insert into assunto_registros (assunto, ponta, resumo, situacao, protocolo, seq, sha256) values (cod, 'estudio', res, sit, pd.protocolo, ev.seq, _sha(res)) on conflict (protocolo, seq) do nothing returning id into n;
    return jsonb_build_object('status', case when n is null then 200 else 201 end, 'assunto', cod, 'repetida', n is null, 'situacao', sit);
  end if;

  -- ---------- ChatGPT: o login MCP ativo de papel joana ----------
  if op not in ('registrar', 'ler') then return jsonb_build_object('status', 400, 'erro', 'operação: registrar, ler, contexto ou anotar'); end if;
  if not exists (select 1 from public.mcp_acessos a where a.user_id::text = p->>'login_mcp' and a.ativo and a.papel = 'joana') then return jsonb_build_object('status', 403, 'erro', 'só o login MCP ativo de papel joana'); end if;
  if not _vinc_ligado() then return jsonb_build_object('status', 503, 'erro', 'o vínculo de assuntos está desligado; nada foi registrado'); end if;
  cod := upper(nullif(btrim(p->>'codigo'), ''));
  if cod is not null and not exists (select 1 from assuntos where codigo = cod) then return jsonb_build_object('status', 404, 'erro', 'assunto inexistente'); end if;
  if op = 'ler' then
    if cod is not null then return jsonb_build_object('status', 200, 'assunto', _vinc_ver(cod, 20, 2000)); end if;
    return jsonb_build_object('status', 200, 'abertos', (select coalesce(jsonb_agg(_vinc_ver(a.codigo, 2, 400) order by a.ult desc), '[]') from _vinc_abertos(20) a));
  end if;

  tit := btrim(regexp_replace(coalesce(p->>'titulo', ''), '\s+', ' ', 'g')); res := btrim(coalesce(p->>'resumo', '')); dec := _vinc_lista(p->'decisoes'); pen := _vinc_lista(p->'pendencias'); reg := _vinc_lista(p->'regras');
  if cod is null and length(tit) not between 5 and 160 then return jsonb_build_object('status', 422, 'erro', 'título de 5 a 160 caracteres, ou o código do assunto'); end if;
  if length(res) not between 10 and 2000 then return jsonb_build_object('status', 422, 'erro', 'resumo de 10 a 2000 caracteres'); end if;
  if _vinc_sensivel(concat_ws(E'\n', tit, res, dec::text, pen::text, reg::text)) then return jsonb_build_object('status', 422, 'erro', 'parece haver senha, documento ou chave no texto; nada foi registrado'); end if;
  if nullif(p->>'projeto', '') is not null and not exists (select 1 from public.projetos where lower(id) = lower(p->>'projeto')) then return jsonb_build_object('status', 422, 'erro', 'projeto desconhecido'); end if;
  select coalesce(array_agg(distinct upper(v)), '{}') into tar from jsonb_array_elements_text(case when jsonb_typeof(p->'tarefas') = 'array' then p->'tarefas' else '[]' end) v;
  select string_agg(v, ', ') into t from unnest(tar) v where not exists (select 1 from pts_hml.tarefas where id = v);
  if t is not null or cardinality(tar) > 8 then return jsonb_build_object('status', 422, 'erro', coalesce('tarefa inexistente no Maestro: ' || t, 'no máximo 8 tarefas')); end if;
  sit := case when p->>'encerrar' = 'true' then 'encerrado' else 'aberto' end;
  h := _sha(concat_ws('|', res, dec::text, pen::text, tar::text, sit));

  perform pg_advisory_xact_lock(hashtextextended('joana_memoria.vinculo', 0));   -- duas chamadas ao mesmo tempo não abrem o mesmo assunto
  if cod is null then
    -- mesmo assunto já aberto: resposta perdida devolve o mesmo resultado; texto novo pede o código, em vez de abrir um segundo
    select a.codigo, a.titulo into x from _vinc_abertos(200) a cross join lateral (select _cont_lex(a.titulo) l, _cont_lex(tit) k) z cross join lateral (select count(*)::numeric i from unnest(z.k) w where w = any (z.l)) y
      where _norm(a.titulo) = _norm(tit) or (y.i >= 2 and y.i / greatest(cardinality(z.k) + cardinality(z.l) - y.i, 1) >= 0.6 and _cont_nums(a.titulo) = _cont_nums(tit)) order by (_norm(a.titulo) = _norm(tit)) desc, y.i desc, a.ult desc limit 1;
    if x.codigo is not null then
      if exists (select 1 from assunto_registros where assunto = x.codigo and ponta = 'chatgpt' and sha256 = h) then return jsonb_build_object('status', 200, 'gravado', false, 'repetido', true, 'assunto', _vinc_ver(x.codigo, 5, 700)); end if;
      if p->>'outro_assunto' is distinct from 'true' then return jsonb_build_object('status', 200, 'gravado', false, 'parecido', true, 'aviso', 'já existe o assunto aberto ' || x.codigo || '; registre nele, ou diga que é outro assunto', 'assunto', _vinc_ver(x.codigo, 5, 700)); end if;
    end if;
    loop cod := 'ASS-' || to_char(clock_timestamp() at time zone 'America/Bahia', 'YYYYMMDD') || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 6)); exit when not exists (select 1 from assuntos where codigo = cod); end loop;
    insert into assuntos (codigo, titulo, projeto, aberto_por) values (cod, tit, lower(nullif(p->>'projeto', '')), 'chatgpt');
  elsif (select sha256 from assunto_registros where assunto = cod and ponta = 'chatgpt' order by id desc limit 1) = h then
    return jsonb_build_object('status', 200, 'gravado', false, 'repetido', true, 'assunto', _vinc_ver(cod, 5, 700));
  end if;
  select coalesce(max(id), 0) into visto from assunto_registros where assunto = cod and ponta = 'chatgpt';
  insert into assunto_registros (assunto, ponta, resumo, decisoes, pendencias, tarefas, situacao, sha256) values (cod, 'chatgpt', res, dec, pen, tar, sit, h) returning id into n;
  -- regra permanente segue o caminho de sempre: proposta pendente, que só o Renato aprova
  for t in select v from jsonb_array_elements_text(reg) v loop
    mem := mem || (public.joana_memoria_mcp('propor', jsonb_build_object('login_mcp', p->>'login_mcp', 'tipo', 'regra', 'texto', t, 'origem_ref', cod, 'escopo', coalesce((select 'projeto:' || projeto from assuntos where codigo = cod), 'global'))) || jsonb_build_object('texto', left(t, 120)));
  end loop;
  return jsonb_build_object('status', 201, 'gravado', true, 'codigo', cod, 'registro', n, 'situacao', sit, 'memoria', mem, 'tarefas', _vinc_tarefas(cod),
    'novidades_do_estudio', (select coalesce(jsonb_agg(jsonb_build_object('em', _bahia(r.em), 'protocolo', r.protocolo, 'texto', left(r.resumo, 700)) order by r.id), '[]') from (select * from assunto_registros where assunto = cod and ponta = 'estudio' and id > visto order by id desc limit 5) r));
end $$;
revoke all on function public.joana_vinculo(text, jsonb) from public, anon, authenticated; grant execute on function public.joana_vinculo(text, jsonb) to service_role;

-- o que a Joana do ChatGPT recebe ao abrir a visão geral, somado ao que já recebia
create function joana_memoria._vinc_para_chatgpt() returns text language sql stable set search_path = joana_memoria, pg_temp as $$
  select case when not _vinc_ligado() then '' else E'\n\nASSUNTOS EM ANDAMENTO, os mesmos das duas pontas. A Joana do Estúdio conduz sozinha: ela não espera você nem precisa do seu aval, e você não precisa do dela. Continue de onde o assunto parou, em qualquer ponta. Antes de emitir ordem, veja as ordens abertas do assunto: não emita outra para o mesmo trabalho.'
    || E'\nQuando o Renato decidir algo aqui ou a conversa terminar, registre o assunto na hora, sem ele pedir (como_registrar_assunto).'
    || coalesce((select string_agg(E'\n- ' || a.codigo || ' · ' || a.titulo || coalesce(' · último registro ' || (v.o->'registros'->0->>'em') || ' no ' || (v.o->'registros'->0->>'onde') || ': ' || (v.o->'registros'->0->>'resumo'), '')
        || coalesce(' · ORDENS ABERTAS: ' || w.ords, ''), '' order by a.ult desc)
        from _vinc_abertos(8) a cross join lateral (select _vinc_ver(a.codigo, 1, 350) o offset 0) v
          cross join lateral (select string_agg((o->>'codigo') || ' (' || (o->>'para') || ', ' || (o->>'estado') || ')', ', ') ords from jsonb_array_elements(v.o->'tarefas') y(tt), jsonb_array_elements(tt->'ordens_abertas') z(o)) w), E'\n- nenhum') end $$;
alter function joana_memoria._cont_para_chatgpt() rename to _cont_para_chatgpt_base;
create function joana_memoria._cont_para_chatgpt() returns text language sql stable set search_path = joana_memoria, pg_temp as $$ select joana_memoria._cont_para_chatgpt_base() || joana_memoria._vinc_para_chatgpt() $$;
do $g$ declare f record; begin for f in select p.oid::regprocedure s from pg_proc p where p.pronamespace = 'joana_memoria'::regnamespace and (p.proname like '\_vinc\_%' or p.proname = '_cont_para_chatgpt') loop execute format('revoke all on function %s from public, anon, authenticated', f.s); end loop; end $g$;

-- D4 · VINCULO/2 (parecer D3 73465df: V-1 a V-8): a Joana do Estúdio e a do ChatGPT com os mesmos assuntos (28/12/2026). LABORATÓRIO. NASCE DESLIGADO (joana_memoria.config 'vinculo').
-- Precisa de continuidade.sql, isolamento.sql e da missão (já no HML). Com a C1–C3 do D1: ela primeiro, esta depois. Só acrescenta: 2 tabelas, funções _vinc_* e a porta public.joana_vinculo.
-- Única troca: joana_memoria._cont_para_chatgpt() vira _cont_para_chatgpt_base() e uma nova, de mesmo nome, soma os assuntos. A volta desfaz o renome.
-- Nada aqui emite ordem, abre janela, aprova memória ou chama modelo. Aplicar com psql -1 -v ON_ERROR_STOP=1.
do $i$ declare h text; begin
  if to_regprocedure('public.joana_vinculo(text,jsonb)') is not null then raise exception 'PARAR: o vínculo já está instalado'; end if;
  if to_regprocedure('joana_memoria._isol_quem(jsonb)') is null or to_regprocedure('joana_memoria._cont_lex(text)') is null then raise exception 'PARAR: instale continuidade.sql e isolamento.sql antes'; end if;
  if to_regclass('joana_memoria.missoes') is null or to_regclass('joana_memoria.missao_etapas') is null or to_regclass('joana_memoria.intencoes') is null then raise exception 'PARAR: falta a missão da nativa (missoes, missao_etapas, intencoes)'; end if;
  select md5(prosrc) into h from pg_proc where oid = to_regprocedure('joana_memoria._cont_para_chatgpt()');
  if h is distinct from '72cfb694055764101c74d0628817d6ac' then raise exception 'PARAR: _cont_para_chatgpt não é a versão conferida (%)', h; end if;
end $i$;

create table joana_memoria.assuntos (codigo text primary key check (codigo ~ '^ASS-\d{8}-[0-9A-F]{6}$'), titulo text not null, projeto text, aberto_por text not null check (aberto_por in ('chatgpt', 'estudio')), em timestamptz not null default clock_timestamp());
-- o que cada ponta registrou sobre o assunto; só cresce. A situação do assunto é a do último registro. intencoes e missao: o trabalho que nasceu DESTA mensagem
create table joana_memoria.assunto_registros (id bigint generated always as identity primary key, assunto text not null references joana_memoria.assuntos(codigo), ponta text not null check (ponta in ('chatgpt', 'estudio')),
  resumo text not null, decisoes jsonb not null default '[]', pendencias jsonb not null default '[]', tarefas text[] not null default '{}', situacao text not null check (situacao in ('aberto', 'encerrado')),
  intencoes bigint[] not null default '{}', missao bigint, protocolo text, seq bigint, sha256 text not null, em timestamptz not null default clock_timestamp(), unique (protocolo, seq, assunto));
create index on joana_memoria.assunto_registros (assunto, id desc);
alter table joana_memoria.assuntos enable row level security; alter table joana_memoria.assunto_registros enable row level security;
revoke all on joana_memoria.assuntos, joana_memoria.assunto_registros from public, anon, authenticated;
create trigger assuntos_imutaveis before update or delete on joana_memoria.assuntos for each row execute function joana_memoria._so_insercao();
create trigger assunto_registros_imutaveis before update or delete on joana_memoria.assunto_registros for each row execute function joana_memoria._so_insercao();
insert into joana_memoria.config (chave, valor) values ('vinculo', 'false') on conflict (chave) do nothing;

create function joana_memoria._vinc_ligado() returns boolean language sql stable set search_path = joana_memoria, pg_temp as $$ select coalesce((select valor = 'true'::jsonb from joana_memoria.config where chave = 'vinculo'), false) $$;
-- CPF, CNPJ ou cartão, pelo formato e pelo dígito verificador: não depende de a palavra estar escrita
create function joana_memoria._vinc_documento(t text) returns boolean language plpgsql immutable set search_path = joana_memoria, pg_temp as $$
declare m text[]; d text; i int; s int; k int; ok boolean;
begin
  if t ~ '(?<!\w)\d{3}\.\d{3}\.\d{3}[-./ ]?\d{2}(?!\w)' or upper(t) ~ '(?<!\w)[0-9A-Z]{2}\.[0-9A-Z]{3}\.[0-9A-Z]{3}/[0-9A-Z]{4}-?\d{2}(?!\w)' then return true; end if;
  for m in select regexp_matches(t, '(?<![\w.-])(\d{11}|\d{9}-\d{2}|\d{3} \d{3} \d{3} \d{2}|\d{14}|\d{12}-\d{2}|[3-6]\d{12,18}|[3-6]\d{3}(?:[ -]\d{4}){3}|3\d{3}[ -]\d{6}[ -]\d{5})(?![\w-])', 'g') loop
    d := regexp_replace(m[1], '\D', '', 'g'); if d ~ '^(\d)\1*$' then continue; end if;
    if length(d) in (11, 14) then   -- dois dígitos verificadores
      ok := true;
      for k in length(d) - 1 .. length(d) loop s := 0;
        for i in 1 .. k - 1 loop s := s + substr(d, i, 1)::int * case when length(d) = 11 then k + 1 - i else 2 + (k - 1 - i) % 8 end; end loop;
        ok := ok and substr(d, k, 1)::int = case when s % 11 < 2 then 0 else 11 - s % 11 end; end loop;
      if ok then return true; end if;
    end if;
    if length(d) between 13 and 19 and d ~ '^[3-6]' then s := 0;   -- cartão: Luhn
      for i in 1 .. length(d) loop k := substr(d, length(d) + 1 - i, 1)::int * (1 + (i + 1) % 2); s := s + k / 10 + k % 10; end loop;
      if s % 10 = 0 then return true; end if;
    end if;
  end loop;
  return false;
end $$;
-- senha, documento ou chave não entram. Identificador de trabalho (UUID, hash, código de ordem, data, arquivo, ramo) pode
create function joana_memoria._vinc_sensivel(t text) returns boolean language plpgsql immutable set search_path = joana_memoria, pg_temp as $$
declare l text; m text[]; w text; comum text := '^(o|a|os|as|um|uma|de|do|da|dos|das|no|na|nos|nas|ao|em|e|ou|que|se|com|sem|para|por|pel[oa]|entre|só|so|já|ja|não|nao|sempre|nunca|muito|mais|menos|mesm[oa]|outr[oa]|nov[oa]|antig[oa]|atual|cert[oa]|errad[oa]|forte|frac[oa]|secret[oa]|pessoal|individual|única|únic[oa]|opcional|padrão|inicial|temporári[oa]|provisóri[oa]|necessári[oa]|obrigatóri[oa]|diferente|igual|válid[oa]|inválid[oa]|visível|segur[oa]|responsabilidade|tela|campo|usuário|\w{2,}[aeiu][dt][oa]s?|feit[oa]|post[oa]|abert[oa]|escrit[oa])$';
begin
  if t is null then return false; end if;
  if t ~* '\m(sk|pk|rk)[-_](?=[\w-]*[0-9A-Z])[\w-]{8,}' and t ~ '\m(sk|pk|rk)[-_](?=[A-Za-z_-]*[0-9])[\w-]{8,}|\m(sk|rk)-[\w-]{20,}' then return true; end if;
  if t ~ '\m(gh[opusr]_\w{8,}|github_pat_\w{8,}|glpat-[\w-]{8,}|xox[abeprs]-[\w-]{8,}|AKIA[0-9A-Z]{12,}|AIza[\w-]{20,}|sbp_\w{8,}|sb_(secret|publishable)_[\w-]{8,}|whsec_\w{8,}|eyJ[\w-]{8,}\.[\w-]+)' or t ~ '-----BEGIN [A-Z ]*PRIVATE KEY' or t ~ '://[^\s/:@]+:[^\s/@]+@' then return true; end if;
  if _vinc_documento(t) then return true; end if;
  -- o que é identificador de trabalho sai antes de procurar segredo sem formato
  l := regexp_replace(t, '\m(TSK|ORD|ASS|DEM|MIS)-\d{8}-[0-9A-Z]{4,8}\M', ' ', 'gi');
  -- palavra de segredo com o valor ao lado, mesmo só de letras
  for m in select regexp_matches(lower(l), '\m(?:senhas?|password|passwd|pwd|passphrase|palavra[- ]passe|pin|token|api[ _-]?key|chave (?:secreta|privada|de api|de acesso|da api))\M[^.;!?\n]{0,40}?(?:\s(?:é|eh|será|era|fica|ficou|virou|mudou para|passou a ser|passa a ser)\s+|\s*[:=]\s*)["''«“`]?([^\s"''»”`,;]+)', 'g') loop
    w := rtrim(m[1], '.!?)'); if length(w) >= 3 and w !~ comum then return true; end if; end loop;
  for m in select regexp_matches(lower(l), '\m(?:use|usar|usando|digite|coloque|com|pela|informe) (?:a )?senha ["''«“`]?([^\s"''»”`,;]+)', 'g') loop
    w := rtrim(m[1], '.!?)'); if length(w) >= 3 and w !~ comum then return true; end if; end loop;
  l := regexp_replace(l, '\m([0-9a-fA-F]{64}|[0-9a-fA-F]{40}|[0-9a-fA-F]{7,12})\M', ' ', 'g'); l := regexp_replace(l, '\m\d{1,4}[/-]\d{1,2}([/-]\d{2,4})?\M|\m\d{1,2}[h:]\d{0,2}\M', ' ', 'g');
  if lower(l) ~ '\m(senhas?|password|passwd|pwd|pin|token|api[ _-]?key|chave (secreta|privada|de api|de acesso))\M[^.;!?\n]{0,40}?(?<![\w/.-])(?=[^\s/]*\d)(?=[^\s/]*[a-zà-ú])[^\s/,;]{6,}' or lower(l) ~ '\m(senha|pin)\M( nova| atual)?( do| da)?( \w+)? ?\d{4,}\M' then return true; end if;
  -- sequência longa sem palavras dentro: letras e números misturados num pedaço só
  return exists (select 1 from regexp_split_to_table(l, '[^A-Za-z0-9+=]+') x where (length(x) >= 20 and x ~ '[A-Za-z]' and x ~ '\d') or (length(x) >= 14 and x ~ '[A-Z]' and x ~ '[a-z]' and x ~ '\d[A-Za-z]+\d'));
end $$;
create function joana_memoria._vinc_corte(t text, n int) returns text language sql immutable set search_path = joana_memoria, pg_temp as $$ select case when length(t) > n then left(t, n) || '… [cortado]' else t end $$;
create function joana_memoria._vinc_lista(j jsonb) returns jsonb language sql immutable set search_path = joana_memoria, pg_temp as $$
  select coalesce(jsonb_agg(left(btrim(x), 400) order by o) filter (where btrim(x) <> ''), '[]') from jsonb_array_elements_text(case when jsonb_typeof(j) = 'array' then j else '[]' end) with ordinality z(x, o) where o <= 10 $$;
create function joana_memoria._vinc_curta(j jsonb, n int) returns jsonb language sql immutable set search_path = joana_memoria, pg_temp as $$ select coalesce(jsonb_agg(_vinc_corte(x, n) order by o), '[]') from jsonb_array_elements_text(j) with ordinality z(x, o) $$;
create function joana_memoria._vinc_situacao(p_codigo text) returns text language sql stable set search_path = joana_memoria, pg_temp as $$ select situacao from assunto_registros where assunto = p_codigo order by id desc limit 1 $$;

-- tarefas do assunto: as declaradas pelo ChatGPT e as que nasceram da mensagem anotada NELE (nunca "todas da conversa"). As ordens são lidas AGORA na Central:
-- as abertas (é o que evita a segunda ordem) e a última de trabalho e de auditoria, com o resultado
create function joana_memoria._vinc_tarefas(p_codigo text) returns jsonb language sql stable set search_path = joana_memoria, pg_temp as $$
  with i as (select distinct on (x.tarefa) x.tarefa, x.estado, x.motivo from (select unnest(r.intencoes) id from assunto_registros r where r.assunto = p_codigo union select coalesce(e.intencao, e.intencao_historica) from assunto_registros r join missao_etapas e on e.missao = r.missao where r.assunto = p_codigo) n join intencoes x on x.id = n.id where x.tarefa is not null order by x.tarefa, x.id desc),
    t as (select unnest(tarefas) id from assunto_registros where assunto = p_codigo union select tarefa from i),
    o as (select d.id, d.tarefa, d.ordem_id, d.para, case when d.tipo = 'auditar' then 'auditoria' else 'trabalho' end que, case when d.estado = 'pendente' and d.expira_em < now() then 'vencida' else d.estado end estado, d.atualizada_em
      from pts_hml.ordens d where d.tarefa in (select id from t) and d.tipo not in ('informar', 'controle'))
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('tarefa', f.id, 'estado', f.estado, 'espera', (select left(i.motivo, 160) from i where i.tarefa = f.id and i.estado in ('registrada', 'aguardando')),
      'ordens_abertas', (select coalesce(jsonb_agg(jsonb_build_object('codigo', o.ordem_id, 'para', o.para, 'estado', o.estado) order by o.id), '[]') from o where o.tarefa = f.id and o.estado not in ('concluida', 'cancelada', 'impedida', 'recusada', 'vencida')),
      'ultimas', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('codigo', u.ordem_id, 'que', u.que, 'para', u.para, 'estado', u.estado, 'em', _bahia(coalesce(a.em, u.atualizada_em)), 'resultado', case when a.detalhe is not null and not _vinc_sensivel(a.detalhe) then _vinc_corte(regexp_replace(a.detalhe, '\s+', ' ', 'g'), 220) end)) order by u.id), '[]')
        from (select distinct on (o.que) * from o where o.tarefa = f.id order by o.que, o.id desc) u left join lateral (select y.em, y.detalhe from pts_hml.ordem_atividade y where y.ordem = u.id and y.fase in ('conclusao', 'impedimento', 'cancelada') order by y.id desc limit 1) a on u.estado in ('concluida', 'impedida', 'cancelada')))) order by f.id desc), '[]')
    from (select * from t order by id desc limit 8) t join pts_hml.tarefas f on f.id = t.id $$;
-- o assunto como cada ponta o vê. p_corte: resumo; p_item: cada decisão ou pendência; p_total: todos os registros juntos (o mais novo entra sempre; os que não couberem são contados)
create function joana_memoria._vinc_ver(p_codigo text, p_regs int, p_corte int, p_item int, p_total int) returns jsonb language sql stable set search_path = joana_memoria, pg_temp as $$
  select jsonb_build_object('codigo', a.codigo, 'titulo', a.titulo, 'projeto', a.projeto, 'aberto_por', a.aberto_por, 'situacao', _vinc_situacao(a.codigo), 'tarefas', _vinc_tarefas(a.codigo),
    'missoes', (select coalesce(jsonb_agg(jsonb_build_object('codigo', m.codigo, 'estado', m.estado, 'etapa', m.etapa_atual, 'etapas', (select count(*) from missao_etapas e where e.missao = m.id)) order by m.id), '[]') from missoes m where m.id in (select r.missao from assunto_registros r where r.assunto = a.codigo)),
    'registros', v.regs, 'mais_antigos', (select count(*) from assunto_registros where assunto = a.codigo) - jsonb_array_length(v.regs))
  from assuntos a cross join lateral (select coalesce(jsonb_agg(z.j order by z.id) filter (where z.n = 1 or z.soma <= p_total), '[]') regs
      from (select y.id, y.j, row_number() over (order by y.id desc) n, sum(length(y.j::text)) over (order by y.id desc) soma from (select r.id, jsonb_build_object('id', r.id, 'onde', case r.ponta when 'chatgpt' then 'ChatGPT' else 'Estúdio' end, 'em', _bahia(r.em), 'resumo', _vinc_corte(r.resumo, p_corte),
          'decisoes', _vinc_curta(r.decisoes, p_item), 'pendencias', _vinc_curta(r.pendencias, p_item), 'protocolo', r.protocolo) j from assunto_registros r where r.assunto = a.codigo order by r.id desc limit p_regs) y) z) v
  where a.codigo = p_codigo $$;
-- abertos, o mais recente primeiro
create function joana_memoria._vinc_abertos(p_max int) returns table (codigo text, titulo text, ult bigint) language sql stable set search_path = joana_memoria, pg_temp as $$
  select a.codigo, a.titulo, r.id from assuntos a cross join lateral (select id, situacao from assunto_registros where assunto = a.codigo order by id desc limit 1) r where r.situacao = 'aberto' order by r.id desc limit p_max $$;

-- de que assunto é a mensagem: o código citado; o título de um aberto (2 palavras e 60% delas, sem empate); ou, com p_segue, a frase curta que continua a mensagem logo antes. Na dúvida, nenhum
create function joana_memoria._vinc_do_texto(p_protocolo text, p_seq bigint, p_texto text, p_segue boolean) returns text language plpgsql stable set search_path = joana_memoria, pg_temp as $$
declare c text; m text[] := _cont_lex(p_texto); r record; n int := 0; melhor numeric := 0;
begin
  c := substring(upper(p_texto) from 'ASS-\d{8}-[0-9A-F]{6}');
  if c is not null then return (select a.codigo from assuntos a where a.codigo = c); end if;
  for r in select x.codigo, k.i, k.i::numeric / greatest(cardinality(k.l), 1) nota from _vinc_abertos(200) x cross join lateral (select l, (select count(*) from unnest(l) w where w = any (m)) i from (select _cont_lex(x.titulo) l) z) k where k.i >= 2 loop
    if r.nota < 0.6 or r.nota < melhor then continue; end if;
    if r.nota > melhor then melhor := r.nota; n := 1; c := r.codigo; else n := n + 1; end if;
  end loop;
  if n = 1 then return c; elsif n > 1 then return null; end if;
  if not p_segue or length(btrim(p_texto)) >= 80 then return null; end if;
  -- só se a mensagem logo antes era do assunto; se ela também criou trabalho, vale o assunto do trabalho
  select x.assunto into c from assunto_registros x where x.protocolo = p_protocolo and x.seq = (select max(e.seq) from estudio_joana.eventos e where e.protocolo = p_protocolo and e.autor = 'solicitante' and e.seq < p_seq) order by (x.missao is not null or x.intencoes <> '{}') desc, x.id desc limit 1;
  return c;
end $$;
-- assunto aberto de título igual ou parecido (p_min das palavras em comum) e com os mesmos números. Só para perguntar à Joana do ChatGPT se é o mesmo; no Estúdio vale _vinc_mesmo
create function joana_memoria._vinc_parecido(p_titulo text, p_min numeric) returns text language sql stable set search_path = joana_memoria, pg_temp as $$
  select a.codigo from _vinc_abertos(200) a cross join lateral (select _cont_lex(a.titulo) l, _cont_lex(p_titulo) k) z cross join lateral (select count(*)::numeric i from unnest(z.k) w where w = any (z.l)) y
    where _norm(a.titulo) = _norm(p_titulo) or (y.i >= 2 and y.i / greatest(cardinality(z.k) + cardinality(z.l) - y.i, 1) >= p_min and _cont_nums(a.titulo) = _cont_nums(p_titulo)) order by (_norm(a.titulo) = _norm(p_titulo)) desc, y.i desc, a.ult desc limit 1 $$;
-- o trabalho novo do Estúdio é o de um assunto aberto? Aqui ninguém confirma, então só com certeza: título igual, ou um contido no outro (metade das palavras ou mais e os mesmos números), no mesmo projeto e sem empate.
-- "Fretes por motorista" e "fretes por cliente" são trabalhos diferentes: cada um tem palavra que o outro não tem (D3, 28/12)
create function joana_memoria._vinc_mesmo(p_titulo text, p_projeto text) returns text language sql stable set search_path = joana_memoria, pg_temp as $$
  with c as (select x.codigo, _norm(x.titulo) = _norm(p_titulo) igual from _vinc_abertos(200) x join assuntos a on a.codigo = x.codigo cross join lateral (select _cont_lex(x.titulo) l, _cont_lex(p_titulo) k) z
      where (a.projeto is null or p_projeto is null or a.projeto = lower(p_projeto)) and (_norm(x.titulo) = _norm(p_titulo)
        or ((z.l <@ z.k or z.k <@ z.l) and least(cardinality(z.l), cardinality(z.k)) >= 2 and least(cardinality(z.l), cardinality(z.k))::numeric / greatest(cardinality(z.l), cardinality(z.k)) >= 0.5 and _cont_nums(x.titulo) = _cont_nums(p_titulo)))),
    m as (select codigo from c where igual or not exists (select 1 from c where igual))
  select min(codigo) from m having count(*) = 1 $$;
-- abrir ou encerrar só com comando claro: a mensagem inteira é o comando. Qualquer palavra que não seja do título ou de cortesia (só, depois, se, não, quando…) = não é comando
create function joana_memoria._vinc_comando(p_texto text, p_codigo text) returns text language plpgsql stable set search_path = joana_memoria, pg_temp as $$
declare m text[]; resto text;
begin
  if p_codigo is null or p_texto ~ '\?' then return null; end if;
  m := regexp_match(regexp_replace(_norm(p_texto), '\s+', ' ', 'g'), '^\s*(?:(?:joana|oi|ola|bom dia|boa tarde|boa noite|certo|ok|por favor|entao)[,.!: ]+)*(?:pode )?(?:(encerre|encerrar|feche|fechar)|reabra|reabrir|reabre)\M(?: (?:o|este|esse))?((?: assunto\M| ass-).*)$');
  if m is null then return null; end if;
  resto := regexp_replace(replace(m[2], lower(p_codigo), ' '), '^ assunto\M', ' ');
  if exists (select 1 from regexp_split_to_table(resto, '[^a-z0-9]+') w where w <> '' and w not in ('do', 'da', 'de', 'dos', 'das', 'o', 'a', 'e', 'sobre', 'por', 'favor', 'agora', 'joana', 'obrigado', 'obrigada')
      and w <> all (regexp_split_to_array((select _norm(titulo) from assuntos where codigo = p_codigo), '[^a-z0-9]+'))) then return null; end if;
  return case when m[1] is not null then 'encerrar' else 'reabrir' end;
end $$;
create function joana_memoria._vinc_novo(p_titulo text, p_projeto text, p_por text) returns text language plpgsql set search_path = joana_memoria, pg_temp as $$
declare c text; begin
  loop c := 'ASS-' || to_char(clock_timestamp() at time zone 'America/Bahia', 'YYYYMMDD') || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 6)); exit when not exists (select 1 from assuntos where codigo = c); end loop;
  insert into assuntos (codigo, titulo, projeto, aberto_por) values (c, p_titulo, p_projeto, p_por); return c; end $$;

create function public.joana_vinculo(op text, p jsonb) returns jsonb language plpgsql security definer set search_path = joana_memoria, pg_temp as $$
declare pd estudio_joana.pedidos; ev estudio_joana.eventos; re estudio_joana.eventos; cod text; tit text; res text; dec jsonb; pen jsonb; reg jsonb; tar text[]; h text; n bigint; x record; t text; sit text; cmd text; mem jsonb := '[]'; visto bigint; alvo jsonb := '{}'; cods text[]; saiu jsonb := '[]';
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
    if op = 'contexto' then
      cod := _vinc_do_texto(pd.protocolo, ev.seq, coalesce(ev.texto, ''), true); cmd := _vinc_comando(ev.texto, cod);
      return jsonb_build_object('status', 200, 'ligado', true, 'titular', true, 'atual', case when cod is not null then _vinc_ver(cod, 5, 500, 160, 5000) end,
        'comando', coalesce(cmd, case when cod is not null and _norm(ev.texto) ~ '\m(encerr|fech|reabr)\w* [^.!?\n]{0,20}\m(assunto|ass-)' then 'nao_claro' end),
        'outros', (select coalesce(jsonb_agg(_vinc_ver(a.codigo, 1, 200, 80, 600) order by a.ult desc), '[]') from _vinc_abertos(6) a where a.codigo is distinct from cod));
    end if;
    -- anotar: só o que está gravado na conversa, palavra por palavra; o modelo não escreve aqui
    select * into re from estudio_joana.eventos where protocolo = pd.protocolo and tipo = 'resposta_joana' and seq > ev.seq and dados->>'responde_a' = ev.seq::text order by seq limit 1;
    if re.seq is null then return jsonb_build_object('status', 409, 'erro', 'a mensagem ainda não tem resposta'); end if;
    perform pg_advisory_xact_lock(hashtextextended('joana_memoria.vinculo', 0));
    -- o trabalho que nasceu desta mensagem (missão, ou intenção que vira tarefa e ordem) entra no assunto DELE: o já ligado; o código citado; o de título parecido; ou um novo, aberto aqui
    for x in select m.id missao, null::bigint intencao, regexp_replace(split_part(btrim(m.objetivo), E'\n', 1), '^(sua )?miss[aã]o:?( é)?\s*', '', 'i') titulo, coalesce(to_jsonb(m)->>'projeto_alvo', m.projeto) projeto from missoes m where m.protocolo = pd.protocolo and (m.seq = ev.seq or (m.seq < ev.seq and m.em >= ev.em
          -- o "sim": a primeira mensagem dele depois da resposta à mensagem da missão. Outra, escrita antes de a missão ser gravada, não é dela
          and ev.seq = (select min(s.seq) from estudio_joana.eventos s where s.protocolo = pd.protocolo and s.autor = 'solicitante' and s.seq > (select min(q.seq) from estudio_joana.eventos q where q.protocolo = pd.protocolo and q.tipo = 'resposta_joana' and q.dados->>'responde_a' = m.seq::text))))
        union all select null, i.id, i.titulo, i.projeto from intencoes i where i.protocolo = pd.protocolo and i.finalidade <> 'missao' and ev.seq in (i.seq, i.autorizada_seq) loop
      select r.assunto into cod from assunto_registros r where r.missao = x.missao or x.intencao = any (r.intencoes) order by r.id limit 1;
      if cod is null and (select count(distinct k[1]) from regexp_matches(upper(ev.texto), 'ASS-\d{8}-[0-9A-F]{6}', 'g') k) = 1 and _norm(ev.texto) !~ '\m(sem|exceto|fora|menos|depois|antes|alem|diferente|separad\w*|outr[oa]|nao)\M[^.;!?\n]{0,40}ass-\d' then cod := _vinc_do_texto(pd.protocolo, ev.seq, ev.texto, false); end if;
      tit := btrim(regexp_replace(x.titulo, '\s+', ' ', 'g')); tit := case when length(tit) > 140 then left(tit, 139) || '…' else tit end; if _vinc_sensivel(tit) or length(tit) < 5 then tit := 'Pedido ' || pd.protocolo || ', mensagem ' || ev.seq; end if;
      cod := coalesce(cod, _vinc_mesmo(tit, x.projeto)); if cod is null then cod := _vinc_novo(tit, lower(x.projeto), 'estudio'); end if;
      alvo := jsonb_set(alvo, array[cod], jsonb_build_object('missao', coalesce(alvo #> array[cod, 'missao'], to_jsonb(x.missao)), 'intencoes', coalesce(alvo #> array[cod, 'intencoes'], '[]') || case when x.intencao is null then '[]' else to_jsonb(array[x.intencao]) end));
    end loop;
    cod := _vinc_do_texto(pd.protocolo, ev.seq, coalesce(ev.texto, ''), alvo = '{}');   -- a frase curta que criou trabalho novo não é continuação do assunto anterior
    select array_agg(k) into cods from (select jsonb_object_keys(alvo) k union select cod where cod is not null) z;
    if cods is null then return jsonb_build_object('status', 200, 'assunto', null); end if;
    foreach cod in array cods loop
      if _vinc_sensivel(ev.texto) then
        if not alvo ? cod then saiu := saiu || jsonb_build_object('assunto', cod, 'motivo', 'dado_sensivel'); continue; end if;
        res := 'Pedido do Renato no Estúdio, mensagem ' || ev.seq || ' da conversa ' || pd.protocolo || ' (texto não copiado: parece haver dado sensível).';
      else res := 'Renato: «' || _vinc_corte(regexp_replace(ev.texto, '\s+', ' ', 'g'), 500) || '»' || case when _vinc_sensivel(re.texto) then '' else ' Joana: «' || _vinc_corte(regexp_replace(re.texto, '\s+', ' ', 'g'), 400) || '»' end; end if;
      cmd := _vinc_comando(ev.texto, cod); sit := case when alvo ? cod or cmd = 'reabrir' then 'aberto' when cmd = 'encerrar' then 'encerrado' else coalesce(_vinc_situacao(cod), 'aberto') end;   -- perguntar ou citar não muda a situação
      n := null; insert into assunto_registros (assunto, ponta, resumo, situacao, protocolo, seq, sha256, missao, intencoes) values (cod, 'estudio', res, sit, pd.protocolo, ev.seq, _sha(res), (alvo #>> array[cod, 'missao'])::bigint,
        coalesce((select array_agg(v::bigint) from jsonb_array_elements_text(alvo #> array[cod, 'intencoes']) v), '{}')) on conflict (protocolo, seq, assunto) do nothing returning id into n;
      saiu := saiu || jsonb_build_object('assunto', cod, 'repetida', n is null, 'situacao', _vinc_situacao(cod), 'trabalho', alvo ? cod);
    end loop;
    select v into mem from jsonb_array_elements(saiu) v order by (v->>'trabalho' = 'true') desc nulls last limit 1;
    return jsonb_build_object('status', case when exists (select 1 from jsonb_array_elements(saiu) v where v->>'repetida' = 'false') then 201 else 200 end, 'anotados', saiu) || mem;
  end if;

  -- ---------- ChatGPT: o login MCP ativo de papel joana ----------
  if op not in ('registrar', 'ler') then return jsonb_build_object('status', 400, 'erro', 'operação: registrar, ler, contexto ou anotar'); end if;
  if not exists (select 1 from public.mcp_acessos a where a.user_id::text = p->>'login_mcp' and a.ativo and a.papel = 'joana') then return jsonb_build_object('status', 403, 'erro', 'só o login MCP ativo de papel joana'); end if;
  if not _vinc_ligado() then return jsonb_build_object('status', 503, 'erro', 'o vínculo de assuntos está desligado; nada foi registrado'); end if;
  cod := upper(nullif(btrim(p->>'codigo'), ''));
  if cod is not null and not exists (select 1 from assuntos where codigo = cod) then return jsonb_build_object('status', 404, 'erro', 'assunto inexistente'); end if;
  if op = 'ler' then
    if cod is not null then return jsonb_build_object('status', 200, 'assunto', _vinc_ver(cod, 20, 2000, 400, 24000)); end if;
    return jsonb_build_object('status', 200, 'abertos', (select coalesce(jsonb_agg(_vinc_ver(a.codigo, 2, 400, 200, 1500) order by a.ult desc), '[]') from _vinc_abertos(20) a));
  end if;

  tit := btrim(regexp_replace(coalesce(p->>'titulo', ''), '\s+', ' ', 'g')); res := btrim(coalesce(p->>'resumo', '')); dec := _vinc_lista(p->'decisoes'); pen := _vinc_lista(p->'pendencias'); reg := _vinc_lista(p->'regras');
  if cod is null and length(tit) not between 5 and 160 then return jsonb_build_object('status', 422, 'erro', 'título de 5 a 160 caracteres, ou o código do assunto'); end if;
  if length(res) not between 10 and 2000 then return jsonb_build_object('status', 422, 'erro', 'resumo de 10 a 2000 caracteres'); end if;
  if _vinc_sensivel(concat_ws(E'\n', tit, res, dec::text, pen::text, reg::text)) then return jsonb_build_object('status', 422, 'erro', 'parece haver senha, documento ou chave no texto; nada foi registrado'); end if;
  if nullif(p->>'projeto', '') is not null and not exists (select 1 from public.projetos where lower(id) = lower(p->>'projeto')) then return jsonb_build_object('status', 422, 'erro', 'projeto desconhecido'); end if;
  select coalesce(array_agg(distinct upper(v)), '{}') into tar from jsonb_array_elements_text(case when jsonb_typeof(p->'tarefas') = 'array' then p->'tarefas' else '[]' end) v;
  select string_agg(v, ', ') into t from unnest(tar) v where not exists (select 1 from pts_hml.tarefas where id = v);
  if t is not null or cardinality(tar) > 8 then return jsonb_build_object('status', 422, 'erro', coalesce('tarefa inexistente no Maestro: ' || t, 'no máximo 8 tarefas')); end if;

  h := _sha(concat_ws('|', res, dec::text, pen::text, reg::text, tar::text, p->>'encerrar' = 'true', p->>'reabrir' = 'true'));   -- com as regras: regra nova num registro de resto igual não se perde
  perform pg_advisory_xact_lock(hashtextextended('joana_memoria.vinculo', 0));   -- duas chamadas ao mesmo tempo não abrem o mesmo assunto
  if cod is null then
    -- mesmo assunto já aberto: resposta perdida devolve o mesmo resultado; texto novo pede o código, em vez de abrir um segundo
    select _vinc_parecido(tit, 0.6) codigo into x;
    if x.codigo is not null then
      if exists (select 1 from assunto_registros where assunto = x.codigo and ponta = 'chatgpt' and sha256 = h) then return jsonb_build_object('status', 200, 'gravado', false, 'repetido', true, 'assunto', _vinc_ver(x.codigo, 5, 700, 400, 6000)); end if;
      if p->>'outro_assunto' is distinct from 'true' then return jsonb_build_object('status', 200, 'gravado', false, 'parecido', true, 'aviso', 'já existe o assunto aberto ' || x.codigo || '; registre nele, ou diga que é outro assunto', 'assunto', _vinc_ver(x.codigo, 5, 700, 400, 6000)); end if;
    end if;
    cod := _vinc_novo(tit, lower(nullif(p->>'projeto', '')), 'chatgpt');
  elsif (select sha256 from assunto_registros where assunto = cod and ponta = 'chatgpt' order by id desc limit 1) = h then
    return jsonb_build_object('status', 200, 'gravado', false, 'repetido', true, 'assunto', _vinc_ver(cod, 5, 700, 400, 6000));
  end if;
  sit := case when p->>'encerrar' = 'true' then 'encerrado' when p->>'reabrir' = 'true' then 'aberto' else coalesce(_vinc_situacao(cod), 'aberto') end;   -- registrar num encerrado não o reabre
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
        || coalesce(' · ORDENS ABERTAS: ' || w.ords, '') || coalesce(' · ÚLTIMO RESULTADO: ' || u.fim, ''), '' order by a.ult desc)
        from _vinc_abertos(8) a cross join lateral (select _vinc_ver(a.codigo, 1, 350, 1, 1) o offset 0) v
          cross join lateral (select string_agg((o->>'codigo') || ' (' || (o->>'para') || ', ' || (o->>'estado') || ')', ', ') ords from jsonb_array_elements(v.o->'tarefas') y(tt), jsonb_array_elements(tt->'ordens_abertas') z(o)) w
          left join lateral (select (o->>'codigo') || ' (' || (o->>'para') || ', ' || (o->>'estado') || coalesce(', ' || (o->>'em'), '') || ')' || coalesce(': ' || (o->>'resultado'), '') fim from jsonb_array_elements(v.o->'tarefas') y(tt), jsonb_array_elements(tt->'ultimas') z(o) where o->>'estado' in ('concluida', 'impedida', 'cancelada', 'recusada', 'vencida') order by tt->>'tarefa' desc, o->>'que' limit 1) u on true), E'\n- nenhum') end $$;
alter function joana_memoria._cont_para_chatgpt() rename to _cont_para_chatgpt_base;
create function joana_memoria._cont_para_chatgpt() returns text language sql stable set search_path = joana_memoria, pg_temp as $$ select joana_memoria._cont_para_chatgpt_base() || joana_memoria._vinc_para_chatgpt() $$;
do $g$ declare f record; begin for f in select p.oid::regprocedure s from pg_proc p where p.pronamespace = 'joana_memoria'::regnamespace and (p.proname like '\_vinc\_%' or p.proname = '_cont_para_chatgpt') loop execute format('revoke all on function %s from public, anon, authenticated', f.s); end loop; end $g$;

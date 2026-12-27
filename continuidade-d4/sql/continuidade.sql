-- D4 · continuidade da Joana nativa com a memória única (27/12/2026). HML e laboratório. NASCE DESLIGADA (joana_memoria.config 'continuidade').
-- Só acrescenta: 1 tabela, funções próprias e 1 porta. A única função alterada é public.joana_memoria_mcp (porta do ChatGPT), conferida pelo MD5 e guardada inteira para a volta.
-- Não toca em encaminhar, retorno, vetos, janelas, trava, contexto nem em nenhum objeto da correção de autonomia do D1.
-- Aplicar com ON_ERROR_STOP numa transação só (psql -1). Ligar: sql/ligar.sql · Desligar: sql/desligar.sql · Volta: sql/continuidade_volta.sql
do $i$ declare h text; begin
  if to_regprocedure('public.joana_continuidade(text,jsonb)') is not null then raise exception 'PARAR: a continuidade já está instalada'; end if;
  select md5(prosrc) into h from pg_proc where oid = to_regprocedure('public.joana_memoria_mcp(text,jsonb)');
  if h is distinct from '7b056b7c997cca18126b3c6f76ac728a' then raise exception 'PARAR: joana_memoria_mcp não é a versão conferida (%)', h; end if;
  if to_regprocedure('public.joana_memoria_busca(text,jsonb)') is null then raise exception 'PARAR: falta a busca de longo prazo (v1.8.1)'; end if;
end $i$;

-- o que foi captado de cada mensagem do titular: prova de origem e garantia de uma captura só por mensagem, mesmo com reentrega
create table joana_memoria.capturas (
  protocolo text not null, seq bigint not null, n int not null, tipo text not null, escopo text not null, texto text not null, trecho text not null, via text not null check (via in ('modelo', 'frase')),
  situacao text not null check (situacao in ('proposta', 'ja_vale', 'ja_pendente')), item bigint not null references joana_memoria.itens(id), relacionada bigint references joana_memoria.itens(id),
  em timestamptz not null default clock_timestamp(), primary key (protocolo, seq, n));
alter table joana_memoria.capturas enable row level security;
revoke all on joana_memoria.capturas from public, anon, authenticated;
create trigger capturas_imutaveis before update or delete on joana_memoria.capturas for each row execute function joana_memoria._so_insercao();
create table joana_memoria.continuidade_original (nome text primary key, definicao text not null, md5 text not null);
alter table joana_memoria.continuidade_original enable row level security;
revoke all on joana_memoria.continuidade_original from public, anon, authenticated;
insert into joana_memoria.config (chave, valor) values ('continuidade', 'false') on conflict (chave) do nothing;

create function joana_memoria._cont_ligada() returns boolean language sql stable set search_path = joana_memoria, pg_temp as $$ select coalesce((select valor = 'true'::jsonb from joana_memoria.config where chave = 'continuidade'), false) $$;
-- só o texto da memória, sem a citação e a nota que a captura acrescenta
create function joana_memoria._cont_puro(t text) returns text language sql immutable set search_path = joana_memoria, pg_temp as $$ select btrim(regexp_replace(coalesce(t, ''), '\s+— Renato: «.*$', '', 's')) $$;
-- palavras que carregam sentido (radicais em português), sem as de apoio
create function joana_memoria._cont_lex(t text) returns text[] language sql stable set search_path = joana_memoria, pg_catalog, pg_temp as $$
  select coalesce(array_agg(l order by l), '{}') from unnest(tsvector_to_array(to_tsvector('portuguese', joana_memoria._norm(joana_memoria._cont_puro(t))))) l
   where l <> all (tsvector_to_array(to_tsvector('portuguese', 'joana renato agora hoje partir diante frente sempre decidi decidiu decidido decisao definiu definido definir determina determinou quero quer prefiro prefere preferencia regra fica ficar combinado lembre guarde anote ser usar deve devem'))) $$;
create function joana_memoria._cont_nega(t text) returns boolean language sql stable set search_path = joana_memoria, pg_temp as $$ select joana_memoria._norm(joana_memoria._cont_puro(t)) ~ '\m(nao|nunca|jamais|nem|sem|proibid[oa]|exceto|menos)\M' $$;
create function joana_memoria._cont_nums(t text) returns text[] language sql immutable set search_path = joana_memoria, pg_temp as $$ select coalesce(array_agg(distinct m[1]), '{}') from regexp_matches(joana_memoria._cont_puro(t), '(\d+(?:[.,]\d+)?)', 'g') m $$;

-- a mais próxima entre as ativas e pendentes. igual = nada de novo, nem palavra, nem número, nem negação; na dúvida NÃO é igual (uma mudança de decisão nunca é descartada)
create function joana_memoria._cont_parecida(p_texto text) returns table (id bigint, situacao text, igual boolean) language sql stable set search_path = joana_memoria, pg_temp as $$
  with n as (select joana_memoria._cont_lex(p_texto) l, joana_memoria._cont_nega(p_texto) g, joana_memoria._cont_nums(p_texto) d),
  c as (select s.id, s.situacao, s.texto, joana_memoria._cont_lex(s.texto) l from joana_memoria.estado s where s.situacao in ('ativa', 'pendente')),
  m as (select c.id, c.situacao, c.texto, c.l, n.l nl, n.g, n.d, (select count(*) from unnest(n.l) x where x = any (c.l))::numeric i from c, n)
  select m.id, m.situacao,
      (cardinality(m.nl) >= 2 and m.i = cardinality(m.nl) and m.i / greatest(cardinality(m.l), 1) >= 0.8 and m.g = joana_memoria._cont_nega(m.texto) and m.d <@ joana_memoria._cont_nums(m.texto))
      or joana_memoria._norm(joana_memoria._cont_puro(m.texto)) = joana_memoria._norm(joana_memoria._cont_puro(p_texto)) as igual
    from m where m.i >= 2 and m.i / greatest(cardinality(m.nl), 1) >= 0.5 and m.i / greatest(cardinality(m.nl) + cardinality(m.l) - m.i, 1) >= 0.3
      or joana_memoria._norm(joana_memoria._cont_puro(m.texto)) = joana_memoria._norm(joana_memoria._cont_puro(p_texto))
   order by 3 desc, (m.situacao = 'ativa') desc, m.i / greatest(cardinality(m.nl) + cardinality(m.l) - m.i, 1) desc, m.id desc limit 1 $$;

-- as últimas conversas do titular no Estúdio, fora a atual. A fala dele vem mais inteira que a da Joana, que é só histórico
create function joana_memoria._cont_conversas(p_menos text, p_conversas int, p_falas int) returns jsonb language sql stable set search_path = joana_memoria, pg_temp as $$
  with t as (select valor #>> '{}' u from joana_memoria.config where chave = 'renato_uid'),
  p as (select pd.protocolo, pd.projeto, max(e.seq) ult from estudio_joana.pedidos pd join t on pd.solicitante::text = t.u join estudio_joana.eventos e on e.protocolo = pd.protocolo and e.autor = 'solicitante'
         where pd.protocolo is distinct from p_menos group by 1, 2 order by 3 desc limit p_conversas)
  select coalesce(jsonb_agg(jsonb_build_object('protocolo', p.protocolo, 'projeto', p.projeto, 'falas', (select coalesce(jsonb_agg(jsonb_build_object('quem', case when f.autor = 'joana' then 'Joana' else 'Renato' end,
      'em', joana_memoria._bahia(f.em), 'texto', left(regexp_replace(f.texto, '\s+', ' ', 'g'), case when f.autor = 'joana' then 220 else 420 end)) order by f.seq), '[]')
      from (select * from estudio_joana.eventos e where e.protocolo = p.protocolo and e.tipo in ('pedido', 'mensagem_solicitante', 'correcao_solicitada', 'resposta_joana') and coalesce(e.texto, '') <> '' order by e.seq desc limit p_falas) f)) order by p.ult desc), '[]') from p $$;

-- o que a Joana do ChatGPT registrou por último (demandas dela e acompanhamentos): é por aqui que a conversa de lá chega ao Estúdio
create function joana_memoria._cont_chatgpt() returns jsonb language sql stable set search_path = joana_memoria, pg_temp as $$
  select coalesce(jsonb_agg(x order by x.em desc), '[]') from (
    (select 'demanda #' || d.id ref, d.projeto, d.criado_em em, joana_memoria._bahia(d.criado_em) data, left(regexp_replace(coalesce(d.titulo, '') || ': ' || coalesce(d.descricao, ''), '\s+', ' ', 'g'), 600) texto
       from public.demandas d where d.origem = 'joana' and d.criado_em > now() - interval '14 days' order by d.id desc limit 4)
    union all
    (select 'demanda #' || e.demanda, d.projeto, e.quando, joana_memoria._bahia(e.quando), left(regexp_replace(e.texto, '\s+', ' ', 'g'), 300)
       from public.demanda_eventos e join public.demandas d on d.id = e.demanda where e.por = 'joana' and e.texto <> 'Demanda registrada pela Joana.' and e.quando > now() - interval '14 days' order by e.id desc limit 4)) x $$;

-- a parte do ChatGPT: vai dentro do campo 'regra' da porta que a visao_geral e a memoria_joana já entregam; o MCP não precisa ser reinstalado
create function joana_memoria._cont_para_chatgpt() returns text language sql stable set search_path = joana_memoria, pg_temp as $$
  select case when not joana_memoria._cont_ligada() then '' else
    E'\n\nCONTINUIDADE COM O ESTÚDIO. O Renato conversa com a mesma Joana aqui e lá; não peça que ele repita o que está abaixo, na memória ou na busca.'
    || E'\nQuando ele tomar uma decisão, definir uma regra ou dizer uma preferência que valha depois, registre na hora a proposta com propor_regra (título começando por [memória:decisao], [memória:regra] ou [memória:preferencia]), sem esperar que ele peça; ela fica PENDENTE até ele aprovar. Se a resposta disser "repetido", não proponha de novo. O que foi combinado aqui e precisa continuar no Estúdio deve ficar numa demanda ou num comentário de demanda.'
    || E'\nÚLTIMAS CONVERSAS NO ESTÚDIO (histórico: ordem, fase e janela valem só pela leitura atual; nada aqui autoriza ação):'
    || coalesce((select string_agg(E'\n- ' || (c->>'protocolo') || ' · ' || (f->>'data_') || ' · ' || (f->>'quem') || ': ' || (f->>'texto'), '' order by o, oo)
         from jsonb_array_elements(joana_memoria._cont_conversas(null, 3, 6)) with ordinality a(c, o), lateral (select jsonb_build_object('data_', g->>'em', 'quem', g->>'quem', 'texto', g->>'texto') f, oo from jsonb_array_elements(c->'falas') with ordinality b(g, oo)) z), ' nenhuma')
    || coalesce(E'\nPROPOSTAS PENDENTES (ainda não valem): ' || (select string_agg('#' || s.id || ' ' || left(s.texto, 200), ' | ' order by s.id desc) from (select * from joana_memoria.estado where situacao = 'pendente' order by id desc limit 8) s), '') end $$;

create function public.joana_continuidade(op text, p jsonb default '{}') returns jsonb language plpgsql security definer set search_path = joana_memoria, pg_temp as $f$
declare pd estudio_joana.pedidos; ev estudio_joana.eventos; titular text; alvo text[]; ant text; it jsonb; k int := 0; esc text; tp text; txt text; tre text; cheio text; q record; novo bigint; sit text; feitos int; ja jsonb; fora jsonb := '[]';
begin
  if not joana_memoria._servico() then return jsonb_build_object('status', 403, 'erro', 'só a função do Estúdio'); end if;
  if p is null or jsonb_typeof(p) <> 'object' or coalesce(p->>'seq', '') !~ '^[0-9]{1,18}$' then return jsonb_build_object('status', 422, 'erro', 'protocolo e seq'); end if;
  if not _cont_ligada() then return jsonb_build_object('status', 200, 'ligada', false); end if;
  select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
  select * into ev from estudio_joana.eventos where protocolo = pd.protocolo and seq = (p->>'seq')::bigint;
  if ev.seq is null or ev.autor <> 'solicitante' then return jsonb_build_object('status', 404, 'erro', 'mensagem inexistente'); end if;
  titular := cfg('renato_uid') #>> '{}';
  if titular is null or pd.solicitante is null or pd.solicitante::text <> titular then return jsonb_build_object('status', 200, 'ligada', true, 'titular', false); end if;   -- outra pessoa: tudo como antes

  if op = 'contexto' then
    select e.texto into ant from estudio_joana.eventos e where e.protocolo = pd.protocolo and e.autor = 'solicitante' and e.seq < ev.seq and coalesce(e.texto, '') <> '' order by e.seq desc limit 1;
    alvo := _cont_lex(ev.texto || case when length(ev.texto) < 80 then ' ' || coalesce(ant, '') else '' end);
    return jsonb_build_object('status', 200, 'ligada', true, 'titular', true, 'anterior', left(ant, 300),
      'projetos', (select coalesce(jsonb_agg(distinct x), '[]') from (select lower(id) x from public.projetos union select substr(escopo, 9) from estado where escopo like 'projeto:%' union select lower(projeto) from public.demandas where projeto is not null) z where x ~ '^[a-z0-9_-]{1,40}$'),
      -- o contexto da nativa já traz global + projeto do pedido; aqui vêm os outros projetos, primeiro o que combina com o assunto, depois regra, decisão e preferência
      'memoria', (select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'escopo', y.escopo, 'tipo', y.tipo, 'texto', y.t) order by y.nota desc, y.id desc), '[]') from (
          select x.*, sum(length(x.t) + 40) over (order by x.nota desc, x.id desc) soma from (
            select s.id, s.escopo, s.tipo, left(s.texto, 700) t, 3 * (select count(*) from unnest(alvo) a where a = any (w.lx)) + case when s.tipo in ('regra', 'decisao', 'preferencia') then 2 else 0 end + 1.0 * exp(-extract(epoch from now() - s.em) / 864000) nota
              from estado s cross join lateral (select _cont_lex(s.texto) lx offset 0) w where s.situacao = 'ativa' and s.escopo not in ('global', 'projeto:' || pd.projeto, 'demanda:' || pd.protocolo)) x) y where y.soma <= 6000),
      'pendentes', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'escopo', s.escopo, 'tipo', s.tipo, 'texto', left(s.texto, 300), 'data', _bahia(s.em)) order by s.id desc), '[]') from (select * from estado where situacao = 'pendente' and escopo not in ('global', 'projeto:' || pd.projeto, 'demanda:' || pd.protocolo) order by id desc limit 6) s),
      'conversas', _cont_conversas(pd.protocolo, 3, 6), 'chatgpt', _cont_chatgpt());

  elsif op = 'registrar' then
    if jsonb_typeof(p->'itens') is distinct from 'array' then return jsonb_build_object('status', 422, 'erro', 'itens'); end if;
    perform pg_advisory_xact_lock(hashtextextended('joana_memoria.propor', 0));   -- a mesma trava da porta do ChatGPT: as duas pontas não criam a mesma proposta ao mesmo tempo
    select jsonb_agg(jsonb_build_object('situacao', c.situacao, 'item', c.item, 'relacionada', c.relacionada, 'texto', c.texto) order by c.n) into ja from capturas c where c.protocolo = pd.protocolo and c.seq = ev.seq;
    if ja is not null then return jsonb_build_object('status', 200, 'repetida', true, 'itens', ja); end if;   -- reentrega da mesma mensagem: o mesmo resultado
    select count(*) into feitos from itens where proposto_por = 'joana' and origem = 'conversa' and em > now() - interval '1 hour'; ja := '[]';
    for it in select x from jsonb_array_elements(p->'itens') x limit 3 loop
      txt := btrim(regexp_replace(coalesce(it->>'texto', ''), '\s+', ' ', 'g')); tre := btrim(regexp_replace(coalesce(it->>'trecho', ''), '\s+', ' ', 'g')); tp := it->>'tipo'; esc := it->>'escopo';
      -- a prova é a frase do próprio titular, nesta mensagem; número que ele não disse não entra
      if length(tre) < 8 or length(tre) > 600 or position(_norm(tre) in _norm(regexp_replace(ev.texto, '\s+', ' ', 'g'))) = 0 then fora := fora || jsonb_build_object('motivo', 'sem_prova', 'texto', left(txt, 80)); continue; end if;
      if length(txt) not between 8 and 600 or not _cont_nums(txt) <@ (select _cont_nums(string_agg(e.texto, ' ')) from (select texto from estudio_joana.eventos where protocolo = pd.protocolo and seq <= ev.seq and texto is not null order by seq desc limit 6) e) then txt := tre; end if;
      if _norm(tre || ' ' || txt) ~ '\m(senha|token|api.?key|chave secreta|cpf|cartao)\M.*\d' or tre ~ '\m[A-Za-z0-9_-]{32,}\M' then fora := fora || jsonb_build_object('motivo', 'dado_sensivel'); continue; end if;
      if tp is null or tp not in ('regra', 'decisao', 'preferencia', 'contexto', 'fato') then tp := 'decisao'; end if;
      if esc is null or not (esc = 'global' or (esc like 'projeto:%' and exists (select 1 from public.projetos where lower(id) = substr(esc, 9)))) then esc := 'projeto:' || lower(pd.projeto); end if;
      select * into q from _cont_parecida(txt);
      if found and q.igual then novo := q.id; sit := case q.situacao when 'ativa' then 'ja_vale' else 'ja_pendente' end;
      elsif feitos >= 30 then fora := fora || jsonb_build_object('motivo', 'limite_hora'); continue;
      else
        cheio := txt || case when _norm(txt) <> _norm(tre) then ' — Renato: «' || tre || '»' else '' end || case when q.id is not null then case when _norm(txt) <> _norm(tre) then '' else ' — Renato: «' || tre || '»' end || ' (relacionada à memória #' || q.id || '; confira se substitui)' else '' end;
        insert into itens (escopo, tipo, texto, origem, origem_ref, proposto_por, sha256) values (esc, tp, cheio, 'conversa', pd.protocolo || '#' || ev.seq, 'joana', _sha(esc || '|' || tp || '|' || cheio)) returning id into novo; sit := 'proposta'; feitos := feitos + 1;
      end if;
      if exists (select 1 from capturas c where c.protocolo = pd.protocolo and c.seq = ev.seq and c.item = novo) then continue; end if;   -- o modelo repetiu o mesmo item
      k := k + 1; insert into capturas values (pd.protocolo, ev.seq, k, tp, esc, txt, tre, case when it->>'via' = 'frase' then 'frase' else 'modelo' end, sit, novo, case when sit = 'proposta' then q.id end);
      ja := ja || jsonb_build_object('situacao', sit, 'item', novo, 'relacionada', case when sit = 'proposta' then q.id end, 'texto', txt);
    end loop;
    return jsonb_build_object('status', 201, 'itens', ja, 'fora', fora);
  end if;
  return jsonb_build_object('status', 400, 'erro', 'operação: contexto ou registrar');
end $f$;

do $r$ declare f record; begin
  for f in select p.oid::regprocedure s from pg_proc p join pg_namespace n on n.oid = p.pronamespace where (n.nspname = 'joana_memoria' and p.proname like '\_cont\_%') or (n.nspname = 'public' and p.proname = 'joana_continuidade') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.s); end loop;
  grant execute on function public.joana_continuidade(text, jsonb) to service_role;
end $r$;

-- porta do ChatGPT: a leitura leva a conversa do Estúdio e a proposta igual em sentido não é criada de novo. Desligada, responde como antes
do $m$ declare d text; a1 text := $a$'regra', 'Memória única do Solutions: o que está aqui vale nas duas pontas (ChatGPT e Estúdio). Só o Renato aprova.')$a$; a2 text := $a$      return jsonb_build_object('status', 200, 'repetido', true, 'erro', 'o mesmo item já existe (ativo, pendente ou decidido)'); end if;$a$; a3 text;
begin
  d := pg_get_functiondef('public.joana_memoria_mcp(text,jsonb)'::regprocedure);
  insert into joana_memoria.continuidade_original values ('public.joana_memoria_mcp(text,jsonb)', d, '7b056b7c997cca18126b3c6f76ac728a');
  a3 := a2 || $n$
    if joana_memoria._cont_ligada() then   -- D4 · continuidade: mesma ideia com outras palavras também é repetição
      perform pg_advisory_xact_lock(hashtextextended('joana_memoria.propor', 0));
      select s.id into n from joana_memoria._cont_parecida(txt) s where s.igual;
      if n is not null then return jsonb_build_object('status', 200, 'repetido', true, 'item', n, 'erro', 'a memória #' || n || ' já diz isso (ativa ou pendente)'); end if;
    end if;$n$;
  if (length(d) - length(replace(d, a1, ''))) <> length(a1) or (length(d) - length(replace(d, a2, ''))) <> length(a2) then raise exception 'PARAR: trecho esperado não encontrado em joana_memoria_mcp'; end if;
  d := replace(d, a1, left(a1, -1) || ' || joana_memoria._cont_para_chatgpt())'); d := replace(d, a2, a3); execute d;
end $m$;

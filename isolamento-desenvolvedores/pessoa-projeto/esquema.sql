-- PESSOA-PROJETO/1 — isolamento por pessoa e por projeto (DEV102, entrega 5, D7).
-- Alinhado à Demanda 20 do D8 (@0ccaff0, PLANO-ESTUDIO-INTEGRAL.md §5 e D-1): pessoas, projeto_membros(pessoa, projeto, papel),
-- RLS em todo dado de projeto, arquivos com prefixo projeto/<id>/, conversas por (projeto, pessoa), histórico com cadeia de hash.
-- A matriz de ações é a PODE do protótipo (estudio-integral/prototipo/fluxo-core.js), com "gerir_membros" a mais (só dono).
--
-- PROPOSTA. NÃO foi aplicado no HML, em produção nem em projeto Supabase nenhum. Só roda no laboratório PG16 local
-- (laboratorio-pg.mjs), num cluster descartável. Aplicar é decisão do Renato.
--
-- Identidade: estudio.atual() lê request.jwt.claims (o que o Supabase/PostgREST entrega ao banco) e exige papel
-- authenticated, exp no futuro e pessoa ativa. Agente (D1 a D8) também é pessoa, do tipo "agente", com participação
-- própria por projeto: nenhum agente herda o alcance de outro.

create schema if not exists estudio;
revoke all on schema estudio from public;

create table estudio.pessoas (
  id           text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,40}$'),
  nome         text not null,
  tipo         text not null check (tipo in ('dono', 'funcionario', 'agente')),
  auth_uid     uuid unique,                    -- um usuário do Supabase Auth por pessoa; nunca compartilhado
  ativo        boolean not null default true,
  desligado_em timestamptz
);

create table estudio.projetos (
  id          text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,40}$'),
  nome        text not null,
  repositorio text unique,                     -- um repositório por projeto (o agente grava só nos ramos dele)
  ativo       boolean not null default true
);

create table estudio.papeis_acoes (
  papel text not null check (papel in ('dono', 'coordenacao', 'desenvolvimento', 'teste', 'leitura')),
  acao  text not null,
  primary key (papel, acao)
);
insert into estudio.papeis_acoes (papel, acao)
select p, a from (values
  ('ver',            array['dono','coordenacao','desenvolvimento','teste','leitura']),
  ('conversar',      array['dono','coordenacao','desenvolvimento','teste']),
  ('criar_demanda',  array['dono','coordenacao','desenvolvimento']),
  ('enviar_demanda', array['dono','coordenacao','desenvolvimento']),
  ('preparar_ordem', array['dono','coordenacao']),
  ('emitir_ordem',   array['dono']),
  ('pedir_correcao', array['dono','coordenacao','desenvolvimento','teste']),
  ('testar',         array['dono','coordenacao','desenvolvimento','teste']),
  ('aprovar',        array['dono']),
  ('cancelar',       array['dono','coordenacao']),
  ('ver_custos',     array['dono','coordenacao']),
  ('gerir_membros',  array['dono'])
) as m(a, ps), unnest(ps) as p;

create table estudio.projeto_membros (
  pessoa        text not null references estudio.pessoas,
  projeto       text not null references estudio.projetos,
  papel         text not null check (papel in ('dono', 'coordenacao', 'desenvolvimento', 'teste', 'leitura')),
  concedido_por text not null references estudio.pessoas,
  concedido_em  timestamptz not null default now(),
  expira_em     timestamptz,                    -- participação com prazo (funcionário temporário, agente por janela)
  primary key (pessoa, projeto)
);

create table estudio.demandas (
  id        bigint generated always as identity primary key,
  projeto   text not null references estudio.projetos,
  autor     text not null references estudio.pessoas,
  titulo    text not null,
  estado    text not null default 'rascunho',
  criado_em timestamptz not null default now()
);

create table estudio.mensagens (               -- conversa por (projeto, pessoa); só a compartilhada é do projeto
  id           bigint generated always as identity primary key,
  projeto      text not null references estudio.projetos,
  pessoa       text not null references estudio.pessoas,
  texto        text not null,
  compartilhada boolean not null default false,
  em           timestamptz not null default now()
);

create table estudio.arquivos (                -- espelho do storage: caminho sempre projeto/<id>/...
  id      bigint generated always as identity primary key,
  projeto text not null references estudio.projetos,
  caminho text not null,
  por     text not null references estudio.pessoas,
  constraint arquivos_prefixo check (caminho like 'projeto/' || projeto || '/%' and caminho !~ '(^|/)\.\.(/|$)')
);

create table estudio.aprovacoes (
  id         bigint generated always as identity primary key,
  demanda    bigint not null references estudio.demandas,
  projeto    text not null references estudio.projetos,
  commit_sha text not null check (commit_sha ~ '^[0-9a-f]{40}$'),
  por        text not null references estudio.pessoas,
  em         timestamptz not null default now(),
  unique (demanda, commit_sha)
);

create table estudio.auditoria (               -- só cresce; cada linha encadeia a anterior
  seq      bigint generated always as identity primary key,
  em       timestamptz not null default clock_timestamp(),
  pessoa   text,
  acao     text not null,
  projeto  text,
  alvo     text not null,
  anterior text not null,
  hash     text not null
);

-- ---------- identidade e permissão ----------
create or replace function estudio.atual() returns text
language sql stable security definer set search_path = '' as $$
  with c as (select nullif(current_setting('request.jwt.claims', true), '')::jsonb as j)
  select p.id from estudio.pessoas p, c
  where c.j is not null
    and c.j->>'role' = 'authenticated'
    and (c.j->>'exp') ~ '^[0-9]+$' and to_timestamp((c.j->>'exp')::bigint) > now()
    and p.ativo
    and p.auth_uid::text = c.j->>'sub'
$$;

create or replace function estudio.pode(p_projeto text, p_acao text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from estudio.projeto_membros m
      join estudio.papeis_acoes a on a.papel = m.papel
      join estudio.projetos pr on pr.id = m.projeto
    where m.pessoa = estudio.atual() and m.projeto = p_projeto and a.acao = p_acao
      and pr.ativo and (m.expira_em is null or m.expira_em > now()))
$$;

create or replace function estudio.colega(p_pessoa text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_pessoa = estudio.atual() or exists (
    select 1 from estudio.projeto_membros a join estudio.projeto_membros b on a.projeto = b.projeto
    where a.pessoa = estudio.atual() and b.pessoa = p_pessoa
      and (a.expira_em is null or a.expira_em > now()))
$$;

create or replace function estudio.demanda_de(p_demanda bigint, out projeto text, out autor text)
language sql stable security definer set search_path = '' as $$
  select d.projeto, d.autor from estudio.demandas d where d.id = p_demanda
$$;

-- Conceder participação: só quem pode gerir membros do projeto, nunca para si mesmo, sempre auditado.
create or replace function estudio.conceder(p_pessoa text, p_projeto text, p_papel text, p_expira timestamptz default null) returns void
language plpgsql security definer set search_path = '' as $$
declare eu text := estudio.atual();
begin
  if eu is null then raise exception 'sem identidade' using errcode = '42501'; end if;
  if not estudio.pode(p_projeto, 'gerir_membros') then raise exception 'sem permissão para gerir membros de %', p_projeto using errcode = '42501'; end if;
  if p_pessoa = eu then raise exception 'ninguém concede papel a si mesmo' using errcode = '42501'; end if;
  insert into estudio.projeto_membros (pessoa, projeto, papel, concedido_por, expira_em)
  values (p_pessoa, p_projeto, p_papel, eu, p_expira)
  on conflict (pessoa, projeto) do update set papel = excluded.papel, concedido_por = excluded.concedido_por,
    concedido_em = now(), expira_em = excluded.expira_em;
end $$;

-- ---------- histórico com cadeia de hash ----------
create or replace function estudio.hash_auditoria(p_anterior text, p_em timestamptz, p_pessoa text, p_acao text, p_projeto text, p_alvo text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(concat_ws('|', p_anterior, to_char(p_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    coalesce(p_pessoa, '-'), p_acao, coalesce(p_projeto, '-'), p_alvo), 'UTF8')), 'hex')
$$;

create or replace function estudio.registrar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ant text; agora timestamptz := clock_timestamp(); proj text; alvo text;
begin
  perform pg_advisory_xact_lock(4202612200);
  select a.hash into ant from estudio.auditoria a order by a.seq desc limit 1;
  ant := coalesce(ant, repeat('0', 64));
  proj := to_jsonb(new)->>'projeto';
  alvo := tg_table_name || ':' || coalesce(to_jsonb(new)->>'id', to_jsonb(new)->>'pessoa', '?');
  insert into estudio.auditoria (em, pessoa, acao, projeto, alvo, anterior, hash)
  values (agora, estudio.atual(), lower(tg_op), proj, alvo, ant, estudio.hash_auditoria(ant, agora, estudio.atual(), lower(tg_op), proj, alvo));
  return new;
end $$;

create or replace function estudio.so_cresce() returns trigger language plpgsql as $$
begin raise exception 'auditoria só cresce' using errcode = '42501'; end $$;

create or replace function estudio.conferir_auditoria() returns bigint      -- null = íntegra; senão, a primeira linha quebrada
language plpgsql stable security definer set search_path = '' as $$
declare r record; ant text := repeat('0', 64);
begin
  for r in select * from estudio.auditoria order by seq loop
    if r.anterior <> ant or r.hash <> estudio.hash_auditoria(r.anterior, r.em, r.pessoa, r.acao, r.projeto, r.alvo) then return r.seq; end if;
    ant := r.hash;
  end loop;
  return null;
end $$;

create trigger auditoria_so_cresce before update or delete on estudio.auditoria for each row execute function estudio.so_cresce();
create trigger t_demandas   after insert or update on estudio.demandas        for each row execute function estudio.registrar();
create trigger t_mensagens  after insert           on estudio.mensagens       for each row execute function estudio.registrar();
create trigger t_arquivos   after insert           on estudio.arquivos        for each row execute function estudio.registrar();
create trigger t_aprovacoes after insert           on estudio.aprovacoes      for each row execute function estudio.registrar();
create trigger t_membros    after insert or update on estudio.projeto_membros for each row execute function estudio.registrar();

-- ---------- RLS: tudo fechado por padrão; cada política confere a participação ----------
do $$ declare t text; begin
  foreach t in array array['pessoas','projetos','papeis_acoes','projeto_membros','demandas','mensagens','arquivos','aprovacoes','auditoria'] loop
    execute format('alter table estudio.%I enable row level security', t);
    execute format('alter table estudio.%I force row level security', t);
  end loop;
end $$;

create policy pessoas_ver   on estudio.pessoas         for select to authenticated using (estudio.colega(id));
create policy projetos_ver  on estudio.projetos        for select to authenticated using (estudio.pode(id, 'ver'));
create policy papeis_ver    on estudio.papeis_acoes    for select to authenticated using (true);
create policy membros_ver   on estudio.projeto_membros for select to authenticated using (pessoa = estudio.atual() or estudio.pode(projeto, 'gerir_membros'));
create policy demandas_ver  on estudio.demandas        for select to authenticated using (estudio.pode(projeto, 'ver'));
create policy demandas_criar on estudio.demandas       for insert to authenticated with check (autor = estudio.atual() and estudio.pode(projeto, 'criar_demanda'));
create policy demandas_editar on estudio.demandas      for update to authenticated using (estudio.pode(projeto, 'criar_demanda')) with check (estudio.pode(projeto, 'criar_demanda'));
create policy mensagens_ver on estudio.mensagens       for select to authenticated using (estudio.pode(projeto, 'ver') and (compartilhada or pessoa = estudio.atual()));
create policy mensagens_criar on estudio.mensagens     for insert to authenticated with check (pessoa = estudio.atual() and estudio.pode(projeto, 'conversar'));
create policy arquivos_ver  on estudio.arquivos        for select to authenticated using (estudio.pode(projeto, 'ver'));
create policy arquivos_criar on estudio.arquivos       for insert to authenticated with check (por = estudio.atual() and estudio.pode(projeto, 'enviar_demanda'));
create policy aprovacoes_ver on estudio.aprovacoes     for select to authenticated using (estudio.pode(projeto, 'ver'));
create policy aprovacoes_criar on estudio.aprovacoes   for insert to authenticated with check (
  por = estudio.atual() and estudio.pode(projeto, 'aprovar')
  and (estudio.demanda_de(demanda)).projeto = projeto
  and (estudio.demanda_de(demanda)).autor <> estudio.atual());              -- sem autoaprovação
create policy auditoria_ver on estudio.auditoria       for select to authenticated using (projeto is not null and estudio.pode(projeto, 'ver'));

-- ---------- privilégios: anon não vê nada; authenticated só o que as políticas deixam ----------
grant usage on schema estudio to authenticated;
grant select on all tables in schema estudio to authenticated;
grant insert on estudio.demandas, estudio.mensagens, estudio.arquivos, estudio.aprovacoes to authenticated;
grant update (titulo, estado, projeto) on estudio.demandas to authenticated;
revoke all on all functions in schema estudio from public;
grant execute on function estudio.atual(), estudio.pode(text, text), estudio.colega(text), estudio.demanda_de(bigint),
  estudio.conceder(text, text, text, timestamptz), estudio.conferir_auditoria() to authenticated;

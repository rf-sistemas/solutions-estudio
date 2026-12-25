-- LABORATÓRIO: o mínimo da base da Joana integral (formas iguais às do HML) para testar joana_integral_estado sobre a Central real da bancada.
create schema if not exists estudio_joana; create schema if not exists joana_memoria;
create table estudio_joana.pedidos (protocolo text primary key, pedido_id text, demanda bigint, projeto text, solicitante uuid, solicitante_nome text, texto_sha256 text, trabalho text, canal text, criado_em timestamptz default now(), demanda_visual text, revisao_visual text);
create table estudio_joana.eventos (seq bigserial primary key, protocolo text, tipo text, autor text, por text, texto text, dados jsonb, fonte text, origem_em timestamptz, em timestamptz default now(), anterior text, hash text);
create table joana_memoria.config (chave text primary key, valor jsonb, por text, em timestamptz default now());
create table joana_memoria.itens (id bigserial primary key, escopo text, tipo text, texto text, origem text, origem_ref text, proposto_por text, em timestamptz default now(), sha256 text);
create table joana_memoria.decisoes (id bigserial primary key, item bigint, acao text, por uuid, assinatura jsonb, em timestamptz default now());
create view joana_memoria.estado as select i.*, coalesce((select case d.acao when 'aprovar' then 'ativa' when 'recusar' then 'recusada' else 'revogada' end from joana_memoria.decisoes d where d.item = i.id order by d.id desc limit 1), 'pendente') situacao from joana_memoria.itens i;
create function joana_memoria._servico() returns boolean language sql stable as $$
  select coalesce(current_setting('request.jwt.claim.role', true) = 'service_role', false)
      or coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role' = 'service_role', false) $$;
do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;

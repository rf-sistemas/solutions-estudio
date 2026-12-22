-- SÓ PARA O PG16 LOCAL: o que o Supabase já tem (extensions, net, vault, papéis). Não vai para o HML.
create schema if not exists extensions; create extension if not exists pgcrypto with schema extensions;
create schema if not exists net; create schema if not exists vault;
create table net.chamadas (id bigserial primary key, url text, body jsonb, headers jsonb, em timestamptz default clock_timestamp());
create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int default 5000) returns bigint language plpgsql as $$
declare i bigint; begin insert into net.chamadas (url, body, headers) values (url, body, headers) returning id into i; perform pg_notify('net_http_post', body::text); return i; end $$;
create view vault.decrypted_secrets as select 'joana_integral_segredo'::text as name, 'segredo-de-teste'::text as decrypted_secret;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin; exception when duplicate_object then null; end $$;
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
create schema if not exists pts_hml;
create table if not exists pts_hml.tarefas (id text primary key, projeto text, criado_em timestamptz default now(), envelope jsonb, estado text);
alter table pts_hml.tarefas add column if not exists executor text, add column if not exists revisor text;
create table if not exists pts_hml.ordens (id bigserial primary key, codigo text, ordem_id text, tarefa text, tipo text, para text);
create table if not exists pts_hml.ordem_atividade (id bigserial primary key, ordem bigint, fase text, detalhe jsonb, por text, em timestamptz default now());
create table if not exists pts_hml.eventos (id bigserial primary key, tarefa text, tipo text, por text, seq bigint, gravado_em timestamptz default now(), emissor text, dados jsonb);

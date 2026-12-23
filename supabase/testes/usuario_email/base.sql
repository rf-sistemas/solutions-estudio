create role anon nologin; create role authenticated nologin;
-- Base mínima que imita, no PG16 local, só o que a correção toca no solutions-estudio (auth.users/identities, operadores,
-- sou_operador da schema.sql, pts_hml.config/cfg e o ramo humano_por_email da pts_api) + tabelas ligadas ao usuário/ID.
create extension if not exists pgcrypto;
create schema auth; create schema pts_hml;
create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, email_change text default '', email_change_token_new text default '',
  email_change_token_current text default '', email_change_confirm_status int default 0, raw_user_meta_data jsonb, encrypted_password text, updated_at timestamptz);
create table auth.identities (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users, provider text, provider_id text, identity_data jsonb,
  email text generated always as (lower(identity_data->>'email')) stored, updated_at timestamptz);
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create table public.operadores (email text primary key, nome text, ativo boolean not null default true);
create or replace function public.sou_operador() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from operadores where ativo and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))) $$;
create table pts_hml.config (chave text primary key, valor jsonb);
create function pts_hml.cfg(k text) returns jsonb language sql stable as $$ select valor from pts_hml.config where chave = k $$;
create function pts_hml.e_humano(h text) returns boolean language sql stable as $$ select pts_hml.cfg('humanos') ? h $$;
create function public.humano_por_email(e text) returns jsonb language sql stable as $$
  select (select to_jsonb(h.key) from jsonb_each_text(pts_hml.cfg('humanos_email')) h
           where lower(h.value) = lower(e) and pts_hml.e_humano(h.key)
             and exists (select 1 from public.operadores o where o.ativo and lower(o.email) = lower(e))) $$;
create table pts_hml.custodia_cadastro (humano text, impressao text); create table pts_hml.janelas (ordem_id text, humano text);
create table public.mcp_acessos (user_id uuid, nome text);
-- dados como no ar (17/12): só campos de situação; senha fictícia de teste
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, encrypted_password) values
  ('a8900fbb-9838-45cd-9c27-897ccb7837fb', 'renato.couto@rflogistica.com.br', now(), '{"nome": "Renato", "primeiro_acesso": false}', crypt('SenhaDoTeste2026', gen_salt('bf', 10))),
  ('53f72002-2bd9-4bcd-ae52-965a6434ec63', 'renato.couto+joana@rflogistica.com.br', now(), '{}', crypt('JoanaTeste2026', gen_salt('bf', 10)));
insert into auth.identities (user_id, provider, provider_id, identity_data) values
  ('a8900fbb-9838-45cd-9c27-897ccb7837fb', 'email', 'a8900fbb-9838-45cd-9c27-897ccb7837fb', '{"sub": "a8900fbb-9838-45cd-9c27-897ccb7837fb", "email": "renato.couto@rflogistica.com.br", "email_verified": true}'),
  ('53f72002-2bd9-4bcd-ae52-965a6434ec63', 'email', '53f72002-2bd9-4bcd-ae52-965a6434ec63', '{"sub": "53f72002-2bd9-4bcd-ae52-965a6434ec63", "email": "renato.couto+joana@rflogistica.com.br", "email_verified": true}');
insert into public.operadores values ('renato.couto@rflogistica.com.br', 'Renato', true);
insert into pts_hml.config values ('humanos', '["renato.couto"]'), ('humanos_email', '{"renato.couto": "renato.couto@rflogistica.com.br"}');
insert into pts_hml.custodia_cadastro values ('renato.couto', 'sha256:passkey-fixada'); insert into pts_hml.janelas select 'ORD-' || g, 'renato.couto' from generate_series(1, 19) g;
insert into public.mcp_acessos values ('53f72002-2bd9-4bcd-ae52-965a6434ec63', 'Joana (ChatGPT)'), ('a8900fbb-9838-45cd-9c27-897ccb7837fb', 'Renato');

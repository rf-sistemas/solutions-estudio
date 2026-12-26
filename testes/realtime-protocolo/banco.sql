-- Laboratório: a mesma tabela, permissões, RLS e publicação lidas no HML em 26/12/2026 (joana_memoria.rascunhos). Só dados fictícios.
-- auth.uid() como está no HML (a imagem do Postgres traz a versão antiga, que não lê request.jwt.claims)
create or replace function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
create schema if not exists joana_memoria;
create table if not exists joana_memoria.rascunhos (
  protocolo text not null, seq_origem bigint not null, solicitante uuid not null, texto text not null default '',
  final boolean not null default false, erro text, atualizado_em timestamptz not null default now(), primary key (protocolo, seq_origem));
revoke all on joana_memoria.rascunhos from public, anon, authenticated;
revoke all on schema joana_memoria from public, anon;
grant usage on schema joana_memoria to authenticated;
grant select on joana_memoria.rascunhos to authenticated;
alter table joana_memoria.rascunhos enable row level security;
create policy rascunho_do_solicitante on joana_memoria.rascunhos for select using (solicitante = auth.uid());
do $$ begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then create publication supabase_realtime; end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'rascunhos') then
    alter publication supabase_realtime add table joana_memoria.rascunhos; end if;
end $$;

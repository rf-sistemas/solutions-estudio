-- AVISO IMEDIATO · volta: tudo como antes. Funciona antes ou depois da volta do v0.3 (que apaga a fila).
begin;
do $$ begin
  if to_regclass('prova_eventos.dev_fila') is not null then
    if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'prova_eventos' and tablename = 'dev_fila') then
      execute 'alter publication supabase_realtime drop table prova_eventos.dev_fila'; end if;
    execute 'drop policy if exists aviso_imediato_ver on prova_eventos.dev_fila';
    execute 'alter table prova_eventos.dev_fila disable row level security';
    execute 'revoke select (atividade, fase) on prova_eventos.dev_fila from authenticated';
  end if;
  if to_regnamespace('prova_eventos') is not null then execute 'revoke usage on schema prova_eventos from authenticated'; end if;
end $$;
drop function if exists public.avisos_imediatos(jsonb);
drop function if exists prova_eventos.aviso_pode_ordem(bigint);
drop function if exists prova_eventos.aviso_pode_projeto(text);
commit;

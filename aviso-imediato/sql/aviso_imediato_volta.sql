-- AVISO IMEDIATO · volta: tudo como antes. Funciona antes ou depois da volta do v0.3 (que apaga a fila).
-- v1 (V-6, D3): só desfaz o que a aplicação ligou. O estado de antes está no comentário de public.avisos_imediatos;
-- sem a anotação (aplicação feita pela versão antiga), a RLS e o uso do esquema FICAM como estão (o lado seguro) e a volta avisa.
-- V-7: lock_timeout de 3 s, como na aplicação.
begin;
set local lock_timeout = '3s';
do $$ declare txt text; a jsonb; begin
  if to_regprocedure('public.avisos_imediatos(jsonb)') is not null then txt := obj_description('public.avisos_imediatos(jsonb)'::regprocedure, 'pg_proc'); end if;
  if txt ~ '^AVISO-IMEDIATO/1 antes=' then a := substr(txt, length('AVISO-IMEDIATO/1 antes=') + 1)::jsonb;
  else raise warning 'aviso imediato: estado de antes não anotado; RLS da fila e uso do esquema ficam como estão'; end if;
  if to_regclass('prova_eventos.dev_fila') is not null then
    if coalesce((a->>'publicacao')::boolean, false) is false
       and exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'prova_eventos' and tablename = 'dev_fila') then
      execute 'alter publication supabase_realtime drop table prova_eventos.dev_fila'; end if;
    execute 'drop policy if exists aviso_imediato_ver on prova_eventos.dev_fila';
    if (a->>'rls')::boolean is false then execute 'alter table prova_eventos.dev_fila disable row level security'; end if;
    if coalesce((a->>'coluna')::boolean, false) is false then execute 'revoke select (atividade, fase) on prova_eventos.dev_fila from authenticated'; end if;
  end if;
  if to_regnamespace('prova_eventos') is not null and (a->>'uso')::boolean is false then execute 'revoke usage on schema prova_eventos from authenticated'; end if;
end $$;
drop function if exists public.avisos_imediatos(jsonb);
drop function if exists prova_eventos.aviso_pode_ordem(bigint);
drop function if exists prova_eventos.aviso_pode_projeto(text);
commit;

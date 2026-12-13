-- Volta do SOL v4 (OD 014): desfaz só o que a migração estudio_v4_od014 criou. Backup em estudio_bkp_od014.
-- Antes de rodar: guarde uma cópia de public.anexos e public.aprovacoes_classe se já houver uso real (eles são apagados aqui).
begin;
drop trigger if exists aprovacoes_classe_imutavel on public.aprovacoes_classe;
drop table if exists public.aprovacoes_classe;
drop table if exists public.anexos;
drop function if exists public.so_acrescimo();
delete from public.projetos where id = 'sol' and not exists (select 1 from estudio_bkp_od014.projetos where id = 'sol');
-- o balde estudio-anexos só é removido vazio (Supabase recusa balde com arquivos)
delete from storage.buckets where id = 'estudio-anexos' and not exists (select 1 from storage.objects where bucket_id = 'estudio-anexos');
commit;
-- Interface: git revert do merge do od014 em main (volta ao SOL v3, commit 2fb22da). Função: desativar estudio-painel no painel do Supabase.

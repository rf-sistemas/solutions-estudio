-- Solutions Estúdio · funções do schema public que estavam fora do versionamento (E-N13, OD 010 → OD 011). Desenvolvedor 1.
-- Registro fiel do que está implantado (texto lido do banco em 13/12/2026): reaplicar não muda nada em produção.
-- public.ler_segredo: usada só pelo motor de produção (estudio-motor) com a chave de serviço; nunca por anon/authenticated.
create or replace function public.ler_segredo(p_nome text)
 returns text
 language sql
 stable security definer
 set search_path to 'public', 'vault'
as $function$ select decrypted_secret from vault.decrypted_secrets where name = p_nome limit 1 $function$;
revoke all on function public.ler_segredo(text) from public, anon, authenticated;
grant execute on function public.ler_segredo(text) to service_role;

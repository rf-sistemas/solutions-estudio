-- Causa raiz do refresh_token_not_found (D1, 21/12/2026): "encerrar as outras sessões" (troca e recuperação de senha, NZ1PNT) chamava o
-- logout do Supabase com scope=others, que apaga TODAS as outras sessões da conta — inclusive a sessão OAuth do ChatGPT (conector MCP).
-- O refresh token guardado pelo ChatGPT deixa de existir e a renovação devolve 400 refresh_token_not_found.
-- Correção: esta função encerra só as outras sessões de NAVEGADOR da própria conta. Ficam a sessão atual e as conexões de aplicativos
-- (sessões com oauth_client_id, ex.: ChatGPT). Encerrar também os aplicativos só com pedido explícito (p.incluir_apps = true).
-- Mesmo efeito do logout do Auth para as sessões encerradas: apagar a sessão (os refresh tokens caem em cascata); o access token já emitido
-- vence no prazo normal. Não mexe em consentimentos, clientes OAuth, senha nem em outra conta. Volta: sol_encerrar_outras_sessoes_volta.sql.
create or replace function public.sol_encerrar_outras_sessoes(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = auth, pg_temp as $$
declare v_uid uuid := auth.uid(); v_sid uuid; v_apps boolean := coalesce(p->>'incluir_apps', 'false') = 'true'; n_nav int; n_app int := 0; manter int;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'status', 401, 'erro', 'sem sessão'); end if;
  begin v_sid := (auth.jwt()->>'session_id')::uuid; exception when others then v_sid := null; end;
  if v_sid is null or not exists (select 1 from auth.sessions s where s.id = v_sid and s.user_id = v_uid)
    then return jsonb_build_object('ok', false, 'status', 400, 'erro', 'sessão atual não identificada; nada foi encerrado'); end if;
  delete from auth.sessions s where s.user_id = v_uid and s.id <> v_sid and s.oauth_client_id is null;
  get diagnostics n_nav = row_count;
  if v_apps then delete from auth.sessions s where s.user_id = v_uid and s.id <> v_sid and s.oauth_client_id is not null; get diagnostics n_app = row_count; end if;
  select count(*) into manter from auth.sessions s where s.user_id = v_uid and s.oauth_client_id is not null;
  return jsonb_build_object('ok', true, 'encerradas', n_nav + n_app, 'apps_encerrados', n_app, 'apps_mantidos', manter);
end $$;
revoke all on function public.sol_encerrar_outras_sessoes(jsonb) from public, anon;
grant execute on function public.sol_encerrar_outras_sessoes(jsonb) to authenticated;

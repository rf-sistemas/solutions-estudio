-- Volta da correção 7789ef5: devolve e-mail, metadados, identidade, operador e mapa exatamente como estavam (último registro).
-- O ID da conta nunca mudou. Rodar só com autorização do Renato.
begin;
do $$
declare r pts_hml.correcao_7789ef5;
begin
  select * into r from pts_hml.correcao_7789ef5 order by id desc limit 1;
  if r.id is null then raise exception 'sem registro da correção: nada a voltar'; end if;
  if exists (select 1 from auth.users where lower(email) = lower(r.email_antes) and id <> r.user_id) then
    raise exception 'o e-mail antigo (%) foi tomado por outra conta: volta recusada', r.email_antes; end if;
  update auth.users set email = r.email_antes, raw_user_meta_data = r.meta_antes, updated_at = now() where id = r.user_id;
  update auth.identities set identity_data = r.identidade_antes, updated_at = now() where user_id = r.user_id and provider = 'email';
  delete from public.operadores where lower(email) = 'comercial@rflogistica.com.br'
    and exists (select 1 from jsonb_array_elements(coalesce(r.operadores_antes, '[]')) o where lower(o->>'email') <> 'comercial@rflogistica.com.br');
  insert into public.operadores select * from jsonb_populate_recordset(null::public.operadores, r.operadores_antes) on conflict do nothing;
  update pts_hml.config set valor = r.humanos_email_antes where chave = 'humanos_email';
end $$;
commit;

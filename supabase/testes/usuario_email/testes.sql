\set ON_ERROR_STOP 1
create temp table r (n serial, nome text, ok boolean, det text);
create function pg_temp.ok(nome text, c boolean, det text default '') returns void language sql as $$ insert into r (nome, ok, det) values (nome, coalesce(c, false), det) $$;
create function pg_temp.como(email text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('email', email)::text, false) $$;
create function pg_temp.foto() returns text language sql as $$
  select md5(concat_ws('|', (select string_agg(id || email || coalesce(raw_user_meta_data::text,'') || coalesce(email_confirmed_at::text,'') || encrypted_password, ',' order by id) from auth.users),
    (select string_agg(user_id || provider_id || identity_data::text, ',' order by user_id) from auth.identities),
    (select string_agg(to_jsonb(o)::text, ',' order by o.email) from public.operadores o), (select string_agg(chave || valor::text, ',' order by chave) from pts_hml.config))) $$;
create function pg_temp.ligados() returns text language sql as $$
  select md5(concat_ws('|', (select string_agg(humano || impressao, ',') from pts_hml.custodia_cadastro), (select string_agg(ordem_id || humano, ',' order by ordem_id) from pts_hml.janelas),
    (select string_agg(user_id || nome, ',' order by nome) from public.mcp_acessos))) $$;
create temp table antes as select pg_temp.foto() f, pg_temp.ligados() l;
select pg_temp.como('renato.couto@rflogistica.com.br');
select pg_temp.ok('U-01 antes: login renato.couto@ é operador e decide como renato.couto', public.sou_operador() and public.humano_por_email('renato.couto@rflogistica.com.br') = '"renato.couto"');
\ir :aplicar
select pg_temp.ok('U-02 Auth: mesmo ID, e-mail real, confirmado, usuário nos metadados, nome/primeiro_acesso/senha preservados',
  (select email = 'comercial@rflogistica.com.br' and email_confirmed_at is not null and raw_user_meta_data = '{"nome": "Renato", "usuario": "renato.couto", "primeiro_acesso": false}'
     and encrypted_password = crypt('SenhaDoTeste2026', encrypted_password) and email_change = '' from auth.users where id = 'a8900fbb-9838-45cd-9c27-897ccb7837fb'));
select pg_temp.ok('U-03 identidade: e-mail real, verificado, provider_id (= ID) igual', (select email = 'comercial@rflogistica.com.br' and identity_data->>'email_verified' = 'true'
  and provider_id = 'a8900fbb-9838-45cd-9c27-897ccb7837fb' and identity_data->>'sub' = 'a8900fbb-9838-45cd-9c27-897ccb7837fb' from auth.identities where user_id = 'a8900fbb-9838-45cd-9c27-897ccb7837fb'));
select pg_temp.como('comercial@rflogistica.com.br');
select pg_temp.ok('U-04 permissões: login comercial@ é operador; o fabricado deixa de ser', public.sou_operador() and (select not public.sou_operador() from (select pg_temp.como('renato.couto@rflogistica.com.br')) x));
select pg_temp.ok('U-05 decisões: comercial@ decide como renato.couto; o fabricado não decide', public.humano_por_email('comercial@rflogistica.com.br') = '"renato.couto"' and public.humano_por_email('renato.couto@rflogistica.com.br') is null);
select pg_temp.ok('U-06 Joana intocada (conta, identidade, mcp_acessos)', (select email = 'renato.couto+joana@rflogistica.com.br' and raw_user_meta_data = '{}' from auth.users where id = '53f72002-2bd9-4bcd-ae52-965a6434ec63')
  and (select email = 'renato.couto+joana@rflogistica.com.br' from auth.identities where user_id = '53f72002-2bd9-4bcd-ae52-965a6434ec63'));
select pg_temp.ok('U-07 passkey (custódia), janelas e mcp_acessos idênticos', pg_temp.ligados() = (select l from antes));
create temp table depois as select pg_temp.foto() f, (select count(*) from pts_hml.correcao_7789ef5) n;
\ir :aplicar
select pg_temp.ok('U-08 idempotente: 2ª execução não muda nada nem grava novo registro', pg_temp.foto() = (select f from depois) and (select count(*) from pts_hml.correcao_7789ef5) = (select n from depois));
\ir :volta
select pg_temp.ok('U-09 volta: tudo exatamente como antes (Auth, identidade, operador, mapa)', pg_temp.foto() = (select f from antes) and pg_temp.ligados() = (select l from antes));
\ir :aplicar
select pg_temp.ok('U-10 reaplicar depois da volta funciona', pg_temp.foto() = (select f from depois));
\ir :volta
-- U-11 guarda: outra conta já com comercial@ → a correção recusa e nada muda
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000001', 'Comercial@rflogistica.com.br');
create temp table g as select pg_temp.foto() f;
\set ON_ERROR_STOP 0
\ir :aplicar
\set ON_ERROR_STOP 1
rollback;
select pg_temp.ok('U-11 outra conta com comercial@ → recusa, nada muda', pg_temp.foto() = (select f from g));
delete from auth.users where id = '00000000-0000-0000-0000-000000000001';
select n, case when ok then 'ok  ' else 'FALHA' end, nome, det from r order by n;
select 'TOTAL ' || count(*) filter (where ok) || '/' || count(*) from r;

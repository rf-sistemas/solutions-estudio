-- NZ1PNT · correção do erro de arquitetura da SOL v2 (commit 7789ef5, 10/12/2026)
-- A SOL v2 passou a fabricar o e-mail de login a partir do usuário ("renato.couto" → renato.couto@rflogistica.com.br) e trocou,
-- em public.operadores, o e-mail real (comercial@rflogistica.com.br, da SOL v1) pelo fabricado. Resultado: a recuperação manda o
-- link para um endereço que não é a caixa do Renato.
-- Esta correção SEPARA as duas coisas: o USUÁRIO continua "renato.couto" (é o id de decisão em ordens, janelas, custódia da passkey,
-- delegação, PTS); o E-MAIL da conta passa a ser o real. O ID da conta (a8900fbb-…) não muda, logo sessões de dados, mcp_acessos,
-- passkey e histórico continuam ligados à mesma conta. A conta da Joana (renato.couto+joana@…, 53f72002-…) NÃO é tocada.
--
-- Só com autorização expressa do Renato. Rodar no SQL Editor do projeto solutions-estudio (lxotkjkthjviuectamtl), de uma vez.
-- Idempotente: rodar de novo não muda nada. Volta: nz1pnt_usuario_email_volta.sql (usa o registro gravado aqui).
begin;
do $$
declare uid constant uuid := 'a8900fbb-9838-45cd-9c27-897ccb7837fb'; atual text;
begin
  select email into atual from auth.users where id = uid;
  if atual is null then raise exception 'conta do Renato (%) não encontrada: nada feito', uid; end if;
  if lower(atual) not in ('renato.couto@rflogistica.com.br', 'comercial@rflogistica.com.br') then
    raise exception 'e-mail atual inesperado (%): nada feito', atual; end if;
  if exists (select 1 from auth.users where lower(email) = 'comercial@rflogistica.com.br' and id <> uid) then
    raise exception 'já existe OUTRA conta com comercial@rflogistica.com.br: nada feito'; end if;
end $$;

-- registro para a volta (uma linha por execução efetiva; não guarda senha, hash nem token)
create table if not exists pts_hml.correcao_7789ef5 (
  id bigint generated always as identity primary key, em timestamptz not null default now(), por text not null default session_user,
  user_id uuid not null, email_antes text not null, meta_antes jsonb, identidade_antes jsonb, operadores_antes jsonb, humanos_email_antes jsonb);
revoke all on pts_hml.correcao_7789ef5 from public, anon, authenticated;
insert into pts_hml.correcao_7789ef5 (user_id, email_antes, meta_antes, identidade_antes, operadores_antes, humanos_email_antes)
select u.id, u.email, u.raw_user_meta_data,
       (select i.identity_data from auth.identities i where i.user_id = u.id and i.provider = 'email'),
       (select jsonb_agg(to_jsonb(o)) from public.operadores o where lower(o.email) in ('renato.couto@rflogistica.com.br', 'comercial@rflogistica.com.br')),
       pts_hml.cfg('humanos_email')
  from auth.users u where u.id = 'a8900fbb-9838-45cd-9c27-897ccb7837fb' and lower(u.email) <> 'comercial@rflogistica.com.br';

-- 1. Auth: e-mail real, já confirmado (é a caixa do titular); usuário guardado nos metadados; nenhuma troca de e-mail pendente
update auth.users
   set email = 'comercial@rflogistica.com.br',
       email_confirmed_at = coalesce(email_confirmed_at, now()),
       email_change = '', email_change_token_new = '', email_change_token_current = '', email_change_confirm_status = 0,
       raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || '{"usuario": "renato.couto"}',
       updated_at = now()
 where id = 'a8900fbb-9838-45cd-9c27-897ccb7837fb' and lower(email) <> 'comercial@rflogistica.com.br';
update auth.identities
   set identity_data = identity_data || '{"email": "comercial@rflogistica.com.br", "email_verified": true}', updated_at = now()
 where user_id = 'a8900fbb-9838-45cd-9c27-897ccb7837fb' and provider = 'email'
   and lower(coalesce(identity_data->>'email', '')) <> 'comercial@rflogistica.com.br';

-- 2. Operador (tela, estudio-motor, estudio-painel, sou_operador): o e-mail que o login traz agora
update public.operadores set email = 'comercial@rflogistica.com.br'
 where lower(email) = 'renato.couto@rflogistica.com.br'
   and not exists (select 1 from public.operadores where lower(email) = 'comercial@rflogistica.com.br');

-- 3. Quem decide (pts-hml → pts_api humano_por_email): o humano continua "renato.couto"; só o e-mail dele muda
update pts_hml.config set valor = jsonb_set(valor, '{renato.couto}', '"comercial@rflogistica.com.br"')
 where chave = 'humanos_email' and valor->>'renato.couto' is distinct from 'comercial@rflogistica.com.br';

-- conferência (falha = nada é gravado)
do $$ begin
  if (select email from auth.users where id = 'a8900fbb-9838-45cd-9c27-897ccb7837fb') <> 'comercial@rflogistica.com.br'
     or (select raw_user_meta_data->>'usuario' from auth.users where id = 'a8900fbb-9838-45cd-9c27-897ccb7837fb') <> 'renato.couto'
     or not exists (select 1 from public.operadores where email = 'comercial@rflogistica.com.br' and ativo)
     or exists (select 1 from public.operadores where lower(email) = 'renato.couto@rflogistica.com.br')
     or pts_hml.cfg('humanos_email')->>'renato.couto' <> 'comercial@rflogistica.com.br'
     or (select email from auth.users where id = '53f72002-2bd9-4bcd-ae52-965a6434ec63') <> 'renato.couto+joana@rflogistica.com.br'
  then raise exception 'conferência falhou: nada gravado'; end if;
end $$;
commit;

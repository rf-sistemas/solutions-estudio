-- D4 · S20-6 (parecer D3 98d7424) — PROPOSTA, NÃO APLICADA. Prova da autorização do Renato para cada publicação feita pelo Motor.
-- Só de inserção: não se altera, não se apaga, não se esvazia. Uma autorização (corpo assinado) vale uma vez.
-- A assinatura WebAuthn é conferida na função (motor/guarda-publicacao.ts, chave fixada); aqui se confere que ela é DESTE corpo e que o corpo
-- é do pedido como ele está agora. Quem auditar refaz a conferência com corpo + assinatura + custodia/renato-passkey.json.
-- Aditivo: 1 tabela, 2 funções. Não toca pedidos, projetos nem o canal da Joana. Volta: sql/d4_motor_publicacao_volta.sql (guarda a tabela se houver prova).
begin;
create table if not exists public.motor_publicacoes (
  id bigint generated always as identity primary key,
  pedido bigint not null, projeto text not null, repo text not null, versao int not null,
  commit_previa text not null check (commit_previa ~ '^[0-9a-f]{40}$'), commit_main text not null check (commit_main ~ '^[0-9a-f]{40}$'),
  corpo text not null unique, assinatura jsonb not null, operador text not null, em timestamptz not null default clock_timestamp());
alter table public.motor_publicacoes enable row level security;
revoke all on public.motor_publicacoes from public, anon, authenticated, service_role;
create or replace function public.motor_publicacoes_imutavel() returns trigger language plpgsql set search_path = pg_temp as $$
begin raise exception 'motor_publicacoes: a prova de publicação não se altera nem se apaga' using errcode = '42501'; end $$;
revoke all on function public.motor_publicacoes_imutavel() from public, anon, authenticated;
drop trigger if exists motor_publicacoes_imutavel on public.motor_publicacoes;
create trigger motor_publicacoes_imutavel before update or delete or truncate on public.motor_publicacoes for each statement execute function public.motor_publicacoes_imutavel();

create or replace function public.motor_publicacao(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m text[]; ped public.pedidos; repo_ text; cd jsonb; n bigint; t timestamptz;
begin
  if op <> 'registrar' then return jsonb_build_object('status', 400, 'erro', 'operação desconhecida'); end if;
  m := regexp_match(coalesce(p->>'corpo', ''), '^ESTUDIO-MOTOR-PUBLICA/1 ([1-9][0-9]{0,14}) ([a-z0-9-]{1,40}) ([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+) ([1-9][0-9]{0,8}) ([0-9a-f]{40}) ([0-9a-f]{40}) ([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z)$');
  if m is null or coalesce(p->>'operador', '') = '' then return jsonb_build_object('status', 422, 'erro', 'autorização fora do formato'); end if;
  begin t := m[7]::timestamptz;
    cd := convert_from(decode(rpad(translate(p->'assinatura'->>'cliente', '-_', '+/'), (ceil(length(p->'assinatura'->>'cliente') / 4.0) * 4)::int, '='), 'base64'), 'UTF8')::jsonb;
  exception when others then return jsonb_build_object('status', 422, 'erro', 'assinatura ou hora ilegível'); end;
  if t not between now() - interval '10 minutes' and now() + interval '1 minute' then return jsonb_build_object('status', 403, 'erro', 'autorização fora da validade de 10 minutos'); end if;
  if coalesce(p->'assinatura'->>'assinatura', '') = '' or coalesce(p->'assinatura'->>'autenticador', '') = '' or cd->>'type' is distinct from 'webauthn.get'
     or cd->>'challenge' is distinct from rtrim(translate(encode(sha256(convert_to(p->>'corpo', 'UTF8')), 'base64'), '+/', '-_'), '=') then
    return jsonb_build_object('status', 403, 'erro', 'a assinatura não é desta autorização'); end if;
  select * into ped from public.pedidos where id = m[1]::bigint for update;   -- dois toques ao mesmo tempo: o 2º espera e encontra a prova gasta
  select repo into repo_ from public.projetos where id = ped.projeto;
  if ped.id is null or ped.projeto = 'sol' or ped.projeto <> m[2] or repo_ is distinct from m[3] or ped.versao is distinct from m[4]::int or ped.base_sha is distinct from m[6]
     or ped.status <> 'aguardando' or ped.etapa <> 4 then return jsonb_build_object('status', 409, 'erro', 'a autorização não corresponde ao pedido como ele está agora'); end if;
  insert into public.motor_publicacoes (pedido, projeto, repo, versao, commit_previa, commit_main, corpo, assinatura, operador)
    values (ped.id, m[2], m[3], m[4]::int, m[5], m[6], p->>'corpo', p->'assinatura', p->>'operador') on conflict (corpo) do nothing returning id into n;
  if n is null then return jsonb_build_object('status', 409, 'erro', 'esta autorização já foi usada; assine de novo'); end if;
  return jsonb_build_object('status', 201, 'prova', n);
end $$;
revoke all on function public.motor_publicacao(text, jsonb) from public, anon, authenticated;
grant execute on function public.motor_publicacao(text, jsonb) to service_role;
commit;

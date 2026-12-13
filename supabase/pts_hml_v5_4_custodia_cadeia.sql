-- PTS registro v5.4 (OD 016 · M-01, proteção obrigatória da chave): o registro lembra a última chave de decisão aceita.
-- A pts-hml só aceita outra chave do GitHub se ela vier assinada pela anterior (PTS-ROT/1); senão bloqueia as decisões.
-- Histórico append-only das chaves aceitas (para a conferência independente).
create table if not exists pts_hml.custodia_aceites (
  id bigserial primary key, impressao text not null, anterior text, chave jsonb not null, em timestamptz not null default now());
alter table pts_hml.custodia_aceites enable row level security;
revoke all on pts_hml.custodia_aceites from public, anon, authenticated;
create or replace function pts_hml.custodia_aceites_sem_alteracao() returns trigger language plpgsql as $$
begin raise exception 'histórico de chaves aceitas não se altera nem se apaga'; end $$;
drop trigger if exists custodia_aceites_imutavel on pts_hml.custodia_aceites;
create trigger custodia_aceites_imutavel before update or delete on pts_hml.custodia_aceites
  for each row execute function pts_hml.custodia_aceites_sem_alteracao();

create or replace function public.pts_custodia_chave(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare ult pts_hml.custodia_aceites;
begin
  select * into ult from pts_hml.custodia_aceites order by id desc limit 1;
  if op = 'ler' then
    return case when ult.id is null then '{}'::jsonb else jsonb_build_object('impressao', ult.impressao, 'em', ult.em) end;
  elsif op = 'aceitar' then
    if coalesce(p->>'impressao','') !~ '^[0-9a-f]{32}$' then return jsonb_build_object('status',422,'erro','impressão inválida'); end if;
    if ult.impressao = p->>'impressao' then return jsonb_build_object('status',200); end if;
    -- troca: a pts-hml já conferiu a assinatura da anterior; aqui só garante a sequência (a anterior TEM de ser a última aceita)
    if ult.id is not null and coalesce(p->>'anterior','') <> ult.impressao then
      return jsonb_build_object('status',409,'erro','a chave nova não aponta para a última chave aceita'); end if;
    insert into pts_hml.custodia_aceites (impressao, anterior, chave) values (p->>'impressao', ult.impressao, coalesce(p->'chave','{}'::jsonb));
    return jsonb_build_object('status',201);
  elsif op = 'historico' then
    return coalesce((select jsonb_agg(jsonb_build_object('impressao', impressao, 'anterior', anterior, 'em', em) order by id) from pts_hml.custodia_aceites), '[]'::jsonb);
  end if;
  return jsonb_build_object('status',400,'erro','operação desconhecida');
end $$;
revoke all on function public.pts_custodia_chave(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_custodia_chave(text, jsonb) to service_role;

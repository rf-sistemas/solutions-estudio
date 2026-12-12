-- Complementos do registro PTS de homologação (OD 005, 12/12/2026) — aplicados como migrations
-- pts_hml_ferramentas_teste, pts_hml_caixa_encerramento e ajuste de search_path.

-- 1) Caixa dos agentes: item novo da mesma tarefa substitui o anterior; tarefa parada fecha os itens abertos.
alter table pts_hml.caixa add column if not exists encerrado text;
create or replace function pts_hml.caixa_substitui() returns trigger language plpgsql as $$
begin
  update pts_hml.caixa set recebido_em = now(), encerrado = 'substituido pelo item ' || new.id
   where tarefa = new.tarefa and recebido_em is null and id <> new.id;
  return new;
end $$;
drop trigger if exists caixa_substitui on pts_hml.caixa;
create trigger caixa_substitui after insert on pts_hml.caixa for each row execute function pts_hml.caixa_substitui();
create or replace function pts_hml.caixa_fecha_por_estado() returns trigger language plpgsql as $$
begin
  if new.estado in ('aguardando_aprovacao','aprovada','rejeitada','publicada','cancelada','erro') and new.estado is distinct from old.estado then
    update pts_hml.caixa set recebido_em = now(), encerrado = 'tarefa em ' || new.estado where tarefa = new.id and recebido_em is null;
  end if;
  return new;
end $$;
drop trigger if exists caixa_fecha_por_estado on pts_hml.tarefas;
create trigger caixa_fecha_por_estado after update of estado on pts_hml.tarefas for each row execute function pts_hml.caixa_fecha_por_estado();

-- 2) Ferramentas de teste (os segredos nunca saem do banco): canônico igual ao da IAP, selo HMAC e chamada HTTP via pg_net.
create or replace function pts_hml._canon(v jsonb) returns text language plpgsql immutable as $$
declare t text := jsonb_typeof(v); r text;
begin
  if t = 'object' then
    select '{' || coalesce(string_agg(to_json(key)::text || ':' || pts_hml._canon(value), ',' order by key collate "C"), '') || '}' into r from jsonb_each(v);
    return r;
  elsif t = 'array' then
    select '[' || coalesce(string_agg(pts_hml._canon(value), ',' order by o), '') || ']' into r from jsonb_array_elements(v) with ordinality as a(value, o);
    return r;
  else return v::text; end if;
end $$;
create or replace function pts_hml._selar(p_emissor text, p_corpo jsonb, p_chave text default 'k1') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare seg text;
begin
  select s.decrypted_secret into seg from pts_hml.chaves k join vault.decrypted_secrets s on s.name = k.vault_nome
   where k.emissor = p_emissor and k.chave_id = p_chave;
  return (p_corpo - 'integridade') || jsonb_build_object('integridade', jsonb_build_object(
    'alg','HMAC-SHA256','emissor',p_emissor,'chave_id',p_chave,
    'assinatura', encode(extensions.hmac(convert_to(pts_hml._canon(p_corpo - 'integridade'),'UTF8'), convert_to(seg,'UTF8'), 'sha256'),'hex')));
end $$;
-- _chamar, _env, _ev e a tabela _teste: ver o histórico de migrations (só para a bateria de homologação).

-- 3) search_path fixo em todas as funções do schema (aviso do Security Advisor)
do $$ declare f record; begin
 for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='pts_hml' loop
   execute format('alter function %s set search_path = pts_hml, extensions, pg_catalog', f.sig);
 end loop; end $$;
revoke all on all functions in schema pts_hml from public, anon, authenticated;

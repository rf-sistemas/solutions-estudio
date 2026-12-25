-- PN-05b · um acionamento por desenvolvedor (D1, parecer D5 S-4: guarda SEPARADA, instala e volta sozinha). LABORATÓRIO, NÃO APLICADO.
-- Recusa acionar uma ordem enquanto OUTRA do mesmo agente está acionada, recebida, em execução ou em retomada automática:
--   · marcada (reacionar), à espera da Edge; ou
--   · com a marca já limpa pela Edge ('reacionado') e o redisparo ainda não gravado (S-4 sobre 892f546). A limpeza e o redisparo são duas
--     transações: sem isto, nesse intervalo outra ordem ocupava a vaga e a primeira ficava pendente, sem alerta e sem nova tentativa.
-- O intervalo conta da LIMPEZA (d1_retomada_limpa, gravada na mesma transação que tira a marca), não de atualizada_em, que é a hora em que o cron
-- marcou: com a Edge atrasada, a limpeza pode vir muito depois. Vale por 10 min no máximo: se a Edge morrer no meio, o agente não fica preso.
-- A própria ordem pode ser reacionada, e a ordem que está no próprio redisparo só espera as marcadas ou ativas (duas retomadas não se travam).
-- A recusa começa com "central: " → a central.ts responde "não acionado (ocupado)" e a ordem nova fica PENDENTE, sem impedimento.
-- Concorrência: a mesma trava por agente das guardas da Central.
-- Aditivo: 1 tabela, 2 funções, 1 gatilho em acionamentos_central e 1 em ordens. Independente de pn10.sql. Volta: pn05b_volta.sql.
begin;
do $$ begin
  if to_regprocedure('pts_hml.d1_acionamento_exclusivo()') is not null then raise exception 'PARAR: PN-05b já instalada'; end if;
  if to_regclass('pts_hml.acionamentos_central') is null or to_regclass('pts_hml.ordens') is null then raise exception 'PARAR: Central ausente'; end if;
end $$;
create table pts_hml.d1_retomada_limpa (ordem bigint primary key references pts_hml.ordens (id) on delete cascade, em timestamptz not null default now());
alter table pts_hml.d1_retomada_limpa enable row level security;
revoke all on pts_hml.d1_retomada_limpa from public, anon, authenticated, service_role;
create function pts_hml.d1_retomada_limpa_grava() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
begin
  insert into d1_retomada_limpa (ordem, em) values (new.id, now()) on conflict (ordem) do update set em = excluded.em;
  return null;
end $$;
create function pts_hml.d1_acionamento_exclusivo() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare outra text; propria boolean;
begin
  perform pg_advisory_xact_lock(hashtext('central-acionamento:' || new.agente));
  propria := exists (select 1 from d1_retomada_limpa l where l.ordem = new.ordem and l.em > now() - interval '10 minutes');
  -- uma consulta só: a marca e a limpeza mudam juntas, então cada ordem em retomada aparece sempre de um dos dois jeitos
  select string_agg(o.ordem_id || ' (' || o.estado || case when o.estado = 'pendente' then ', retomada automática pendente' else '' end || ')', ', ' order by o.id) into outra
    from ordens o left join d1_retomada_limpa l on l.ordem = o.id and l.em > now() - interval '10 minutes'
   where o.para = new.agente and o.id <> new.ordem and o.tipo <> 'controle'
     and (o.estado in ('acionada', 'recebida', 'em_execucao')
          or (o.estado = 'pendente' and coalesce(o.expira_em > now(), true) and (o.reacionar or (l.ordem is not null and not propria))));
  if outra is not null then
    raise exception 'central: acionamento de % recusado (ocupado): % — um acionamento por vez; esta ordem fica pendente', new.agente, outra using errcode = 'P0001'; end if;
  return new;
end $$;
revoke all on function pts_hml.d1_acionamento_exclusivo(), pts_hml.d1_retomada_limpa_grava() from public, anon, authenticated;
create trigger d1_acionamento_exclusivo before insert on pts_hml.acionamentos_central for each row execute function pts_hml.d1_acionamento_exclusivo();
create trigger d1_retomada_limpa after update of reacionar on pts_hml.ordens for each row
  when (old.reacionar and not new.reacionar and new.estado = 'pendente') execute function pts_hml.d1_retomada_limpa_grava();
commit;

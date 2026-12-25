-- PN-05b · um acionamento por desenvolvedor (D1, parecer D5 S-4: guarda SEPARADA, instala e volta sozinha). LABORATÓRIO, NÃO APLICADO.
-- Recusa acionar uma ordem enquanto OUTRA do mesmo agente está acionada, recebida, em execução ou pendente à espera da retomada automática
-- (reacionar). A própria ordem pode ser reacionada. A recusa começa com "central: " → a central.ts responde "não acionado (ocupado)" e a ordem
-- nova fica PENDENTE, sem impedimento. Concorrência: a mesma trava por agente das guardas da Central.
-- Aditivo: 1 função + 1 gatilho em acionamentos_central. Independente de pn10.sql. Volta: pn05b_volta.sql.
begin;
do $$ begin
  if to_regprocedure('pts_hml.d1_acionamento_exclusivo()') is not null then raise exception 'PARAR: PN-05b já instalada'; end if;
  if to_regclass('pts_hml.acionamentos_central') is null or to_regclass('pts_hml.ordens') is null then raise exception 'PARAR: Central ausente'; end if;
end $$;
create function pts_hml.d1_acionamento_exclusivo() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare outra text;
begin
  perform pg_advisory_xact_lock(hashtext('central-acionamento:' || new.agente));
  select string_agg(o.ordem_id || ' (' || o.estado || case when o.estado = 'pendente' then ', retomada automática pendente' else '' end || ')', ', ' order by o.id) into outra
    from ordens o where o.para = new.agente and o.id <> new.ordem and o.tipo <> 'controle'
     and (o.estado in ('acionada', 'recebida', 'em_execucao') or (o.estado = 'pendente' and o.reacionar and coalesce(o.expira_em > now(), true)));
  if outra is not null then
    raise exception 'central: acionamento de % recusado (ocupado): % — um acionamento por vez; esta ordem fica pendente', new.agente, outra using errcode = 'P0001'; end if;
  return new;
end $$;
revoke all on function pts_hml.d1_acionamento_exclusivo() from public, anon, authenticated;
create trigger d1_acionamento_exclusivo before insert on pts_hml.acionamentos_central for each row execute function pts_hml.d1_acionamento_exclusivo();
commit;

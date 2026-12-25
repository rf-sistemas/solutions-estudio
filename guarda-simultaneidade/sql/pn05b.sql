-- PN-05b · um acionamento por desenvolvedor (D1, parecer D5 S-4: guarda SEPARADA, instala e volta sozinha). LABORATÓRIO, NÃO APLICADO.
-- Recusa acionar uma ordem enquanto OUTRA do mesmo agente está acionada, recebida, em execução ou em retomada automática:
--   · marcada (reacionar), à espera da Edge; ou
--   · com a marca já limpa pela Edge ('reacionado') e o redisparo ainda não gravado (S-4 sobre 892f546). A limpeza e o redisparo são duas
--     transações: sem isto, nesse intervalo outra ordem ocupava a vaga e a primeira ficava pendente, sem alerta e sem nova tentativa.
-- O intervalo conta da LIMPEZA (d1_retomada_limpa, gravada na mesma transação que tira a marca), não de atualizada_em, que é a hora em que o cron
-- marcou: com a Edge atrasada, a limpeza pode vir muito depois. Vale por 10 min no máximo: se a Edge morrer no meio, o agente não fica preso.
-- A própria ordem pode ser reacionada. Entre duas retomadas, a mais antiga tem a vaga e a outra mantém a marca (E-1, abaixo).
-- A recusa começa com "central: " → a central.ts responde "não acionado (ocupado)" e a ordem nova fica PENDENTE, sem impedimento.
-- Concorrência: a mesma trava por agente das guardas da Central.
-- Aditivo: 1 tabela, 4 funções, 1 gatilho em acionamentos_central e 2 em ordens. Independente de pn10.sql. Volta: pn05b_volta.sql.
begin;
do $$ begin
  if to_regprocedure('pts_hml.d1_acionamento_exclusivo()') is not null or to_regprocedure('pts_hml.d1_vaga_ocupada(text,bigint,boolean)') is not null then raise exception 'PARAR: PN-05b já instalada'; end if;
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
-- E-1 (parecer D5 sobre 1bf281d): entre duas ordens em retomada do mesmo agente (ex.: duas auditorias do D3) a MAIS ANTIGA tem a vaga.
-- A mais nova não segura a antiga, e a que perde não fica parada sem alerta: a limpeza da marca dela é desfeita (continua "retomada automática
-- pendente", visível e reacionada a cada ciclo) até a vaga abrir; se vencer, o ciclo da Edge a impede com nota, como hoje.
create function pts_hml.d1_vaga_ocupada(p_agente text, p_ordem bigint, p_em_retomada boolean) returns text language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select string_agg(o.ordem_id || ' (' || o.estado || case when o.estado = 'pendente' then ', retomada automática pendente' else '' end || ')', ', ' order by o.id)
    from ordens o left join d1_retomada_limpa l on l.ordem = o.id and l.em > now() - interval '10 minutes'
   where o.para = p_agente and o.id <> p_ordem and o.tipo <> 'controle'
     and (o.estado in ('acionada', 'recebida', 'em_execucao')
          or (o.estado = 'pendente' and coalesce(o.expira_em > now(), true) and (o.reacionar or l.ordem is not null)
              and (not p_em_retomada or o.id < p_ordem)))   -- E-1: entre retomadas, só a mais antiga segura
$$;
create function pts_hml.d1_acionamento_exclusivo() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare outra text; em_retomada boolean;
begin
  perform pg_advisory_xact_lock(hashtext('central-acionamento:' || new.agente));
  -- a ordem está na própria retomada: limpa há pouco pela Edge, ou ainda marcada
  em_retomada := exists (select 1 from d1_retomada_limpa l where l.ordem = new.ordem and l.em > now() - interval '10 minutes')
              or exists (select 1 from ordens o where o.id = new.ordem and o.reacionar);
  -- E-1 sem duplicidade: cada ordem é acionada uma vez por ciclo (1 + 1 por 'retomada' registrada). Dois ciclos da Edge ao mesmo tempo
  -- não redisparam a mesma ordem duas vezes (as tentativas que falharam não contam).
  if (select count(*) from acionamentos_central x where x.ordem = new.ordem and x.resultado is distinct from 'falhou')
     > (select count(*) from ordem_atividade a where a.ordem = new.ordem and a.fase = 'retomada') then
    raise exception 'central: acionamento de % recusado: esta ordem já foi acionada neste ciclo (sem duplicidade)', new.agente using errcode = 'P0001'; end if;
  outra := d1_vaga_ocupada(new.agente, new.ordem, em_retomada);
  if outra is not null then
    raise exception 'central: acionamento de % recusado (ocupado): % — um acionamento por vez; esta ordem fica pendente', new.agente, outra using errcode = 'P0001'; end if;
  return new;
end $$;
-- E-1: a Edge limpa a marca e logo dispara. Se a vaga não é desta ordem, a limpeza é desfeita (a marca fica), para ela não ficar parada sem alerta.
create function pts_hml.d1_retomada_mantem_marca() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtext('central-acionamento:' || new.para));
  if d1_vaga_ocupada(new.para, new.id, true) is not null then new.reacionar := true; end if;
  return new;
end $$;
revoke all on function pts_hml.d1_acionamento_exclusivo(), pts_hml.d1_retomada_limpa_grava(), pts_hml.d1_retomada_mantem_marca(), pts_hml.d1_vaga_ocupada(text, bigint, boolean) from public, anon, authenticated;
create trigger d1_acionamento_exclusivo before insert on pts_hml.acionamentos_central for each row execute function pts_hml.d1_acionamento_exclusivo();
create trigger d1_retomada_mantem_marca before update of reacionar on pts_hml.ordens for each row
  when (old.reacionar and not new.reacionar and new.estado = 'pendente') execute function pts_hml.d1_retomada_mantem_marca();
create trigger d1_retomada_limpa after update of reacionar on pts_hml.ordens for each row
  when (old.reacionar and not new.reacionar and new.estado = 'pendente') execute function pts_hml.d1_retomada_limpa_grava();
commit;

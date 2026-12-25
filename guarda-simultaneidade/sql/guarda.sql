-- Guarda de simultaneidade da Central (D1 · parecer D5 nota 66, P-1/F-1, casos PN-05 e PN-10 · TSK-20261223-PYGHAP). LABORATÓRIO, NÃO APLICADO.
-- Duas regras no banco, valendo para TODAS as rotas (MCP, painel, ciclo, retomada, reabertura, RPC direta). Aditivo: 2 funções e 2 gatilhos.
-- Não altera pts_central, pts_central_d4 (S20), guardas da JANELA/2 e do piloto, C-8, ritmo, MCP (v29), painel D6, D7 nem D8.
--
-- G-1 (PN-05) um acionamento por desenvolvedor: não se aciona uma ordem enquanto OUTRA do mesmo agente está acionada, recebida, em execução
--     ou parada à espera da retomada automática (pendente com reacionar). A própria ordem pode ser reacionada (a retomada continua igual).
--     A recusa começa com "central: ": a central.ts responde "não acionado" com o motivo, a ordem nova fica PENDENTE (sem impedimento) e sai
--     pela retomada segura quando a outra terminar.
-- G-2 (PN-10) uma sessão efetiva por ordem: depois da primeira 'recebida' (desde a última reabertura de ordem impedida), outra 'recebida' de outra
--     sessão é recusada; repetir a mesma sessão continua valendo. Segunda 'sessao_iniciada' diferente da primeira também é recusada. Para agente
--     de sessão estável (a sessão da recebida é a mesma da sessão iniciada, caso do D3), qualquer fase de outra sessão é recusada, inclusive impedimento.
--     O D1 grava cada fase num run diferente do GitHub: para ele valem a recebida e a sessão iniciada únicas (o número da execução pode mudar).
-- Volta: guarda_volta.sql.
begin;
do $$ begin
  if to_regprocedure('pts_hml.d1_acionamento_exclusivo()') is not null or to_regprocedure('pts_hml.d1_sessao_efetiva()') is not null then raise exception 'PARAR: guarda já instalada'; end if;
  if to_regclass('pts_hml.acionamentos_central') is null or to_regclass('pts_hml.ordem_atividade') is null then raise exception 'PARAR: Central ausente'; end if;
end $$;

create function pts_hml.d1_acionamento_exclusivo() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare outra text;
begin
  perform pg_advisory_xact_lock(hashtext('central-acionamento:' || new.agente));   -- a mesma trava das guardas: dois acionamentos juntos decidem um de cada vez
  select string_agg(o.ordem_id || ' (' || o.estado || case when o.estado = 'pendente' then ', retomada automática pendente' else '' end || ')', ', ' order by o.id) into outra
    from ordens o where o.para = new.agente and o.id <> new.ordem and o.tipo <> 'controle'
     and (o.estado in ('acionada', 'recebida', 'em_execucao') or (o.estado = 'pendente' and o.reacionar and coalesce(o.expira_em > now(), true)));
  if outra is not null then
    raise exception 'central: acionamento de % recusado (ocupado): % — um acionamento por vez; esta ordem fica pendente', new.agente, outra using errcode = 'P0001'; end if;
  return new;
end $$;

create function pts_hml.d1_sessao_efetiva() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare lim bigint; rec ordem_atividade; ini ordem_atividade;
begin
  if new.por = 'central' or new.fase not in ('recebida', 'sessao_iniciada', 'execucao', 'conclusao', 'impedimento') then return new; end if;
  -- só uma reabertura de ordem impedida (retomada depois de um impedimento) começa um novo ciclo de sessão; a retomada automática não
  select max(r.id) into lim from ordem_atividade r where r.ordem = new.ordem and r.fase = 'retomada'
     and exists (select 1 from ordem_atividade i where i.ordem = new.ordem and i.fase = 'impedimento' and i.id < r.id);
  select * into rec from ordem_atividade where ordem = new.ordem and fase = 'recebida' and por <> 'central' and id > coalesce(lim, 0) order by id limit 1;
  if rec.id is null then return new; end if;
  if new.fase = 'recebida' then
    if new.sessao is not distinct from rec.sessao then return new; end if;
    raise exception 'central: a ordem já foi recebida por outra sessão (uma sessão por ordem); nada foi gravado' using errcode = 'P0001'; end if;
  select * into ini from ordem_atividade where ordem = new.ordem and fase = 'sessao_iniciada' and por <> 'central' and id > rec.id order by id limit 1;
  if new.fase = 'sessao_iniciada' then
    if ini.id is null or new.sessao is not distinct from ini.sessao or new.detalhe is not distinct from ini.detalhe then return new; end if;
    raise exception 'central: a ordem já tem sessão iniciada (uma sessão por ordem); nada foi gravado' using errcode = 'P0001'; end if;
  if ini.id is not null and ini.sessao is not distinct from rec.sessao and new.sessao is distinct from rec.sessao then
    raise exception 'central: fase de outra sessão: esta ordem está com a sessão que a recebeu; nada foi gravado' using errcode = 'P0001'; end if;
  return new;
end $$;

revoke all on function pts_hml.d1_acionamento_exclusivo(), pts_hml.d1_sessao_efetiva() from public, anon, authenticated;
create trigger d1_acionamento_exclusivo before insert on pts_hml.acionamentos_central for each row execute function pts_hml.d1_acionamento_exclusivo();
create trigger d1_sessao_efetiva before insert on pts_hml.ordem_atividade for each row execute function pts_hml.d1_sessao_efetiva();
commit;

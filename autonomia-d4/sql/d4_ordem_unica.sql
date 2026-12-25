-- D4 · H-3 + S20-2 (parecer D3 98d7424) — PROPOSTA, NÃO APLICADA. Depende de d4_fila_classificada.sql e d4_central_seguro.sql.
-- REGRA: cada chave agente + tarefa + finalidade tem no máximo UMA ordem ativa, em QUALQUER rota e sem exceção de emissor.
-- Rotas que gravam ordem: MCP ordem_emitir, Edge pts-hml painel e agente, acionamento D4–D8 e RPC direta a pts_central. Todas terminam em
-- pts_hml.ordens; por isso a trava fica na tabela, nos dois caminhos que criam uma ordem ativa:
--   d4_ordem_unica               INSERT: recusa a nova se já houver ordem viva da chave (impedida conta: reabra ou cancele antes);
--   d4_ordem_unica_volta_a_viver UPDATE: recusa que uma ordem parada (impedida, vencida ou superada) volte a ser ativa enquanto outra
--                                da mesma chave está ativa (reabrir, ou o agente registrar fase numa ordem vencida).
-- Mudou em relação à v16: a ordem do Renato e a lista de conhecidas do M-4 NÃO passam mais como 2ª ordem viva. Para trocar a ordem em
-- curso, cancela-se a existente (classe cancelar) e emite-se a nova. Ordens de controle (reabrir/cancelar) não são ordens ativas.
-- Instalação FALHA FECHADA: se já houver duas ativas na mesma chave, nada é instalado e a mensagem lista os códigos.
-- A recusa é exceção P0001: a Edge pts-hml responde 422 com o motivo; toda a emissão é desfeita.
-- G-3: se as funções do D4 não existirem (volta parcial), os gatilhos avisam e deixam a Central funcionar.
-- Aditivo: 2 funções + 2 gatilhos; não altera função, tabela, política nem dado. Volta: sql/d4_ordem_unica_volta.sql.
begin;
lock table pts_hml.ordens in share row exclusive mode;   -- nenhuma emissão entre a conferência e a criação dos gatilhos
do $$ declare d text; begin
  select string_agg(l, E'\n') into d from (select chave || ': ' || string_agg(codigo || ' (' || estado || ')', ', ' order by id) l from pts_hml.d4_fila_classificada(now())
    where categoria in ('pendente_valida','em_andamento','duplicada','sem_validade_legado') group by chave having count(*) > 1) x;
  if d is not null then raise exception E'S20-2 NÃO INSTALADO: já há mais de uma ordem ativa na mesma chave; cancele as sobras antes:\n%', d; end if;
end $$;

create or replace function pts_hml.d4_ordem_unica() returns trigger language plpgsql security definer
set search_path = pts_hml, pg_temp as $$
declare k text; vivas text;
begin
  if to_regprocedure('pts_hml.d4_finalidade(text,text)') is null or to_regprocedure('pts_hml.d4_fila_classificada(timestamptz)') is null then
    raise warning 'd4_ordem_unica: funções do D4 ausentes (volta parcial); a trava de duplicidade está inativa — rode sql/d4_ordem_unica_volta.sql';
    return new;   -- G-3: nunca derruba a emissão oficial por dependência órfã
  end if;
  if new.tipo = 'controle' or new.estado in ('concluida','cancelada','recusada') then return new; end if;
  k := coalesce(new.para, '?') || '|' || coalesce(new.tarefa, '-') || '|' || pts_hml.d4_finalidade(new.texto, new.tipo);
  perform pg_advisory_xact_lock(hashtext('d4-chave:' || k));   -- a mesma trava de emitir_unico: a 2ª emissão espera a 1ª
  select string_agg(x.codigo || ' (' || x.categoria || ')', ', ' order by x.codigo) into vivas from pts_hml.d4_fila_classificada(now()) x
   where x.chave = k and x.categoria in ('pendente_valida','em_andamento','duplicada','impedida','sem_validade_legado');
  if vivas is not null then
    raise exception 'NÃO EMITIR: já há ordem viva com a mesma chave (%): %', k, vivas using errcode = 'P0001'; end if;
  return new;
end $$;

create or replace function pts_hml.d4_ordem_reativa() returns trigger language plpgsql security definer
set search_path = pts_hml, pg_temp as $$
declare k text; vivas text;
begin
  if to_regprocedure('pts_hml.d4_finalidade(text,text)') is null or to_regprocedure('pts_hml.d4_fila_classificada(timestamptz)') is null then return new; end if;   -- G-3
  if new.tipo = 'controle' then return new; end if;
  -- a ordem fica ATIVA com esta mudança? (com sessão, ou na fila dentro da validade)
  if not (new.estado in ('recebida','em_execucao') or (new.estado in ('pendente','acionada') and coalesce(new.expira_em > now(), true))) then return new; end if;
  k := coalesce(new.para, '?') || '|' || coalesce(new.tarefa, '-') || '|' || pts_hml.d4_finalidade(new.texto, new.tipo);
  -- já era ativa, na mesma chave → andamento normal (pendente → acionada → recebida → em_execucao), sem trava nem custo
  if k = coalesce(old.para, '?') || '|' || coalesce(old.tarefa, '-') || '|' || pts_hml.d4_finalidade(old.texto, old.tipo)
     and (old.estado in ('recebida','em_execucao') or (old.estado in ('pendente','acionada') and coalesce(old.expira_em > now(), true)
       and not exists (select 1 from pts_hml.ordens c where c.id > old.id and c.estado = 'concluida' and c.tipo <> 'controle' and c.para = old.para
                         and c.tarefa is not distinct from old.tarefa and pts_hml.d4_finalidade(c.texto, c.tipo) = pts_hml.d4_finalidade(old.texto, old.tipo)))) then return new; end if;
  perform pg_advisory_xact_lock(hashtext('d4-chave:' || k));
  select string_agg(x.codigo || ' (' || x.categoria || ')', ', ' order by x.codigo) into vivas from pts_hml.d4_fila_classificada(now()) x
   where x.chave = k and x.id <> new.id and x.categoria in ('pendente_valida','em_andamento','duplicada','sem_validade_legado');
  if vivas is not null then
    raise exception 'NÃO REATIVAR %: já há ordem ativa com a mesma chave (%): %', new.ordem_id, k, vivas using errcode = 'P0001'; end if;
  return new;
end $$;
revoke all on function pts_hml.d4_ordem_unica(), pts_hml.d4_ordem_reativa() from public, anon, authenticated;
drop trigger if exists d4_ordem_unica on pts_hml.ordens;
create trigger d4_ordem_unica before insert on pts_hml.ordens for each row execute function pts_hml.d4_ordem_unica();
drop trigger if exists d4_ordem_unica_volta_a_viver on pts_hml.ordens;
create trigger d4_ordem_unica_volta_a_viver before update of estado, expira_em, para, tarefa, texto, tipo on pts_hml.ordens for each row execute function pts_hml.d4_ordem_reativa();
commit;

-- só no laboratório: os ciclos da Central que rodam no HML e que a base do D4 não tem. Corpo lido no HML em 26/12 18:50Z, só leitura; sem dados.
update pts_hml.config set valor = '45' where chave = 'd3_parada_min';
insert into pts_hml.config (chave, valor) values ('d3_parada_min', '45'), ('central_prazo_agente', '{"desenvolvedor-3": {"prazo_sessao_min": 45, "sem_recebida_min": 25}}') on conflict (chave) do update set valor = excluded.valor;
create or replace function pts_hml._prazo_agente(p_agente text, p_chave text, p_padrao integer) returns integer language sql stable security definer set search_path to 'pts_hml', 'pg_temp' as $f$
  select coalesce(nullif((pts_hml.cfg('central_prazo_agente') -> p_agente ->> p_chave), '')::int, p_padrao) $f$;
-- central_ciclo do HML = v5.7 com o prazo por agente
do $$ declare d text := pg_get_functiondef('pts_hml.central_ciclo()'::regprocedure); begin
  if d not like '%_prazo_agente%' then d := replace(replace(d, 'make_interval(mins => prazo)', 'make_interval(mins => pts_hml._prazo_agente(o.para, ''prazo_sessao_min'', prazo))'), 'make_interval(mins => coalesce((v->>''sem_recebida'')::int, 5))', 'make_interval(mins => pts_hml._prazo_agente(o.para, ''sem_recebida_min'', coalesce((v->>''sem_recebida'')::int, 5)))'); execute d; end if;
  if d not like '%prazo_sessao_min%' or d not like '%sem_recebida_min%' then raise exception 'central_ciclo do laboratório não é a esperada'; end if; end $$;
create or replace function pts_hml.d1_vencida_ciclo() returns integer language plpgsql security definer set search_path to 'pts_hml', 'pg_temp' as $f$
declare o pts_hml.ordens; n int := 0; det text; espera int := coalesce((select intervalo_min from pts_hml.canais where agente = 'dev1-claude'), 10);
begin
  for o in select x.* from pts_hml.ordens x where x.para = 'dev1-claude' and x.tipo <> 'controle' and x.estado in ('recebida', 'em_execucao')
             and least(x.expira_em, (x.ord->>'expira_em')::timestamptz) <= now() - make_interval(mins => espera) order by x.id for update of x skip locked loop
    det := 'ordem ' || o.ordem_id || ' venceu em "' || o.estado || '" sem conclusão; o agente foi liberado e nada foi concluído. Para seguir: cancelar esta (assinado) e emitir outra';
    perform pts_hml._fase(o.id, o.para, 'impedimento', 'central: ' || det, null, 'central');
    insert into pts_hml.alertas (chave, tipo, agente, ordem, detalhe) values ('d1vencida:' || o.id, 'd1_ordem_vencida', o.para, o.id, det) on conflict (chave) do nothing;
    n := n + 1;
  end loop;
  return n;
end $f$;
create or replace function pts_hml.d3_parada_ciclo() returns integer language plpgsql security definer set search_path to 'pts_hml', 'pg_temp' as $f$
declare c record; o pts_hml.ordens; n int := 0; prazo int := coalesce((pts_hml.cfg('d3_parada_min'))::text::int, 45); det text; ciclo int;
begin
  for c in select x.id, x.tarefa from pts_hml.ordens x where x.para = 'desenvolvedor-3' and x.tipo <> 'controle' and (x.estado in ('recebida', 'em_execucao') or (x.estado = 'pendente' and not x.reacionar))
             and x.atualizada_em < now() - make_interval(mins => prazo) and exists (select 1 from pts_hml.acionamentos_central a where a.ordem = x.id) order by x.id loop
    perform 1 from pts_hml.tarefas t where t.id = c.tarefa for key share skip locked;
    continue when not found;
    select x.* into o from pts_hml.ordens x where x.id = c.id and (x.estado in ('recebida', 'em_execucao') or (x.estado = 'pendente' and not x.reacionar)) and x.atualizada_em < now() - make_interval(mins => prazo) for update skip locked;
    continue when not found;
    det := 'ordem ' || o.ordem_id || ' parada em "' || o.estado || '" há mais de ' || prazo || ' min; não foi disparada de novo. Para retomar: ordem assinada da classe reabrir';
    select count(*) into ciclo from pts_hml.ordem_atividade a where a.ordem = o.id and a.fase = 'retomada';
    perform pts_hml._fase(o.id, o.para, 'impedimento', 'central: ' || det, null, 'central');
    insert into pts_hml.alertas (chave, tipo, agente, ordem, detalhe) values ('d3parada:' || o.id || ':' || ciclo, 'd3_ordem_parada', o.para, o.id, det) on conflict (chave) do nothing;
    if not exists (select 1 from pts_hml.decisoes where tarefa = o.tarefa and motivo = 'agente_parado' and decidido_em is null) then
      insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (o.tarefa, 'agente_parado', det); end if;
    n := n + 1;
  end loop;
  return n;
end $f$;

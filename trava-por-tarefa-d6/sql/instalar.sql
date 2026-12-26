-- D6 · trava por tarefa: D1 e D2 nunca com a mesma tarefa em execução ao mesmo tempo. NÃO APLICADO: só com ordem do Renato.
-- Só acrescenta: 1 função e 2 gatilhos em pts_hml.ordens. Não muda dado, função existente, fila, janela, limite nem nada do D8.
-- Volta: reverter.sql. Conferência (só leitura): conferir.sql.
begin;
set local lock_timeout = '5s';
do $$ declare c text; begin
  if to_regprocedure('pts_hml.d6_trava_tarefa()') is not null then raise exception 'PARAR: a trava por tarefa já está instalada'; end if;
  foreach c in array array['ordem_id','para','tarefa','tipo','estado','expira_em'] loop
    if not exists (select 1 from pg_attribute where attrelid = to_regclass('pts_hml.ordens') and attname = c and not attisdropped) then raise exception 'PARAR: pts_hml.ordens sem a coluna %', c; end if; end loop;
end $$;
lock table pts_hml.ordens in share row exclusive mode;   -- ninguém emite entre a conferência abaixo e a criação dos gatilhos
do $$ declare v text; begin
  select string_agg(a.tarefa || ': ' || a.ordem_id || ' e ' || b.ordem_id, '; ') into v from pts_hml.ordens a join pts_hml.ordens b on b.tarefa = a.tarefa and a.para = 'dev1-claude' and b.para = 'desenvolvedor-2'
   where a.tipo = 'executar' and b.tipo = 'executar'
     and (a.estado in ('recebida','em_execucao') or (a.estado in ('pendente','acionada') and coalesce(a.expira_em, 'infinity') > now()))
     and (b.estado in ('recebida','em_execucao') or (b.estado in ('pendente','acionada') and coalesce(b.expira_em, 'infinity') > now()));
  if v is not null then raise exception 'PARAR: D1 e D2 já estão com a mesma tarefa (%): conclua ou cancele uma das ordens antes', v; end if;
end $$;

create function pts_hml.d6_trava_tarefa() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $f$
declare v text;
begin
  if new.tipo is distinct from 'executar' or new.para is null or new.para not in ('dev1-claude','desenvolvedor-2') then return new; end if;
  -- ocupa a tarefa: com sessão (mesmo vencida, porque a sessão pode estar viva) ou na fila dentro da validade
  if not (new.estado in ('recebida','em_execucao') or (new.estado in ('pendente','acionada') and coalesce(new.expira_em, 'infinity') > now())) then return new; end if;
  -- já ocupava antes desta mudança: andamento normal, sem trava nem custo
  if tg_op = 'UPDATE' then
    if old.tipo = 'executar' and old.para = new.para and old.tarefa = new.tarefa and (old.estado in ('recebida','em_execucao') or new.estado in ('pendente','acionada') and new.expira_em is not distinct from old.expira_em)
       and (old.estado in ('recebida','em_execucao') or (old.estado in ('pendente','acionada') and coalesce(old.expira_em, 'infinity') > now())) then return new; end if;
  end if;
  if tg_op = 'INSERT' then perform 1 from pts_hml.tarefas where id = new.tarefa for key share; end if;
  perform pg_advisory_xact_lock(hashtext('d6-tarefa:' || new.tarefa));   -- dois pedidos ao mesmo tempo: o segundo espera e vê o primeiro
  select o.ordem_id || ' de ' || o.para into v from pts_hml.ordens o
   where o.tarefa = new.tarefa and o.tipo = 'executar' and o.para in ('dev1-claude','desenvolvedor-2') and o.para <> new.para
     and (o.estado in ('recebida','em_execucao') or (o.estado in ('pendente','acionada') and coalesce(o.expira_em, 'infinity') > now())) order by o.id limit 1;
  if v is not null then
    raise exception '%: TAREFA OCUPADA (%) pela ordem %. Espere ela terminar ou cancele-a', case when tg_op = 'INSERT' then 'NÃO EMITIR' else 'NÃO REATIVAR ' || new.ordem_id end, new.tarefa, v using errcode = 'P0001'; end if;
  return new;
end $f$;
revoke all on function pts_hml.d6_trava_tarefa() from public, anon, authenticated, service_role;
create trigger d6_trava_tarefa before insert on pts_hml.ordens for each row execute function pts_hml.d6_trava_tarefa();
create trigger d6_trava_tarefa_volta_a_viver before update of estado, expira_em, para, tarefa, tipo on pts_hml.ordens for each row execute function pts_hml.d6_trava_tarefa();
commit;

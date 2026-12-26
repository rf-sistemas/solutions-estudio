-- LABORATÓRIO. PROPOSTA, NÃO APLICAR. Uma execução viva por tarefa, seja qual for o desenvolvedor: a segunda ordem "executar" espera a primeira terminar.
create or replace function pts_hml.d6_lab_trava_tarefa() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $f$
declare v text; begin
  if new.tipo is distinct from 'executar' then return new; end if;
  perform pg_advisory_xact_lock(hashtext('d6-tarefa:' || new.tarefa));
  select ordem_id || ' (' || para || ')' into v from ordens where tarefa = new.tarefa and tipo = 'executar' and ordem_id is distinct from new.ordem_id
     and estado in ('pendente','acionada','recebida','em_execucao') and coalesce(expira_em, now() + interval '1 day') > now() limit 1;
  if v is not null then raise exception 'TAREFA OCUPADA: %', v using errcode = 'P0001'; end if;
  return new; end $f$;
create trigger d6_lab_trava_tarefa before insert on pts_hml.ordens for each row execute function pts_hml.d6_lab_trava_tarefa();

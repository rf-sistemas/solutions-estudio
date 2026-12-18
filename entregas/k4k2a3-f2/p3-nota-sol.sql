-- K4K2A3 · P-3 do parecer D3 (piloto SOL @ef7ae54): PROPOSTA, NÃO APLICADA. Com 'sol' no escopo, o D1 gravaria nota em QUALQUER
-- tarefa sol. Este gatilho fecha isso SÓ no projeto sol: evento gravado por emissor de AGENTE (sem poder humano nem de orquestração)
-- numa tarefa sol tem de ter como ator o executor OU o revisor DAQUELA tarefa. Orquestrador/Joana (solutions-estudio) e o humano
-- seguem como hoje; os projetos teste e iap não mudam. v2 (I7): o AUDITOR (agente em agentes_auditores, gravando pelo seu
-- próprio emissor, sem poderes) também grava — é o parecer do D3 sobre a entrega sol, que não é executor nem revisor. Aplicar só com decisão do Renato, junto com proposta-escopo-sol.sql e
-- DEPOIS dela. Idempotente. Volta: p3-nota-sol-volta.sql.
begin;
create or replace function pts_hml._evento_sol_participante() returns trigger language plpgsql security definer
set search_path = pts_hml, pg_temp as $$
declare t pts_hml.tarefas; e pts_hml.emissores;
begin
  select * into t from pts_hml.tarefas where id = new.tarefa;
  if t.projeto is distinct from 'sol' then return new; end if;
  select * into e from pts_hml.emissores where id = new.emissor;
  if e.id is null or e.pode_humano or e.pode_orquestrar then return new; end if;   -- humano e orquestração: regra de hoje
  if pts_hml.e_auditor(new.por) and e.agentes = array[new.por] then return new; end if;   -- I7: auditor independente pelo próprio emissor
  if new.por is distinct from t.executor and new.por is distinct from t.revisor then
    raise exception 'P-3: no projeto sol, % só grava em tarefa em que é executor ou revisor (tarefa %: executor %, revisor %)',
      new.por, t.id, coalesce(t.executor, '-'), coalesce(t.revisor, '-') using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function pts_hml._evento_sol_participante() from public, anon, authenticated;
drop trigger if exists evento_sol_participante on pts_hml.eventos;
create trigger evento_sol_participante before insert on pts_hml.eventos for each row execute function pts_hml._evento_sol_participante();
commit;

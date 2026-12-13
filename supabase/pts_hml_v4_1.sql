-- PTS 1.2 · registro de homologação — v4.1 (OD 011). Correção achada no teste REAL do revisor automático (13/12/2026):
-- o aviso do revisor ao executor (item "informar") era fechado junto com os demais itens quando a tarefa mudava de estado
-- (reprovação → erro), antes de o motor entregá-lo. Agora o "informar" só fecha quando a tarefa termina
-- (aprovada, rejeitada, publicada ou cancelada); os itens de trabalho continuam fechando como antes.
create or replace function pts_hml.caixa_fecha_por_estado() returns trigger language plpgsql as $$
begin
  if new.estado in ('aguardando_aprovacao','aprovada','rejeitada','publicada','cancelada','erro') and new.estado is distinct from old.estado then
    update pts_hml.caixa set recebido_em = now(), encerrado = 'tarefa em ' || new.estado
     where tarefa = new.id and recebido_em is null
       and (motivo <> 'informar' or new.estado in ('aprovada','rejeitada','publicada','cancelada'));
  end if;
  return new;
end $$;
alter function pts_hml.caixa_fecha_por_estado() set search_path = pts_hml, extensions, pg_catalog;
revoke all on function pts_hml.caixa_fecha_por_estado() from public, anon, authenticated;

-- Mesmo achado, segunda causa: o item "corrigir" que nasce da reprovação SUBSTITUÍA o aviso do revisor (mesmo agente e tarefa).
-- O recado entre agentes (item "informar" com remetente, dados.de) não substitui nem é substituído por item de trabalho.
create or replace function pts_hml.caixa_substitui() returns trigger language plpgsql as $$
begin
  if not (new.motivo = 'informar' and new.dados ? 'de') then
    update pts_hml.caixa set recebido_em = now(), encerrado = 'substituido pelo item ' || new.id
     where tarefa = new.tarefa and agente = new.agente and recebido_em is null and id <> new.id
       and not (motivo = 'informar' and dados ? 'de');
  end if;
  -- entrega pronta para revisão também avisa a auditoria independente, se configurada (ela só lê e testa, R-PTS-09)
  if new.motivo = 'auditar' and pts_hml.cfg('agente_auditoria') is not null and (pts_hml.cfg('agente_auditoria') #>> '{}') <> new.agente then
    insert into pts_hml.caixa (agente, tarefa, motivo, dados) values (pts_hml.cfg('agente_auditoria') #>> '{}', new.tarefa, 'informar',
      jsonb_build_object('aviso','entrega pronta para auditoria independente', 'item_revisor', new.id));
  end if;
  return new;
end $$;
alter function pts_hml.caixa_substitui() set search_path = pts_hml, extensions, pg_catalog;
revoke all on function pts_hml.caixa_substitui() from public, anon, authenticated;

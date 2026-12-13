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

-- K4K2A3 · I7: PROPOSTA (NÃO APLICADA) para o D3 auditar o piloto SOL. Só acrescenta o projeto 'sol' ao emissor d3-hml.
-- Não cria agente, token, chave, canal ou política; não dá poder humano nem de orquestração; não mexe na validade (expira_em);
-- não toca projeto de cliente (mr). Aplicar só com decisão do Renato, DEPOIS de proposta-escopo-sol.sql e de p3-nota-sol.sql
-- (v3, com a exceção do auditor e a guarda de criação I7-1). BLOQUEADO até o aceite do Renato e do D3 (C4-1 no canal). Recusa (aborta tudo) se o estado não for o esperado. Idempotente. Volta: volta-escopo-d3-sol.sql.
begin;
do $$
declare r record;
begin
  if not exists (select 1 from jsonb_array_elements_text(pts_hml.cfg('projetos_hml')) x where x = 'sol') then
    raise exception 'I7: sol não está em projetos_hml — nada feito'; end if;
  if not pts_hml.e_auditor('desenvolvedor-3') then raise exception 'I7: desenvolvedor-3 não é auditor — nada feito'; end if;
  select id, projetos, agentes, pode_humano, pode_orquestrar, ativo, expira_em into r from pts_hml.emissores where id = 'd3-hml' for update;
  if r.id is null then raise exception 'I7: emissor d3-hml não existe'; end if;
  if r.pode_humano or r.pode_orquestrar then raise exception 'I7: d3-hml tem poder humano/orquestração — corrigir antes'; end if;
  if r.agentes <> array['desenvolvedor-3'] then raise exception 'I7: d3-hml com agentes inesperados %', r.agentes; end if;
  if not r.ativo then raise exception 'I7: d3-hml inativo — nada feito'; end if;
  if r.expira_em is not null and r.expira_em <= now() then raise exception 'I7: d3-hml expirado em % — renovar é decisão à parte', r.expira_em; end if;
  if 'sol' = any(r.projetos) then raise notice 'I7: d3-hml já tem sol (nada a fazer)'; return; end if;
  if r.projetos <> array['teste'] then raise exception 'I7: d3-hml com projetos inesperados % (esperado {teste})', r.projetos; end if;
  if not exists (select 1 from pg_trigger where tgname = 'evento_sol_participante') or not exists (select 1 from pg_trigger where tgname = 'tarefa_sol_so_painel') then
    raise exception 'I7: aplicar antes o P-3 v3 (p3-nota-sol.sql: anotação E criação de tarefa sol) — sem ele o escopo sol ficaria sem trava'; end if;
  update pts_hml.emissores set projetos = array['teste', 'sol'] where id = 'd3-hml';
  raise notice 'I7: d3-hml {teste} → {teste,sol}';
end $$;
commit;

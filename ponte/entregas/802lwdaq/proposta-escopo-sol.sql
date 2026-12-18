-- ORD-20261218-802LWDAQ · PROPOSTA (NÃO APLICADA) de menor privilégio para o piloto SOL em homologação.
-- Só acrescenta o projeto 'sol' aos emissores dev1-claude e revisor-auto. Não cria agente, token, chave, canal ou política;
-- não dá poder humano nem de orquestração; não toca projeto de cliente (mr). Aplicar só com decisão do Renato, depois do parecer D3.
-- Recusa (aborta tudo) se o estado atual não for o esperado. Idempotente. Volta: volta-escopo-sol.sql.
begin;
do $$
declare r record; n int := 0;
begin
  if not exists (select 1 from jsonb_array_elements_text(pts_hml.cfg('projetos_hml')) x where x = 'sol') then
    raise exception 'piloto SOL: sol não está em projetos_hml — nada feito'; end if;
  for r in select id, projetos, agentes, pode_humano, pode_orquestrar, ativo from pts_hml.emissores
            where id in ('dev1-claude', 'revisor-auto') for update loop
    if r.pode_humano or r.pode_orquestrar then raise exception 'piloto SOL: % tem poder humano/orquestração — corrigir antes', r.id; end if;
    if r.agentes <> array[r.id] then raise exception 'piloto SOL: % com agentes inesperados %', r.id, r.agentes; end if;
    if 'sol' = any(r.projetos) then raise notice 'piloto SOL: % já tem sol (nada a fazer)', r.id; continue; end if;
    if r.projetos <> array['teste'] then raise exception 'piloto SOL: % com projetos inesperados % (esperado {teste})', r.id, r.projetos; end if;
    update pts_hml.emissores set projetos = array['teste', 'sol'] where id = r.id;
    raise notice 'piloto SOL: % {teste} → {teste,sol}', r.id; n := n + 1;
  end loop;
  raise notice 'piloto SOL: % emissor(es) alterado(s)', n;
end $$;
commit;

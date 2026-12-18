-- ORD-20261218-802LWDAQ · VOLTA da proposta-escopo-sol.sql: devolve dev1-claude e revisor-auto a {teste}.
-- Recusa se houver tarefa do projeto sol ainda aberta com esses agentes (encerrar ou reatribuir antes).
begin;
do $$
declare r record;
begin
  if exists (select 1 from pts_hml.tarefas where projeto = 'sol' and (executor in ('dev1-claude','revisor-auto') or revisor in ('dev1-claude','revisor-auto'))
              and estado not in ('publicada','rejeitada','cancelada')) then
    raise exception 'volta recusada: há tarefa sol aberta com dev1-claude/revisor-auto'; end if;
  for r in select id, projetos from pts_hml.emissores where id in ('dev1-claude', 'revisor-auto') for update loop
    if r.projetos = array['teste'] then raise notice 'volta: % já em {teste}', r.id; continue; end if;
    if r.projetos <> array['teste', 'sol'] then raise exception 'volta: % com projetos inesperados %', r.id, r.projetos; end if;
    update pts_hml.emissores set projetos = array['teste'] where id = r.id;
    raise notice 'volta: % {teste,sol} → {teste}', r.id;
  end loop;
end $$;
commit;

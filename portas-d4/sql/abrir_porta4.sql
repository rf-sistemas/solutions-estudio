-- PORTAS/1 · abre a PORTA 4: tarefa do projeto mr na homologação, com entrega só em rf-sistemas/contas-por-empresa. SÓ com decisão do Renato.
-- Libera a homologação, a lista da Joana e três emissores: o que cria a tarefa (solutions-estudio) e os do D1 e do D3, que registram a entrega e o parecer. Sem eles o registro responde 404.
do $p$ begin
  if to_regprocedure('pts_hml.d4_pode(jsonb)') is null or pts_hml.d4_repos_do_projeto('mr') is distinct from array['rf-sistemas/contas-por-empresa'] then raise exception 'PARAR: instale 01 e 02 antes'; end if;
  if (select count(*) from pts_hml.emissores where id in ('solutions-estudio', 'dev1-claude', 'd3-hml') and ativo) <> 3 then raise exception 'PARAR: emissor solutions-estudio, dev1-claude ou d3-hml ausente ou desligado'; end if;
end $p$;
update pts_hml.config set valor = valor || '["mr"]' where chave = 'projetos_hml' and not valor ? 'mr';
insert into pts_hml.config (chave, valor) values ('d4_portas', '{}') on conflict (chave) do nothing;
update pts_hml.config set valor = jsonb_set(valor, '{projetos}', '["mr"]') where chave = 'd4_portas';
update pts_hml.emissores set projetos = projetos || '{mr}' where id in ('solutions-estudio', 'dev1-claude', 'd3-hml') and not 'mr' = any(projetos);

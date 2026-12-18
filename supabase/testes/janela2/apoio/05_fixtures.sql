-- Fixtures do teste local (PG16): agente/emissor/canal do D1 como no real (canal ligado só pela janela), uma tarefa e a janela.
-- Só no banco de teste descartável.
insert into pts_hml.emissores (id, nome, agentes, projetos, ativo) values ('dev1-claude', 'D1 (teste)', array['dev1-claude'], array['teste','sol'], true) on conflict (id) do nothing;
insert into pts_hml.agentes (id, emissor, modo) values ('dev1-claude', 'dev1-claude', 'manual') on conflict (id) do nothing;
insert into pts_hml.canais (agente, tipo, emissor, intervalo_min, limite_dia, ativo) values ('dev1-claude', 'claude_code_api', 'dev1-claude', 10, 12, false)
  on conflict (agente) do update set emissor = excluded.emissor, tipo = excluded.tipo;
update pts_hml.canais set emissor = 'd3-hml' where agente = 'desenvolvedor-3';
set session_replication_role = replica;   -- só para semear a tarefa sem o fluxo de envelope (fora do escopo deste teste)
insert into pts_hml.tarefas (id, projeto, ambiente, emissor, corpo_sha256, envelope, estado, seq, executor, revisor, camada, processamento, peso)
  values ('TSK-20261213-DEV102', 'teste', 'homologacao', 'solutions-estudio', repeat('0', 64), '{}'::jsonb, 'criada', 0, 'dev1-claude', 'desenvolvedor-3', 'x', 'x', 1)
  on conflict (id) do nothing;
set session_replication_role = origin;
insert into pts_hml.config (chave, valor) values ('central_tarefa_ancora', '"TSK-20261213-DEV102"'::jsonb) on conflict (chave) do update set valor = excluded.valor;
-- um evento antigo do D1 (para o teste A6: evento anterior à pergunta não serve de resposta)
select pts_hml.registrar_evento('dev1-claude', 'TSK-20261213-DEV102', 1, 'dev1-claude', now(), '{"tipo":"nota","texto":"[D1] nota antiga"}'::jsonb, null);

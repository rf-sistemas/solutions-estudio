-- só no laboratório: duas tarefas do D1 e o canal dele, para a Edge v31 emitir e acionar
set session_replication_role = replica;
insert into pts_hml.tarefas (id, projeto, ambiente, emissor, corpo_sha256, envelope, estado, seq, executor, revisor, camada, processamento, peso)
  select t, 'teste', 'homologacao', 'solutions-estudio', repeat('0', 64), '{}', 'criada', 0, 'dev1-claude', 'desenvolvedor-3', 'x', 'x', 1 from unnest(array['TSK-20261213-DEV102', 'TSK-20261224-FORAES']) t on conflict (id) do nothing;
update pts_hml.canais set ativo = true, limite_dia = 24 where agente = 'dev1-claude';

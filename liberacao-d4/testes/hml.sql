-- estado do HML lido em 28/12 (só o que as portas usam); chave de selo fictícia
delete from pts_hml.emissores; delete from pts_hml.agentes;
insert into pts_hml.emissores (id, nome, ativo, agentes, projetos, pode_humano, pode_orquestrar, expira_em) values
 ('d2-hml', 'D2', true, '{desenvolvedor-2}', '{teste,sol,iap}', false, false, now() + interval '90 days'), ('ia-propria', 'IAP', true, '{ia-propria}', '{teste,iap,sol}', false, false, null),
 ('solutions-estudio', 'Estúdio', true, '{orquestrador,joana,motor-solutions}', '{teste,iap,sol}', false, true, null), ('revisor-auto', 'Revisor', true, '{revisor-auto}', '{teste}', false, false, null),
 ('solutions-estudio-operador', 'Operador humano do Estúdio (Renato)', true, '{}', '{teste,iap,sol}', true, false, null),
 ('dev1-claude', 'D1', true, '{dev1-claude}', '{teste}', false, false, now() + interval '15 days'), ('d3-hml', 'D3', true, '{desenvolvedor-3}', '{teste}', false, false, now() + interval '3 days');
insert into pts_hml.agentes (id, emissor, modo, ativo) values ('motor-solutions', 'solutions-estudio', 'manual', false), ('dev1-claude', 'dev1-claude', 'manual', true), ('ia-propria', 'ia-propria', 'manual', true),
 ('desenvolvedor-2', 'd2-hml', 'manual', true), ('revisor-auto', 'revisor-auto', 'manual', true), ('desenvolvedor-3', 'd3-hml', 'manual', false);
insert into pts_hml.chaves (emissor, chave_id, vault_nome) values ('solutions-estudio', 'k1', 'selo-bancada'); select vault.create_secret('chave-ficticia-da-bancada', 'selo-bancada');
insert into pts_hml.config (chave, valor) values ('limite_tentativas', '3'), ('janela_relogio_min', '15'), ('agente_auditoria', '"desenvolvedor-3"') on conflict (chave) do nothing;
-- a suíte do D1 conta as tarefas criadas em bancada.chamadas: aqui quem anota é a tarefa REAL, com os dados do envelope
create function bancada.anota_tarefa() returns trigger language plpgsql as $$ begin
  insert into bancada.chamadas (fn, op, p) values ('pts_hml_joana', 'criar', jsonb_build_object('projeto', new.projeto, 'executor', new.executor, 'descricao', new.envelope #>> '{tarefa,descricao}', 'tarefa', new.id)); return null; end $$;
create trigger bancada_anota after insert on pts_hml.tarefas for each row execute function bancada.anota_tarefa();
insert into pts_hml.config (chave, valor) values ('humanos', '["renato"]') on conflict (chave) do update set valor = excluded.valor;   -- quem decide; na bancada, nome fictício

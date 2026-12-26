-- só no laboratório: o que o HML tem e o banco descartável não tem, com os números lidos no HML em 26/12 (janela, limites, intervalos). Dados fictícios.
create table if not exists public.mcp_log (user_id uuid, ferramenta text, quando timestamptz, ok boolean); truncate public.mcp_log;
insert into auth.users (id, email) values ('a0000000-0000-4000-8000-0000000000cc', 'joana@ficticio.test') on conflict (id) do nothing;
insert into public.mcp_acessos (user_id, nome, papel, ativo) values ('a0000000-0000-4000-8000-0000000000cc', 'Joana', 'joana', true) on conflict (user_id) do update set papel = 'joana', ativo = true;
create table net.pedidos (id bigserial primary key, url text, body jsonb);   -- o pg_net guarda o pedido e o teste entrega
create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as $$ insert into net.pedidos (url, body) values ($1, $2) returning id $$;
set session_replication_role = replica;
delete from pts_hml.janelas; delete from prova_eventos.dev_fila; delete from prova_eventos.envios; delete from prova_eventos.assinaturas; delete from pts_hml.acionamentos_central; delete from pts_hml.ordem_atividade; delete from pts_hml.ordens; delete from pts_hml.decisoes;
insert into pts_hml.tarefas (id, projeto, ambiente, emissor, corpo_sha256, envelope, estado, seq, executor, revisor, camada, processamento, peso, criado_em)
  select 'TSK-20261226-LAB00' || n, 'teste', 'homologacao', 'solutions-estudio', repeat('0', 64), '{}', 'atribuida', 1, 'dev1-claude', 'desenvolvedor-3', 'x', 'x', 1, now() - interval '5 days' from generate_series(1, 3) n;
update pts_hml.emissores set ativo = true, expira_em = null where id in ('dev1-claude', 'd3-hml');
update pts_hml.canais set ativo = true, tipo = 'claude_code_api', limite_dia = case agente when 'dev1-claude' then 12 else 6 end, intervalo_min = case agente when 'dev1-claude' then 10 else 30 end where agente in ('dev1-claude', 'desenvolvedor-3');
update pts_hml.config set valor = jsonb_set(jsonb_set(jsonb_set(valor, '{desenvolvedor-3,bloqueado}', 'false'), '{desenvolvedor-3,teto_24h}', '24'), '{dev1-claude,teto_24h}', '24') where chave = 'central_politica';

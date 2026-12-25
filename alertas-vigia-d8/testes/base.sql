-- só no laboratório: o pg_net guarda o pedido, e os logins fictícios de quem usa a tela
create table net.pedidos (id bigserial primary key, url text, body jsonb);
create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as $$ insert into net.pedidos (url, body) values ($1, $2) returning id $$;
create table if not exists public.mcp_log (user_id uuid, ferramenta text, quando timestamptz, ok boolean); truncate public.mcp_log;
insert into auth.users (id, email) values ('a0000000-0000-4000-8000-0000000000aa', 'renato@ficticio.test'), ('a0000000-0000-4000-8000-0000000000bb', 'outra@ficticio.test'), ('a0000000-0000-4000-8000-0000000000cc', 'joana@ficticio.test') on conflict (id) do update set email = excluded.email;
insert into public.operadores (email, nome, ativo) values ('renato@ficticio.test', 'Renato', true), ('outra@ficticio.test', 'Outra pessoa', true) on conflict (email) do update set ativo = true;
insert into pts_hml.config (chave, valor) values ('humanos_email', '{"renato.couto":"renato@ficticio.test"}'), ('d7_vigia', '{"ligado": true, "cota_hora": 60}') on conflict (chave) do update set valor = excluded.valor;
insert into public.mcp_acessos (user_id, nome, papel, ativo) values ('a0000000-0000-4000-8000-0000000000cc', 'Joana', 'joana', true) on conflict (user_id) do update set papel = 'joana', ativo = true;
update pts_hml.emissores set expira_em = null;
set session_replication_role = replica; delete from pts_hml.janelas; delete from pts_hml.alertas; delete from prova_eventos.dev_fila; delete from prova_eventos.envios; delete from prova_eventos.assinaturas;
-- D6 liberado, como no piloto: a vigia só olha a credencial de quem está liberado
update pts_hml.config set valor = jsonb_set(valor, '{desenvolvedor-6,bloqueado}', 'false') where chave = 'central_politica';

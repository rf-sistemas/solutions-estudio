-- Pessoas FICTÍCIAS: ana (projeto teste), bruno (projeto sol), caio (operador sem cadastro). "fora" não é operador. Só em banco descartável.
insert into auth.users (id, email) values ('a0000000-0000-4000-8000-00000000000a','ana@ficticio.test'), ('b0000000-0000-4000-8000-00000000000b','bruno@ficticio.test'),
  ('c0000000-0000-4000-8000-00000000000c','caio@ficticio.test'), ('d0000000-0000-4000-8000-00000000000d','fora@ficticio.test');
insert into public.operadores (email, nome) values ('ana@ficticio.test','Ana'), ('bruno@ficticio.test','Bruno'), ('caio@ficticio.test','Caio');
insert into public.projetos (id, sigla, nome, codigo, repo) values ('teste','TST','Projeto de teste','TST','x/teste'), ('sol','SOL','Solutions Estúdio','SOL','x/sol') on conflict (id) do update set nome = excluded.nome;
set session_replication_role = replica;
insert into pts_hml.agentes (id, emissor, modo) values ('desenvolvedor-2','dev1-claude','manual'), ('desenvolvedor-3','dev1-claude','manual') on conflict (id) do nothing;
insert into estudio_joana.acessos (projeto, pessoa, papel, autorizado_por, corpo, assinatura)
  select x.projeto, x.pessoa, x.papel, 'renato.couto', x.corpo, jsonb_build_object('credencial', repeat('c', 20), 'autenticador', repeat('a', 60), 'assinatura', repeat('s', 80),
    'cliente', estudio_joana._b64u(convert_to(jsonb_build_object('type', 'webauthn.get', 'challenge', estudio_joana._b64u(sha256(convert_to(x.corpo, 'UTF8'))))::text, 'UTF8')))
  from (select projeto, pessoa::uuid, papel, 'ESTUDIO-CADASTRO/1 acesso ' || projeto || ' ' || pessoa || ' ' || papel || ' 2026-12-23T00:00:00Z' corpo
          from (values ('teste','a0000000-0000-4000-8000-00000000000a','leitura'), ('sol','b0000000-0000-4000-8000-00000000000b','dono')) v(projeto, pessoa, papel)) x;
set session_replication_role = origin;

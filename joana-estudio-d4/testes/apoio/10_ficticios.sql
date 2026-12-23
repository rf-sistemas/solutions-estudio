-- D4 · Demanda nº 20 — dados FICTÍCIOS, só no Postgres descartável. Nenhuma pessoa, projeto ou cliente real.
insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-00000000a001', 'ana.ficticia@exemplo.invalid'),
  ('00000000-0000-4000-a000-00000000b002', 'bruno.ficticio@exemplo.invalid'),
  ('00000000-0000-4000-a000-00000000c003', 'carla.ficticia@exemplo.invalid')
  on conflict (id) do nothing;
insert into public.projetos (id, sigla, nome, codigo, repo, ativo) values
  ('teste', 'TST', 'Projeto interno de teste (fictício)', 'TST', 'rf-sistemas/solutions-tests', true),
  ('demo-cliente', 'DMC', 'Cliente de demonstração (fictício)', 'DMC', 'exemplo/inexistente', true),
  ('arquivado-ficticio', 'ARQ', 'Projeto arquivado (fictício)', 'ARQ', 'exemplo/arquivado', false)
  on conflict (id) do nothing;
-- a Joana (login fictício) liberada no MCP, como no real
insert into public.mcp_acessos (user_id, nome, ativo) values ('00000000-0000-4000-a000-00000000d004', 'Joana (fictícia)', true) on conflict do nothing;

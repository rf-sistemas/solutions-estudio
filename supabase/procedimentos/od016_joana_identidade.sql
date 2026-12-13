-- OD 016 · C-05 — identidade EXCLUSIVA da Joana (homologação). Sem privilégio administrativo.
-- Pré-requisito (Renato, painel do Supabase → Authentication → Users → Add user / Invite): criar o usuário da Joana
-- com um e-mail que o Renato controla. Ele NÃO é operador (public.operadores): não lê tabelas do Estúdio pela API
-- (políticas ler_operador → sou_operador), não entra no painel de homologação (403) e não decide nada.
-- O que este procedimento faz: libera esse login SÓ no MCP do Estúdio, com papel 'joana'
-- (ordem_emitir assina como Joana; as demais ferramentas seguem os limites do MCP: 60 chamadas/hora, registro em mcp_log).
-- O login do Renato e a conexão atual do ChatGPT NÃO são alterados.
-- Uso: trocar <EMAIL_DA_JOANA> e rodar no SQL do projeto solutions-estudio (homologação).
insert into public.mcp_acessos (user_id, ativo, papel)
select u.id, true, 'joana' from auth.users u
 where lower(u.email) = lower('<EMAIL_DA_JOANA>')
   and not exists (select 1 from public.operadores o where lower(o.email) = lower(u.email))   -- nunca um operador
on conflict (user_id) do update set ativo = true, papel = 'joana';
-- conferência: deve listar o Renato (papel renato) e a Joana (papel joana), e nenhum operador com papel joana
select u.email, a.ativo, a.papel, exists (select 1 from public.operadores o where lower(o.email) = lower(u.email)) operador
  from public.mcp_acessos a join auth.users u on u.id = a.user_id order by a.papel;
-- reversão: delete from public.mcp_acessos where papel = 'joana';

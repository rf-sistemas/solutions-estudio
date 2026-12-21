-- Volta da v1.3: regras da v1.1 de volta (respondida = qualquer resposta depois da mensagem), trava sem login, sem a chave login_mcp.
-- As concessões explícitas ao service_role ficam (são o padrão do Supabase). Rodar com a função v1.2 (sem responde_a) já no ar.
begin;
create or replace function joana_memoria._respondida(p_protocolo text, p_seq bigint) returns boolean language sql stable security definer
  set search_path = joana_memoria, public, pg_temp as $$
  select exists (select 1 from estudio_joana.eventos e where e.protocolo = p_protocolo and e.seq > p_seq and e.tipo = 'resposta_joana') $$;
do $$ declare d text := pg_get_functiondef('public.joana_integral(text,jsonb)'::regprocedure);
  velho constant text := 'if exists (select 1 from estudio_joana.eventos where protocolo = pd.protocolo and seq > e.seq and tipo = ''resposta_joana'') then';
  novo constant text := 'if joana_memoria._respondida(pd.protocolo, e.seq) then';
begin if position(novo in d) > 0 then execute replace(d, novo, velho); end if; end $$;
do $$ declare d text := pg_get_functiondef('public.joana_integral_trava(text,jsonb)'::regprocedure);
  velho constant text := '''ferramentas'', coalesce((cfg(''ferramentas'') #>> ''{}'')::boolean, false)';
  novo constant text := '''login_mcp'', cfg(''login_mcp'') #>> ''{}'', ''ferramentas'', coalesce((cfg(''ferramentas'') #>> ''{}'')::boolean, false)';
begin if position(novo in d) > 0 then execute replace(d, novo, velho); end if; end $$;
drop function if exists joana_memoria._idem(text, bigint);
delete from joana_memoria.config where chave = 'login_mcp';
commit;

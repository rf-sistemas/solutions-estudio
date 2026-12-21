-- volta da C-3 (laboratório): a regra da v1.1 do D1 como está (qualquer resposta depois da mensagem)
create or replace function joana_memoria._respondida(p_protocolo text, p_seq bigint) returns boolean language sql stable security definer
  set search_path = joana_memoria, public, pg_temp as $$
  select exists (select 1 from estudio_joana.eventos e where e.protocolo = p_protocolo and e.seq > p_seq and e.tipo = 'resposta_joana') $$;
do $$ declare d text := pg_get_functiondef('public.joana_integral(text,jsonb)'::regprocedure);
  velho constant text := 'if exists (select 1 from estudio_joana.eventos where protocolo = pd.protocolo and seq > e.seq and tipo = ''resposta_joana'') then';
  novo constant text := 'if joana_memoria._respondida(pd.protocolo, e.seq) then';
begin if position(novo in d) > 0 then execute replace(d, novo, velho); end if; end $$;

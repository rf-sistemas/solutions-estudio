-- SÓ BANCADA: o prazo por agente que está no HML e não está neste repositório. _prazo_agente: md5 do corpo igual ao lido no HML em 19/12 (d8c5dc7edd5c44d3e44d0ff43979aac8).
-- central_ciclo: a v5.7 com as duas trocas descritas na mesma leitura. O md5 do HML (b847cf5a…) NÃO foi reproduzido: a redação exata das trocas não está no repositório.
begin;
create or replace function pts_hml._prazo_agente(p_agente text, p_chave text, p_padrao integer) returns integer language sql stable security definer set search_path to 'pts_hml', 'pg_temp' as $function$
  select coalesce(nullif((pts_hml.cfg('central_prazo_agente') -> p_agente ->> p_chave), '')::int, p_padrao)
$function$;
insert into pts_hml.config (chave, valor) values ('central_prazo_agente', '{"desenvolvedor-3": {"prazo_sessao_min": 45, "sem_recebida_min": 25}}');
do $$ declare d text := pg_get_functiondef('pts_hml.central_ciclo()'::regprocedure); a text := 'o.atualizada_em < now() - make_interval(mins => prazo)'; b text := '(mins => coalesce((v->>''sem_recebida'')::int, 5))'; begin
  if md5((select prosrc from pg_proc where oid = 'pts_hml._prazo_agente(text,text,integer)'::regprocedure)) <> 'd8c5dc7edd5c44d3e44d0ff43979aac8' then raise exception 'PARAR: _prazo_agente difere do HML'; end if;
  if position(a in d) = 0 or position(b in d) = 0 then raise exception 'PARAR: central_ciclo sem os trechos esperados'; end if;
  execute replace(replace(d, a, 'o.atualizada_em < now() - make_interval(mins => pts_hml._prazo_agente(o.para,''prazo_sessao_min'',prazo))'), b, '(mins => pts_hml._prazo_agente(o.para,''sem_recebida_min'',coalesce((v->>''sem_recebida'')::int,5)))');
end $$;
commit;

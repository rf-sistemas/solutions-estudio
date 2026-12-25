-- Volta de leitura_ritmo.sql: pts_central_leitura fica idêntica à de antes e a função auxiliar sai. Pode rodar com janela aberta e antes ou depois da volta do ritmo.
begin;
set local lock_timeout = '3s';
do $$ begin
  if to_regprocedure('public.pts_central_leitura(text,jsonb)') is null
     or (select md5(prosrc) from pg_proc where oid = to_regprocedure('public.pts_central_leitura(text,jsonb)')) <> 'c72f384a4850baec3b717daf244393af' then
    raise exception 'PARAR: a correção não está instalada ou mudou; nada foi desfeito'; end if;
  execute replace(pg_get_functiondef('public.pts_central_leitura(text,jsonb)'::regprocedure),
    $b$'intervalo_min', pts_hml.d4_intervalo_informado(c.agente, c.intervalo_min),$b$, $a$'intervalo_min', c.intervalo_min,$a$);
  if (select md5(prosrc) from pg_proc where oid = 'public.pts_central_leitura(text,jsonb)'::regprocedure) <> '504edc64057902560cc95b385a5586bd' then
    raise exception 'PARAR: a volta não devolveu o texto original'; end if;
end $$;
drop function pts_hml.d4_intervalo_informado(text, int);
commit;

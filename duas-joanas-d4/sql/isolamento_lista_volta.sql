do $l$ declare d text := pg_get_functiondef('joana_memoria.isolamento_conferir()'::regprocedure); a text := $x$, ('joana_missao_parar(jsonb)')$x$; begin
  if length(d) - length(replace(d, a, '')) <> length(a) then raise exception 'PARAR: a lista não tem a porta acrescentada'; end if;
  execute replace(d, a, '');
end $l$;

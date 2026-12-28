-- tira só a porta da supervisão da lista; o resto da função fica como estiver. Pode ser repetido
do $l$ declare d text := pg_get_functiondef('joana_memoria.isolamento_conferir()'::regprocedure); t text := $x$, ('joana_supervisao(text,jsonb)')$x$; begin
  if d like '%joana_supervisao%' then execute replace(d, t, ''); end if;
end $l$;

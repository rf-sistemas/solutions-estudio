-- OPCIONAL, à parte: põe a porta joana_supervisao(text,jsonb) na lista das avaliadas de joana_memoria.isolamento_conferir() (do D4). Sem isso a conferência passa a apontá-la.
-- A porta só atende service_role com o segredo do cofre, e não devolve conversa nem memória. Troca só esse trecho; vale antes ou depois da lista do D4 (joana_missao_parar). Volta: isolamento_lista_volta.sql
do $l$ declare d text; a text := $x$('joana_missao(text,jsonb)')$x$; begin
  if to_regprocedure('public.joana_supervisao(text,jsonb)') is null then raise exception 'PARAR: instalar supervisao.sql antes'; end if;
  d := pg_get_functiondef('joana_memoria.isolamento_conferir()'::regprocedure);
  if d like '%joana_supervisao%' or length(d) - length(replace(d, a, '')) <> length(a) then raise exception 'PARAR: a lista já tem a porta ou não é a conferida'; end if;
  execute replace(d, a, a || $x$, ('joana_supervisao(text,jsonb)')$x$);
end $l$;

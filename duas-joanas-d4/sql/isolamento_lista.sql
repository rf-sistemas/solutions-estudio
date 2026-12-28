-- Lista das portas avaliadas de joana_memoria.isolamento_conferir(): entra joana_missao_parar(jsonb), lida pelo D4 e pelo D3 em 28/12 (só atende o titular). Sem isso a conferência dá ok:false no HML.
-- Troca só esse trecho. Se a porta não existir ou não for a lida (md5), ou se a lista já a tiver, PARA. Volta: isolamento_lista_volta.sql
do $l$ declare d text; a text := $x$('joana_missao(text,jsonb)')$x$; h text; begin
  select md5(prosrc) into h from pg_proc where oid = to_regprocedure('public.joana_missao_parar(jsonb)');
  if h is distinct from '70c07cf834f0323458575fae84236476' then raise exception 'PARAR: joana_missao_parar não é a versão avaliada (%)', h; end if;
  d := pg_get_functiondef('joana_memoria.isolamento_conferir()'::regprocedure);
  if d like '%joana_missao_parar%' or length(d) - length(replace(d, a, '')) <> length(a) then raise exception 'PARAR: a lista já tem a porta ou não é a conferida'; end if;
  execute replace(d, a, a || $x$, ('joana_missao_parar(jsonb)')$x$);
end $l$;

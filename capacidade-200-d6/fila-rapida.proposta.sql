-- SUPERADA em 28/12: o HML já tem mudança equivalente. Não aplicar; ver DECISAO-FILA.md.
-- PROPOSTA DO D6 PARA O D1/D4. NÃO APLICADA. Mesma resposta de pts_hml.d4_fila_classificada, sem comparar cada ordem com todas as outras.
-- Hoje a busca da "ordem posterior da mesma chave" relê e reinterpreta o texto de todas as concluídas, para cada ordem: o custo cresce com o quadrado.
-- Troca SÓ esse trecho: calcula uma vez a última concluída de cada chave. Volta: reaplicar a definição anterior.
do $$ declare f text; g text; begin
  f := pg_get_functiondef('pts_hml.d4_fila_classificada(timestamptz)'::regprocedure);
  g := regexp_replace(f, 'left join lateral \(select c\.ordem_id as codigo.*?limit 1\) sup on true',
    'left join (select distinct on (u.chave) u.chave as k, u.id as uid, u.codigo from o u where u.estado = ''concluida'' and u.tipo <> ''controle'' order by u.chave, u.id desc) sup on sup.k = o.chave and sup.uid > o.id');
  if g = f then raise exception 'PARAR: a função não é a esperada'; end if;
  execute g;
end $$;

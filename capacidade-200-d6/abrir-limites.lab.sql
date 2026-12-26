-- LABORATÓRIO. NÃO APLICAR. Troca SÓ os três números que hoje impedem 200 por agente em 24 h (teto 24, janela 12, dois algarismos no texto assinado).
do $$ declare f text; g text; begin
  f := pg_get_functiondef('pts_hml._central_politica(text)'::regprocedure);
  g := replace(replace(f, 'between 1 and 24', 'between 1 and 400'), 'between 1 and 12', 'between 1 and 400'); if g = f then raise exception 'política não mudou'; end if; execute g;
  f := pg_get_functiondef('pts_hml.d1_janela_pares(text)'::regprocedure); g := replace(f, '\d{1,2}', '\d{1,3}'); if g = f then raise exception 'pares não mudou'; end if; execute g;
end $$;

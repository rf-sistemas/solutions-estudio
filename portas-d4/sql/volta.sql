-- PORTAS/1 · volta completa. PARA se alguma porta estiver aberta (rode os fechar_*.sql antes) ou se alguém mudou as funções depois da instalação.
do $p$ declare r record; begin
  if exists (select 1 from pts_hml.config where chave = 'd4_portas' and valor <> '{}') or pts_hml.projeto_hml('mr') or exists (select 1 from pts_hml.emissores where id in ('solutions-estudio', 'dev1-claude', 'd3-hml') and 'mr' = any(projetos)) then
    raise exception 'PARAR: há porta aberta; rode fechar_porta3, fechar_porta4 e fechar_porta6 antes'; end if;
  for r in select * from pts_hml.d4_portas_original loop
    if (select md5(prosrc) from pg_proc where oid = to_regprocedure(r.funcao)) is distinct from r.md5_depois then raise exception 'PARAR: % mudou depois da instalação', r.funcao; end if;
    execute r.definicao;
    if (select md5(prosrc) from pg_proc where oid = to_regprocedure(r.funcao)) <> r.md5_antes then raise exception 'PARAR: % não voltou ao original', r.funcao; end if; end loop;
end $p$;
delete from pts_hml.config where chave = 'd4_portas';
drop function pts_hml.d4_pode(jsonb), pts_hml.d4_vinculo_missao(text, text), pts_hml.d4_vinculo_aceito(text, text), pts_hml.d4_projetos(), pts_hml.d4_executores(), pts_hml.d4_portas_lista(text);
drop table pts_hml.d4_portas_original;

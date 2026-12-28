-- PORTAS/1 · conferência, só leitura: o que está instalado e o que cada caminho responde hoje
select (select jsonb_agg(jsonb_build_object('funcao', o.funcao, 'intacta', (select md5(prosrc) from pg_proc where oid = to_regprocedure(o.funcao)) = o.md5_depois)) from pts_hml.d4_portas_original o) instalado,
  (select valor from pts_hml.config where chave = 'd4_portas') portas,
  pts_hml.d4_pode('{"executor":"dev1-claude","projeto":"mr","projeto_conversa":"teste"}') d1_no_mr,
  pts_hml.d4_pode('{"executor":"desenvolvedor-3","projeto":"mr","projeto_conversa":"teste"}') d3_no_mr;

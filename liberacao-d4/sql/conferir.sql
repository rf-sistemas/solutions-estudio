-- PORTAS/2 · conferência, só leitura: peças intactas, liberações, cópias (projetos_hml e emissores) iguais à fonte e o que cada caminho responde hoje
select (select jsonb_agg(jsonb_build_object('funcao', o.funcao, 'intacta', (select md5(prosrc) from pg_proc where oid = to_regprocedure(o.funcao)) = o.md5_depois)) from pts_hml.d4_portas_original o) instalado,
  (select jsonb_agg(pts_hml.d4_liberacao_json(l) order by l.id) from pts_hml.liberacoes l) liberacoes,
  (select jsonb_agg(p.v) from (select jsonb_array_elements_text(valor) v from pts_hml.config where chave = 'projetos_hml') p where not p.v = any(pts_hml.d4_projetos()) and not pts_hml.d4_tarefa_viva(p.v)) sobrando_na_homologacao,
  pts_hml.d4_pode('{"executor":"dev1-claude","projeto":"mr","projeto_conversa":"teste","modulo":"nafs"}') d1_na_nafs;

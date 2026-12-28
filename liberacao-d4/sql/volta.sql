-- PORTAS/2 · volta. PARA com liberação em vigor ou tarefa em curso (revogue antes) ou se alguém mudou as funções. O registro das liberações do Renato fica guardado, sem efeito.
do $p$ declare r record; begin
  if exists (select 1 from pts_hml.liberacoes where revogado_em is null) or exists (select 1 from pts_hml.liberacoes l where pts_hml.d4_tarefa_viva(l.projeto)) then raise exception 'PARAR: há liberação não revogada ou tarefa em curso'; end if;
  perform pts_hml.d4_liberacao_refletir();
  for r in select * from pts_hml.d4_portas_original loop
    if (select md5(prosrc) from pg_proc where oid = to_regprocedure(r.funcao)) is distinct from r.md5_depois then raise exception 'PARAR: % mudou depois da instalação', r.funcao; end if;
    execute r.definicao;
    if (select md5(prosrc) from pg_proc where oid = to_regprocedure(r.funcao)) <> r.md5_antes then raise exception 'PARAR: % não voltou ao original', r.funcao; end if; end loop;
end $p$;
drop trigger d4_tarefa_liberada on pts_hml.tarefas; drop trigger d4_tarefa_terminou on pts_hml.tarefas;
drop function public.central_liberacao(text, jsonb), pts_hml.d4_pode(jsonb), pts_hml.d4_tarefa_liberada(), pts_hml.d4_tarefa_terminou(), pts_hml.d4_liberacao_refletir(), pts_hml.d4_vinculo_missao(text, text), pts_hml.d4_descricao(text, jsonb),
  pts_hml.d4_tarefa_avaliar(text, text, text, text), pts_hml.d4_tarefa_antiga(text), pts_hml.d4_tentativa_encerrada(text), pts_hml.d4_r09_recusa(text, text), pts_hml.d4_auditor_da_tarefa(text, text), pts_hml.d4_fechado(text, text), pts_hml.d4_executores(text), pts_hml.d4_projetos(), pts_hml.d4_tarefa_viva(text), pts_hml.d4_liberacao_da_tarefa(text), pts_hml.d4_liberacao(text, text), pts_hml.d4_liberacao_json(pts_hml.liberacoes);
do $p$ begin if not exists (select 1 from pts_hml.liberacoes) then drop table pts_hml.liberacao_tarefas, pts_hml.liberacao_alcance, pts_hml.liberacoes; drop function pts_hml.d4_liberacao_guarda(), pts_hml.d4_internos(text[]); end if; end $p$;
drop table pts_hml.d4_portas_original;

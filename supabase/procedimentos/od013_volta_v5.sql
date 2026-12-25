-- OD 013 · VOLTA do registro v5 para o v4.1, a partir do backup prévio pts_hml_bkp_od013 (feito em 13/12/2026 antes da aplicação).
-- Uso só se o Renato mandar voltar. Depois deste SQL, republicar o pts-hml v2.3 (functions/pts-hml do commit 84e7e76, ramo od011).
-- Não apaga dados: tarefas, eventos e decisões gravados depois da v5 continuam (as tabelas ancora_* e as decisões 'publicacao'
-- ficam como histórico; as restrições antigas voltam como NOT VALID para não falhar por causa delas).
do $$ declare r record; begin
  for r in select definicao from pts_hml_bkp_od013.funcoes
            where assinatura in ('pts_api(text,jsonb)', 'pts_hml.criar_tarefa(text,text,jsonb,text)', 'pts_hml.evento_coerente()',
                                 'pts_hml.conferir_cadeia(text)', 'pts_hml.decidir(bigint,text,text,text,jsonb)') loop
    execute r.definicao;
  end loop; end $$;
drop trigger if exists tarefa_independente on pts_hml.tarefas;
drop function if exists pts_hml.tarefa_independente();
drop function if exists pts_hml.mensagem_humana(text, text, text, text, jsonb);
drop function if exists pts_hml.ancora_instalar(int, text, int, text, text);
drop function if exists pts_hml._consumir_prova(text, text, int, bigint, text);
alter table pts_hml.decisoes drop constraint if exists decisoes_motivo_check;
alter table pts_hml.decisoes drop constraint if exists decisoes_decisao_check;
do $$ declare r record; begin
  for r in select definicao, conname from pts_hml_bkp_od013.restricoes where conname in ('decisoes_motivo_check','decisoes_decisao_check') loop
    execute format('alter table pts_hml.decisoes add constraint %I %s not valid', r.conname, r.definicao);
  end loop; end $$;
revoke all on function public.pts_api(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_api(text, jsonb) to service_role;
-- conferência: as 5 funções voltaram ao MD5 do backup
select f.assinatura, f.md5 = md5(pg_get_functiondef(f.assinatura::regprocedure)) igual_ao_backup
  from pts_hml_bkp_od013.funcoes f
 where f.assinatura in ('pts_api(text,jsonb)', 'pts_hml.criar_tarefa(text,text,jsonb,text)', 'pts_hml.evento_coerente()',
                        'pts_hml.conferir_cadeia(text)', 'pts_hml.decidir(bigint,text,text,text,jsonb)');

-- D6 · supervisão: CONFERIR (só leitura). Rodar antes de instalar, depois de instalar e depois de desfazer.
begin transaction read only;
select k as item, ok from (values
  ('instalada', to_regprocedure('public.joana_supervisao(text,jsonb)') is not null),
  ('v24 da Joana (missão e retorno) presente', to_regclass('joana_memoria.missoes') is not null and to_regprocedure('public.joana_retorno(text,jsonb)') is not null),
  ('janelas delegadas presentes', to_regprocedure('pts_hml.jd_prontidao(text)') is not null),
  ('trava por tarefa presente', to_regprocedure('pts_hml.d6_trava_tarefa()') is not null),
  ('agenda criada', exists (select 1 from cron.job where jobname = 'joana-supervisao')),
  ('porta fechada para visitante e usuário', not exists (select 1 from pg_proc p where p.proname in ('joana_supervisao') and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))))) v(k, ok);
select chave, valor from joana_memoria.config where chave like 'supervisao%' order by 1;
select a.agente, pts_hml.jd_prontidao(a.agente)->'pronto' as pronto, pts_hml.jd_prontidao(a.agente)->'faltas' as faltas from pts_hml.canais a order by 1;
rollback;

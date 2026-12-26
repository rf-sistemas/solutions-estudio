-- D6 · conferência, só leitura. Antes de instalar: itens 1 e 2 "NAO" e item 3 "sim". Depois: os três "sim".
begin read only;
select '1 função é a entregue', case when (select md5(prosrc) from pg_proc where oid = to_regprocedure('pts_hml.d6_trava_tarefa()')) = '60793333529fec9dfa0ba50b2eb587fa' then 'sim' else 'NAO' end
union all select '2 os dois gatilhos estão ligados', case when (select count(*) from pg_trigger where tgrelid = 'pts_hml.ordens'::regclass and tgname in ('d6_trava_tarefa','d6_trava_tarefa_volta_a_viver') and tgenabled = 'O' and tgfoid = to_regprocedure('pts_hml.d6_trava_tarefa()')) = 2 then 'sim' else 'NAO' end
union all select '3 nenhuma tarefa com D1 e D2 ao mesmo tempo', case when not exists (select 1 from pts_hml.ordens a join pts_hml.ordens b on b.tarefa = a.tarefa and a.para = 'dev1-claude' and b.para = 'desenvolvedor-2' where a.tipo = 'executar' and b.tipo = 'executar'
   and (a.estado in ('recebida','em_execucao') or (a.estado in ('pendente','acionada') and coalesce(a.expira_em, 'infinity') > now()))
   and (b.estado in ('recebida','em_execucao') or (b.estado in ('pendente','acionada') and coalesce(b.expira_em, 'infinity') > now()))) then 'sim' else 'NAO' end
order by 1;
rollback;

-- D1 · preflight das janelas sobre a r9.1: só leitura, DEPOIS de janelas_delegadas.sql e junto do conferir.sql do D4. Todas as linhas "t".
select 'LC-03: joana_operacional presente e com o encaixe das janelas (instalada depois, ela o perde e o conferir.sql do D4 não acusa)' item,
  coalesce((select pg_get_functiondef(to_regprocedure('public.joana_operacional(jsonb)')) like '%_jd_vista%'), false) ok
union all select 'C-9: login_mcp continua vazio', coalesce((select valor = 'null'::jsonb from joana_memoria.config where chave = 'login_mcp'), false)
union all select 'r9.1: encaminhar_login existe como chave própria', exists (select 1 from joana_memoria.config where chave = 'encaminhar_login')
union all select 'janelas desligadas', coalesce(pts_hml.cfg('jd_delegacao')->'ligado' = 'false'::jsonb, false)
union all select 'nenhuma janela delegada aberta', not exists (select 1 from pts_hml.janelas where encerrada_em is null and versao = 'JANELA-D/1')
union all select 'nenhuma delegação em vigor', not exists (select 1 from pts_hml.jd_delegacoes where encerrada_em is null);

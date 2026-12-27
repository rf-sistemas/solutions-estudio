-- só leitura. psql -v missao=MIS-... -v retorno=NNN -f conferir.sql   (antes e depois de retomar)
begin read only;
select 'instalado' item, (to_regprocedure('joana_memoria.retorno_recuperar(text,bigint,text)') is not null)::text valor
union all select 'missão', (select estado || ' · etapa ' || etapa_atual || coalesce(' · ' || motivo, '') from joana_memoria.missoes where codigo = :'missao')
union all select 'retorno', (select estado || ' · ' || coalesce(codigo, '-') || ' · ' || coalesce(motivo, '') from joana_memoria.retornos where atividade = :retorno)
union all select 'limite de auditorias', (select valor #>> '{}' from joana_memoria.config where chave = 'retorno_max_rodadas')
union all select 'janela do D1', coalesce((select ordem_id || ' até ' || fim from pts_hml.janelas where encerrada_em is null and fim > now() and agentes ? 'dev1-claude'), 'nenhuma')
union all select 'ordem ' || o.ordem_id, o.para || ' · ' || o.tipo || ' · ' || o.estado || coalesce(' · ' || q.finalidade, '') from pts_hml.ordens o left join joana_memoria.retorno_ordens q on q.ordem_id = o.ordem_id where o.tarefa = (select tarefa from joana_memoria.retornos where atividade = :retorno);
select id, passo, detalhe, em from joana_memoria.retorno_passos where atividade = :retorno order by id;
rollback;

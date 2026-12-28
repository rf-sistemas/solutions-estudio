-- só leitura, antes e depois de instalar. Antes: as 4 primeiras linhas têm de dar "ok"; qualquer outra coisa = PARAR
with f as (select pg_get_functiondef(p.oid) d from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'joana_missao'), inst as (select to_regprocedure('public.joana_missao_parar(jsonb)') is not null s)
select '1 _missao_etapa é a conferida (ou já encaixada)', case when md5(pg_get_functiondef('joana_memoria._missao_etapa(bigint,integer)'::regprocedure)) = '60e53d2cda1a672beac8c07b95c4dcd0' or (select s from inst) then 'ok' else 'PARAR' end
union all select '2 âncoras de joana_missao (1 e 1)', case when (select s from inst) or (select (length(d) - length(replace(d, a, ''))) = length(a) and (length(d) - length(replace(d, b, ''))) = length(b) from f, (values ('insert into joana_memoria.missao_etapas (missao, n, titulo, objetivo) values (m.id, k, ', 'v_id := joana_memoria._missao_etapa(m.id, 1);')) z(a, b)) then 'ok' else 'PARAR' end
union all select '3 _missao_vetada(missoes) devolve bigint', case when (select prorettype = 'bigint'::regtype from pg_proc where oid = to_regprocedure('joana_memoria._missao_vetada(joana_memoria.missoes)')) then 'ok' else 'PARAR' end
union all select '4 missao_criar_etapa() devolve jsonb', case when (select prorettype = 'jsonb'::regtype from pg_proc where oid = to_regprocedure('joana_memoria.missao_criar_etapa()')) then 'ok' else 'PARAR' end
union all select '5 instalado', (select s::text from inst)
union all select '6 ligado', coalesce((select valor::text from joana_memoria.config where chave = 'missao_integridade'), 'não instalado')
order by 1;

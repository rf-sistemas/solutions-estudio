-- só leitura; antes e depois. Antes: "instalado = f" e as 4 funções existentes. Depois: "instalado = t" e intactas = 4
begin transaction read only;
select to_regclass('joana_memoria.orc_base') is not null as instalado, (select count(*) from unnest(array['joana_memoria._integral_cuida(text,bigint)','public.joana_integral_trava(text,jsonb)','public.joana_integral_recuperar()','estudio_joana._situacao(text)']) f where to_regprocedure(f) is not null) as funcoes_base;
select f as funcao, md5(pg_get_functiondef(to_regprocedure(f))) as md5 from unnest(array['joana_memoria._integral_cuida(text,bigint)','public.joana_integral_trava(text,jsonb)','public.joana_integral_recuperar()','estudio_joana._situacao(text)']) f;
select chave, valor from joana_memoria.config where chave in ('ligada', 'teto_dia_usd', 'teto_total_usd', 'tentativas_max', 'devolver_apos_s') order by 1;
rollback;

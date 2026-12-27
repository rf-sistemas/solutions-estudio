-- Só leitura: antes de instalar, depois de instalar e depois da volta. Rodar como postgres. Nenhum identificador aparece.
with p as (select pg_get_functiondef(to_regprocedure('pts_hml._jd_precisa(text)')) d)
select * from (values
  (1, 'janelas delegadas', case when (select d from p) is null then 'FALTA: PARAR' else 'instaladas' end),
  (2, 'retorno nativo', case when to_regprocedure('joana_memoria._ret_ligado()') is null or to_regclass('joana_memoria.retornos') is null then 'FALTA: PARAR' else 'instalado' end),
  (3, 'este delta', case when to_regprocedure('pts_hml._jd_retorno_corrigir(timestamptz)') is null and position('_jd_retorno_corrigir' in (select d from p)) = 0 then 'não instalado' when to_regprocedure('pts_hml._jd_retorno_corrigir(timestamptz)') is not null and position('_jd_retorno_corrigir(corte)' in (select d from p)) > 0 then 'instalado' else 'PELA METADE: PARAR' end),
  (4, 'âncora em _jd_precisa', case when (length((select d from p)) - length(replace((select d from p), E'  if p_agente = ''dev1-claude'' and to_regclass(''joana_memoria.intencoes'') is not null then\n', ''))) = length(E'  if p_agente = ''dev1-claude'' and to_regclass(''joana_memoria.intencoes'') is not null then\n') then 'PASSA' else 'OUTRA VERSÃO: PARAR' end),
  (5, 'correção já tratada por outra peça', case when position('''corrigir''' in (select d from p)) > 0 then 'SIM: PARAR' else 'PASSA' end),
  (6, 'md5 de _jd_precisa (anotar antes; a volta devolve o mesmo)', (select md5(d) from p)),
  (7, 'md5 de _jd_escopo (não muda)', md5(pg_get_functiondef(to_regprocedure('pts_hml._jd_escopo(text,jsonb)'))))
) x(ordem, item, situacao) order by ordem;

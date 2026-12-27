-- Volta de janela_retorno_corrigir.sql: tira a linha e a função. O resto de _jd_precisa fica como estiver (inclusive a correção do D3). Nenhum dado é tocado; janela aberta segue a regra de sempre.
begin;
do $$ declare d text; n constant text := E'  if p_agente = ''dev1-claude'' and pts_hml._jd_retorno_corrigir(corte) then return ''correção do D3 esperando janela''; end if;   -- ORD-20261227-L0ZUYXM7\n';
begin
  if to_regprocedure('pts_hml._jd_retorno_corrigir(timestamptz)') is null then raise exception 'PARAR: não está instalado'; end if;
  d := pg_get_functiondef('pts_hml._jd_precisa(text)'::regprocedure);
  if (length(d) - length(replace(d, n, ''))) / length(n) <> 1 then raise exception 'PARAR: a linha em _jd_precisa não é a instalada'; end if;
  execute replace(d, n, '');
end $$;
drop function pts_hml._jd_retorno_corrigir(timestamptz);
commit;

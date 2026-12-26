-- Só leitura. Antes e depois de instalar os registros reais: o que falta, o que está instalado e se a porta está fechada.
begin transaction read only;
select item, situacao from (values
  (1, 'base v1.8.2 (joana_integral_estado)', case when to_regprocedure('public.joana_integral_estado(jsonb)') is null then 'FALTA' else 'PASSA' end),
  (2, 'painel (joana_integral_painel)', case when to_regprocedure('public.joana_integral_painel(text,jsonb)') is null then 'FALTA' else 'PASSA' end),
  (3, 'conferência do parecer (pts_central_d4)', case when to_regprocedure('public.pts_central_d4(text,jsonb)') is null then 'FALTA (sem ela, nenhum parecer é dito aprovado)' else 'PASSA' end),
  (4, 'registros reais', case when to_regprocedure('public.joana_integral_registros(jsonb)') is null then 'não instalados' else 'instalados' end),
  (5, 'porta fechada a anon e authenticated', case when to_regprocedure('public.joana_integral_registros(jsonb)') is null then '—'
     when has_function_privilege('anon', to_regprocedure('public.joana_integral_registros(jsonb)'), 'execute') or has_function_privilege('authenticated', to_regprocedure('public.joana_integral_registros(jsonb)'), 'execute') then 'PARAR' else 'PASSA' end),
  (6, 'retorno nativo (ciclo automático)', case when to_regprocedure('public.joana_retorno(text,jsonb)') is null then 'não instalado' else 'instalado (encaixar primeiro o retorno, depois os registros)' end)) v(n, item, situacao) order by n;
commit;

-- ATIVAÇÃO: só o Renato decide, depois do parecer do D3. A marca impede que conclusão antiga vire evento novo; a trava espera as gravações em curso.
begin;
lock table pts_hml.ordem_atividade in share row exclusive mode;
do $$ begin
  if to_regprocedure('public.joana_retorno(text,jsonb)') is null then raise exception 'PARAR: falta retorno_nativo.sql'; end if;
  if joana_memoria._ret_cfg('retorno_nativo') = 'true' then raise exception 'PARAR: já ligado'; end if;
  if joana_memoria._ret_cfg('ligada') is distinct from 'true' or joana_memoria._ret_cfg('encaminhar') is distinct from 'true' then raise exception 'PARAR: a Joana integral ou o encaminhamento está desligado'; end if;
  if not exists (select 1 from cron.job where jobname = 'joana-integral-recuperar' and active) then raise exception 'PARAR: a agenda joana-integral-recuperar não está ativa'; end if;
end $$;
update joana_memoria.config set valor = to_jsonb(coalesce((select max(id) from pts_hml.ordem_atividade), 0)), por = 'ligar', em = clock_timestamp() where chave = 'retorno_desde';
update joana_memoria.config set valor = 'true', por = 'ligar', em = clock_timestamp() where chave = 'retorno_nativo';
commit;

-- D6 · supervisão: DESFAZER. Remove só o que supervisao.sql criou. Nenhuma função existente foi alterada, então não há nada a restaurar.
-- As três tabelas só saem se estiverem vazias; com trilha, ficam paradas e fechadas (reinstalar as reaproveita).
begin;
set local lock_timeout = '5s';
select cron.unschedule(jobid) from cron.job where jobname = 'joana-supervisao';
drop function if exists public.joana_supervisao(text, jsonb);
do $v$ declare f regprocedure; vazia boolean; begin
  delete from joana_memoria.config where chave in ('supervisao', 'supervisao_regras');
  if to_regclass('joana_memoria.supervisao') is not null then
    select not exists (select 1 from joana_memoria.supervisao) and not exists (select 1 from joana_memoria.supervisao_silencios) into vazia;
    drop function if exists joana_memoria._sup_json(joana_memoria.supervisao), joana_memoria._sup_gravar(bigint, jsonb);   -- usam o tipo da tabela
    if vazia then drop table joana_memoria.supervisao_passos, joana_memoria.supervisao_silencios, joana_memoria.supervisao; end if; end if;
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'joana_memoria'::regnamespace and (p.proname like '\_sup\_%' or p.proname like 'supervisao\_%') and (to_regclass('joana_memoria.supervisao') is null or p.proname <> '_sup_imutavel') loop execute 'drop function ' || f; end loop;
end $v$;
commit;

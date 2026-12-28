-- D6 · supervisão: DESFAZER. Remove só o que supervisao.sql criou. Nenhuma função existente foi alterada, então não há nada a restaurar.
-- As duas tabelas só saem se estiverem vazias; com trilha, ficam guardadas como supervisao_historico e supervisao_passos_historico (reinstalar as devolve ao lugar).
-- PARA com o contorno do D4 ligado: sem a supervisão ninguém percebe a sessão que some. Ordem para retirar tudo: contorno desligado, desligar.sql, isolamento_lista_volta.sql (se usada), esta, a volta do cadastro de D4 a D8 (se instalado) e a do conjunto do D4.
begin;
set local lock_timeout = '5s';
select cron.unschedule(jobname) from cron.job where jobname = 'joana-supervisao';
drop function if exists public.joana_supervisao(text, jsonb);
do $v$ declare f regprocedure; vazia boolean; begin
  if exists (select 1 from joana_memoria.config where chave = 'missao_contorno' and valor = 'true'::jsonb) then raise exception 'PARAR: o contorno da missão está ligado; desligue antes (config missao_contorno = false)'; end if;
  delete from joana_memoria.config where chave in ('supervisao', 'supervisao_regras');
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'joana_memoria'::regnamespace and (p.proname like '\_sup\_%' or p.proname like 'supervisao\_%') and p.proname <> '_sup_imutavel' loop execute 'drop function ' || f; end loop;   -- antes das tabelas: algumas usam o tipo delas
  if to_regclass('joana_memoria.supervisao') is not null then
    select not exists (select 1 from joana_memoria.supervisao) into vazia;
    if vazia then drop table joana_memoria.supervisao_passos, joana_memoria.supervisao; else alter table joana_memoria.supervisao rename to supervisao_historico; alter table joana_memoria.supervisao_passos rename to supervisao_passos_historico; end if; end if;
  if to_regclass('joana_memoria.supervisao_historico') is null then drop function if exists joana_memoria._sup_imutavel(); end if;
end $v$;
commit;

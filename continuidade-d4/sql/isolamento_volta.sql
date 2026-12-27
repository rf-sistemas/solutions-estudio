-- Volta: cada porta idêntica ao que era antes da trava. As memórias não mudam; as autorizações dadas ficam guardadas (tabela com outro nome) se existirem.
-- Só volta a porta que ainda está com a trava: a que uma versão nova regravou fica como a versão nova deixou.
do $v$ declare o record; f record; begin
  if to_regclass('joana_memoria.isolamento_original') is null then raise exception 'PARAR: o isolamento não está instalado'; end if;
  for o in select * from joana_memoria.isolamento_original loop
    if to_regprocedure(o.nome) is null or pg_get_functiondef(o.nome::regprocedure) not like '%joana_memoria._isol_%' then continue; end if;
    execute o.definicao; if (select md5(prosrc) from pg_proc where oid = o.nome::regprocedure) <> o.md5 then raise exception 'PARAR: % não voltou idêntica', o.nome; end if; end loop;
  drop function public.joana_memoria_acesso(text, jsonb); drop function joana_memoria.isolamento_conferir();
  for f in select p.oid::regprocedure s from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'joana_memoria' and p.proname like '\_isol\_%' loop execute format('drop function %s', f.s); end loop;
  if exists (select 1 from joana_memoria.autorizacoes) then execute format('alter table joana_memoria.autorizacoes rename to autorizacoes_guardadas_%s', to_char(clock_timestamp(), 'YYYYMMDDHH24MISS')); else drop table joana_memoria.autorizacoes; end if;
  drop table joana_memoria.isolamento_original;
end $v$;

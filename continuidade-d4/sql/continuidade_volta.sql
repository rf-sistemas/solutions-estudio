-- Volta: devolve a porta do ChatGPT idêntica e retira a peça. As propostas já registradas ficam na memória única (são do Renato); a trilha 'capturas' só sai se estiver vazia, senão é guardada com outro nome.
do $v$ declare o record; f record; h text; begin
  if to_regclass('joana_memoria.isolamento_original') is not null then raise exception 'PARAR: volte o isolamento primeiro (isolamento_volta.sql)'; end if;
  select * into o from joana_memoria.continuidade_original where nome = 'public.joana_memoria_mcp(text,jsonb)'; if not found then raise exception 'PARAR: a continuidade não está instalada'; end if;
  execute o.definicao; select md5(prosrc) into h from pg_proc where oid = 'public.joana_memoria_mcp(text,jsonb)'::regprocedure; if h <> o.md5 then raise exception 'PARAR: a porta não voltou idêntica'; end if;
  drop function public.joana_continuidade(text, jsonb);
  for f in select p.oid::regprocedure s from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'joana_memoria' and p.proname like '\_cont\_%' loop execute format('drop function %s cascade', f.s); end loop;
  if exists (select 1 from joana_memoria.capturas) then execute format('alter table joana_memoria.capturas rename to capturas_guardadas_%s', to_char(clock_timestamp(), 'YYYYMMDDHH24MISS')); else drop table joana_memoria.capturas; end if;
  drop table joana_memoria.continuidade_original; delete from joana_memoria.config where chave = 'continuidade';
end $v$;

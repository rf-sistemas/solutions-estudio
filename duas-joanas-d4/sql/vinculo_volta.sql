-- Volta: retira a porta e devolve _cont_para_chatgpt idêntica. Os registros, se houver, ficam guardados com outro nome.
-- Publicar antes a nativa e o MCP anteriores não é obrigatório: sem a porta, a nativa responde como hoje e o registro de assunto do ChatGPT falha com aviso.
do $v$ declare f record; h text; s text := to_char(clock_timestamp(), 'YYYYMMDDHH24MISS'); begin
  if to_regprocedure('public.joana_vinculo(text,jsonb)') is null then raise exception 'PARAR: o vínculo não está instalado'; end if;
  drop function public.joana_vinculo(text, jsonb); drop function joana_memoria._cont_para_chatgpt(); alter function joana_memoria._cont_para_chatgpt_base() rename to _cont_para_chatgpt;
  select md5(prosrc) into h from pg_proc where oid = 'joana_memoria._cont_para_chatgpt()'::regprocedure; if h <> '72cfb694055764101c74d0628817d6ac' then raise exception 'PARAR: _cont_para_chatgpt não voltou idêntica'; end if;
  for f in select p.oid::regprocedure s from pg_proc p where p.pronamespace = 'joana_memoria'::regnamespace and p.proname like '\_vinc\_%' loop execute format('drop function %s', f.s); end loop;
  if exists (select 1 from joana_memoria.assuntos) then execute format('alter table joana_memoria.assunto_registros rename to assunto_registros_guardados_%s', s); execute format('alter table joana_memoria.assuntos rename to assuntos_guardados_%s', s);
  else drop table joana_memoria.assunto_registros; drop table joana_memoria.assuntos; end if;
  delete from joana_memoria.config where chave = 'vinculo';
end $v$;

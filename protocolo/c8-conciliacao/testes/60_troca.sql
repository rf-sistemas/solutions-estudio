-- Só laboratório: troca um trecho do corpo de uma função e mantém os atributos. de = null acrescenta o texto no fim do corpo.
create function lab.troca(f text, de text, para text) returns void language plpgsql as $$ declare d text; c text; novo text; begin
  select pg_get_functiondef(oid), prosrc into d, c from pg_proc where oid = f::regprocedure;
  novo := case when de is null then c || para else replace(c, de, para) end;
  if novo = c then raise exception 'troca sem efeito em %', f; end if;
  execute replace(d, c, novo); end $$;

-- D7 · cadastra na vigia os números do MCP_ORCAMENTO do conector, para ela medir cada limite por si. Não liga nem muda o conector.
-- Aplicar no MESMO passo em que o MCP_ORCAMENTO for criado ou trocado, com o texto idêntico:   psql ... -v orcamento='{"geral":60,...}' -f vigia_orcamento.sql
-- Retirar: -v orcamento='' . Cadastrar antes da hora não tem efeito: enquanto o conector usa o limite único, a vigia também usa.
begin;
select set_config('d7.orcamento', :'orcamento', true);
do $$ declare t text := current_setting('d7.orcamento'); o jsonb; begin
  if to_regprocedure('pts_hml.d7_orcamento(jsonb)') is null then raise exception 'PARAR: falta vigia.sql'; end if;
  if t = '' then delete from pts_hml.config where chave = 'd7_orcamento_conector'; return; end if;
  begin o := pts_hml.d7_orcamento(t::jsonb); exception when others then o := null; end;
  if o is null then raise exception 'PARAR: orçamento incompleto ou fora da faixa; o conector também o ignoraria e ficaria no limite único'; end if;
  insert into pts_hml.config (chave, valor) values ('d7_orcamento_conector', o) on conflict (chave) do update set valor = excluded.valor;
end $$;
commit;

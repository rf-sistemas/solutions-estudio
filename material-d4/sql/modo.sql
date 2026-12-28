-- psql -v modo=avisar -f modo.sql   (desligado | avisar | exigir). Vale na hora; não altera ordem já emitida.
select set_config('material.modo', :'modo', false);
do $p$ begin
  if current_setting('material.modo') not in ('desligado', 'avisar', 'exigir') then raise exception 'PARAR: modo desconhecido'; end if;
  update pts_hml.config set valor = jsonb_set(valor, '{modo}', to_jsonb(current_setting('material.modo'))) where chave = 'material';
  if not found then raise exception 'PARAR: MATERIAL/1 não instalado'; end if; end $p$;

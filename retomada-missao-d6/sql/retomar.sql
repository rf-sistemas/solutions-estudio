-- o ato autorizado. Só com a ordem do Renato. Repetir é inofensivo (responde ja_retomado)
-- psql -v missao=MIS-20261227-79BBB0 -v retorno=1161 -v autorizacao='ordem do Renato de DD/MM HH:MM' -f retomar.sql
select joana_memoria.retorno_recuperar(:'missao', :retorno, :'autorizacao');

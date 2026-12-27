-- devolve _ret_protegido idêntica e tira a função. A trilha (retorno_recuperacoes) fica se tiver linha; o que já foi retomado segue o ciclo normal
begin;
do $$ begin if to_regprocedure('joana_memoria.retorno_recuperar(text,bigint,text)') is null then raise exception 'PARE: não está instalado'; end if;
  if pg_get_functiondef('joana_memoria._ret_protegido()'::regprocedure) !~ 'retorno_recuperacoes' then raise exception 'PARE: _ret_protegido mudou depois da instalação'; end if; end $$;
drop function joana_memoria.retorno_recuperar(text, bigint, text);
CREATE OR REPLACE FUNCTION joana_memoria._ret_protegido()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
begin
  if tg_op = 'DELETE' then raise exception 'retorno não se apaga' using errcode = '42501'; end if;
  if (new.atividade, new.intencao, new.protocolo, new.tarefa, new.ordem_codigo, new.agente, new.fase, new.sessao, new.em, new.entrou_em, new.origem) is distinct from (old.atividade, old.intencao, old.protocolo, old.tarefa, old.ordem_codigo, old.agente, old.fase, old.sessao, old.em, old.entrou_em, old.origem)
     or old.estado in ('feito', 'encerrado') then raise exception 'retorno: origem não muda e o que terminou não reabre' using errcode = '42501'; end if;
  new.atualizado_em := clock_timestamp(); return new;
end $function$;
do $$ begin if not exists (select 1 from joana_memoria.retorno_recuperacoes) then drop table joana_memoria.retorno_recuperacoes; end if; end $$;
commit;

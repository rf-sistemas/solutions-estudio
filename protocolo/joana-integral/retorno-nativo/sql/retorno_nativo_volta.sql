-- Volta do retorno nativo. Exige o ciclo desligado (desligar.sql). A recuperação volta ao texto anterior. Sem uso: tudo sai e o banco fica idêntico.
-- Com uso: a trilha (retornos, retorno_ordens, retorno_passos) fica, sem gatilho, porta nem função; reinstalar por cima é recusado até alguém decidir o destino dela.
begin;
do $$ begin
  if to_regprocedure('public.joana_retorno(text,jsonb)') is null then raise exception 'PARAR: retorno nativo não instalado'; end if;
  if exists (select 1 from joana_memoria.config where chave = 'retorno_nativo' and valor = 'true') then raise exception 'PARAR: desligue antes (desligar.sql)'; end if;
end $$;
drop trigger joana_retorno_nativo on pts_hml.ordem_atividade;
drop trigger joana_retorno_unica on pts_hml.ordens;
do $$ declare d text := pg_get_functiondef('public.joana_integral_recuperar()'::regprocedure); n constant text := E'  begin perform joana_memoria._ret_recuperar(); exception when others then raise warning ''retorno nativo: %'', sqlerrm; end;   -- retorno nativo (D1)\n';
begin if (length(d) - length(replace(d, n, ''))) / length(n) <> 1 then raise exception 'PARAR: joana_integral_recuperar mudou depois da instalação'; end if; execute replace(d, n, ''); end $$;
do $$ declare usado boolean := exists (select 1 from joana_memoria.retornos); f record;
begin
  drop function public.joana_retorno(text, jsonb);
  if usado then drop trigger retornos_protegidos on joana_memoria.retornos; create trigger retornos_congelados before update or delete on joana_memoria.retornos for each row execute function joana_memoria._so_insercao(); end if;
  if not usado then drop trigger retornos_protegidos on joana_memoria.retornos; end if;
  for f in select p.oid::regprocedure s from pg_proc p where p.pronamespace = 'joana_memoria'::regnamespace and p.proname like '\_ret\_%' loop execute 'drop function ' || f.s ; end loop;
  if not usado then drop table joana_memoria.retorno_passos, joana_memoria.retorno_ordens, joana_memoria.retornos; end if;
end $$;
delete from joana_memoria.config where chave in ('retorno_nativo', 'retorno_desde', 'retorno_max_rodadas', 'retorno_max_dia', 'retorno_max_horas', 'retorno_autoria', 'retorno_aviso_min');
commit;

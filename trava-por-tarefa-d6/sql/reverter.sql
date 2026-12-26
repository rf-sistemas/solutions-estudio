-- D6 · retira a trava por tarefa. Remove só o que instalar.sql criou; nenhuma ordem é alterada. Depois disso a Central volta a aceitar a mesma tarefa para D1 e D2.
begin;
set local lock_timeout = '5s';
do $$ begin if to_regprocedure('pts_hml.d6_trava_tarefa()') is null then raise exception 'PARAR: a trava por tarefa não está instalada'; end if; end $$;
drop trigger if exists d6_trava_tarefa on pts_hml.ordens;
drop trigger if exists d6_trava_tarefa_volta_a_viver on pts_hml.ordens;
drop function pts_hml.d6_trava_tarefa();
commit;

-- D8 · liga os avisos da vigia: um ciclo por minuto, no próprio banco. É ATIVAÇÃO: só com ordem do Renato, e com a vigia do D7 já ligada.
-- Uso: psql -v chave_push="<chave pública de gerar-chaves.mjs>" -f avisos_vigia_ligar.sql
-- Sem a chave (-v chave_push=""), liga só o caminho da Joana e a lista no Estúdio; o tablet não toca com o Estúdio fechado.
\set ON_ERROR_STOP on
begin;
do $$ begin if to_regprocedure('vigia_d8.ciclo()') is null then raise exception 'PARAR: falta avisos_vigia.sql'; end if; end $$;
insert into pts_hml.config (chave, valor) values ('d8_avisos_vigia', jsonb_build_object('ligado', true, 'funcoes', 'https://lxotkjkthjviuectamtl.supabase.co/functions/v1', 'chave_push', nullif(:'chave_push', '')))
  on conflict (chave) do update set valor = excluded.valor;
select cron.schedule('d8-avisos-vigia', '* * * * *', 'select vigia_d8.ciclo()');
commit;

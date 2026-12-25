-- D7 · liga a vigia: uma rodada a cada 5 minutos, no próprio banco, sem custo de acionamento. É ATIVAÇÃO: só com ordem do Renato.
begin;
do $$ begin if to_regprocedure('pts_hml.d7_vigia()') is null then raise exception 'PARAR: falta vigia.sql'; end if; end $$;
insert into pts_hml.config (chave, valor) values ('d7_vigia', '{"ligado": true, "cota_hora": 60}') on conflict (chave) do update set valor = excluded.valor;
select cron.schedule('pts-hml-d7-vigia', '*/5 * * * *', 'select pts_hml.d7_vigia()');
commit;

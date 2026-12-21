-- DESLIGAR na hora (D1): a conversa do TST volta inteira ao caminho atual (v0.2 → ChatGPT). O que já foi respondido não é reenviado.
begin;
update joana_memoria.config set valor = 'false', por = 'desativacao', em = clock_timestamp() where chave = 'ligada';
alter table estudio_joana.eventos disable trigger joana_integral_imediato;
do $$ begin perform cron.unschedule('joana-integral-recuperar'); exception when others then null; end $$;
select public.joana_integral_recuperar();   -- devolve na hora o que estava sem resposta
commit;

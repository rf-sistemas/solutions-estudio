-- v0.2: liga o recebimento automático (a cada minuto). Sem custo pago: pg_cron + pg_net do próprio projeto; a função só faz HTTP quando há mensagem.
-- Desligar a qualquer momento: select cron.unschedule('eventos-estudio');
select cron.schedule('eventos-estudio', '* * * * *', $$select public.prova_eventos_ciclo()$$);

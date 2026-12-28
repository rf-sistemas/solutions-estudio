-- D6 · supervisão: DESLIGAR na hora. Pode ser repetido. Nada em andamento é cancelado: ordem já reaberta ou investigação já emitida segue pelas regras da Central. A trilha fica.
begin;
update joana_memoria.config set valor = '"desligado"', em = clock_timestamp() where chave = 'supervisao';
select cron.unschedule(jobname) from cron.job where jobname = 'joana-supervisao';
commit;
select joana_memoria._sup_modo() as modo;

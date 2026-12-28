-- D6 · supervisão: DESLIGAR na hora. Pode ser repetido. Desliga junto o contorno da missão do D4: sem a supervisão ninguém percebe a sessão que some. Nada em andamento é cancelado: ordem já reaberta ou investigação já emitida segue pelas regras da Central. A trilha fica.
begin;
update joana_memoria.config set valor = '"desligado"', em = clock_timestamp() where chave = 'supervisao';
update joana_memoria.config set valor = 'false', em = clock_timestamp() where chave = 'missao_contorno' and valor = 'true';
select cron.unschedule(jobname) from cron.job where jobname = 'joana-supervisao';
commit;
select joana_memoria._sup_modo() as modo;

-- DESLIGA o caminho geral: retira a agenda e a chave. Pode ser repetido. O que já foi gravado fica na cadeia; nenhuma tarefa, dispensa ou função muda. Gerado por montar.py: não editar à mão.
begin;
select cron.unschedule(jobid) from cron.job where command ~ 'c8_nativos_passo';
delete from pts_hml.config where chave = 'c8_nativos';
commit;
select (select count(*) from cron.job where command ~ 'c8_nativos_passo') as agendas, (select count(*) from pts_hml.config where chave = 'c8_nativos') as chaves, pts_hml.c8_nativos_passo()->>'status' as passo;   -- esperado: 0, 0, 409

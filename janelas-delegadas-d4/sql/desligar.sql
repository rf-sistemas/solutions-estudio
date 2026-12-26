-- D4 · desliga na hora e fecha as janelas delegadas. Quem já está trabalhando termina a ordem; nada novo é acionado por elas. A delegação assinada continua guardada.
begin;
update pts_hml.config set valor = valor || '{"ligado": false}' where chave = 'jd_delegacao' returning valor;
select pg_advisory_xact_lock(hashtext('central-janela'));
select pts_hml.jd_rodada();
commit;

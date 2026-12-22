-- ATIVAÇÃO do teste no aparelho (D1) — só DEPOIS da tela integrada pelo D7 e com a autorização do Renato. NÃO EXECUTADO.
-- Pré-requisitos: joana_integral_v1_1_tst.sql aplicado e a função joana-integral-tst implantada (verify_jwt desligado, como a experimental).
begin;
update joana_memoria.config set valor = '"https://lxotkjkthjviuectamtl.supabase.co/functions/v1/joana-integral-tst"', por = 'ativacao-tst', em = clock_timestamp() where chave = 'url_funcao';
update joana_memoria.config set valor = 'true', por = 'ativacao-tst', em = clock_timestamp() where chave = 'ligada';
alter table estudio_joana.eventos enable trigger joana_integral_imediato;
select cron.schedule('joana-integral-recuperar', '* * * * *', 'select public.joana_integral_recuperar()');
commit;

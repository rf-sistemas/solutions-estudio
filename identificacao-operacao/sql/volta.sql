-- Volta: some só o que operacao.sql criou. Antes, reimplantar a Edge sem o encaixe. As notas, tarefas e ordens já gravadas ficam; perde-se apenas o registro dos códigos.
begin;
drop function public.joana_operacao(text, jsonb);
drop schema joana_op cascade;
commit;

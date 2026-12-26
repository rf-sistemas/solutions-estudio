-- Volta dos registros reais: a função não guarda nada; retirar a porta basta. A nativa encaixada sem a porta continua respondendo e diz que a leitura falhou.
begin;
drop function if exists public.joana_integral_registros(jsonb);
drop function if exists joana_memoria._reg_ciclo(text);   -- L-2
commit;

-- Volta da v1.8.3. Tira a porta e as funções; tarefas, ordens e vínculos já registrados na Central e no canal ficam como estão.
-- Se houver intenções gravadas, a trilha é PRESERVADA (as tabelas ficam, sem porta). Sem nenhuma, as tabelas saem e o banco volta ao de antes.
begin;
drop function if exists public.joana_encaminhar(text, jsonb);
drop function if exists joana_memoria._enc_conciliar(bigint, text);
drop function if exists joana_memoria._enc_json(joana_memoria.intencoes);
drop function if exists joana_memoria._enc_redisparo(text);
drop function if exists joana_memoria._enc_elegivel(text);
drop function if exists joana_memoria._enc_nao_lida(text, bigint);   -- r6
drop function if exists joana_memoria._enc_insiste_data(text);   -- r9.2
drop function if exists joana_memoria._enc_libera_data(text, text);
drop function if exists joana_memoria._enc_condicoes(text);
drop function if exists joana_memoria._enc_data(text);
drop function if exists joana_memoria._enc_insiste(text);   -- r9
drop function if exists joana_memoria._enc_libera(text, text);
drop function if exists joana_memoria._enc_condicao(text);
drop function if exists joana_memoria._enc_confirma(text);
drop function if exists joana_memoria._enc_comando(text);
drop function if exists joana_memoria._enc_norm(text);
do $$ begin
  if to_regclass('joana_memoria.intencoes') is not null and not exists (select 1 from joana_memoria.intencoes) then
    drop table joana_memoria.intencao_leituras; drop table joana_memoria.intencao_passos; drop table joana_memoria.intencoes; drop function joana_memoria._intencao_protegida(); end if;
end $$;
delete from joana_memoria.config where chave in ('encaminhar', 'encaminhar_projetos', 'encaminhar_max_dia', 'encaminhar_login');   -- r9.1: encaminhar_login
commit;

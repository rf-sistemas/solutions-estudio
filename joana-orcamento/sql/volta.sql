-- volta do pacote de orçamento: devolve o texto original das 4 funções e tira o que foi criado. Função mexida depois da instalação = PARA.
-- Quem ainda espera volta à recuperação antiga (que a devolve ao caminho do ChatGPT); os avisos ficam na cadeia, que é só de inserção.
begin;
set local lock_timeout = '5s';
set local search_path = pg_catalog;
do $$ declare b record; begin
  if to_regclass('joana_memoria.orc_base') is null then raise exception 'PARAR: o pacote não está instalado'; end if;
  for b in select * from joana_memoria.orc_base loop
    if md5(pg_get_functiondef(b.funcao::regprocedure)) <> b.instalada_md5 then raise exception 'PARAR: % mudou depois da instalação', b.funcao; end if;
    execute b.original; end loop;
end $$;
update joana_memoria.chamadas set devolvida_em = clock_timestamp() where orc_encerrada_em is not null and concluida_em is null and devolvida_em is null;   -- vetada: não pode ser rechamada pela recuperação antiga
drop function joana_memoria.situacao_mensagem(text, bigint), joana_memoria._orc_retomar(), joana_memoria._orc_inofensiva(text), joana_memoria._orc_em_outra_mao(text, bigint), joana_memoria._orc_esperar(text, bigint), joana_memoria._orc_avisar(text, bigint, text, bigint), joana_memoria._orc_sem_saldo();
alter table joana_memoria.chamadas drop column orc_desde, drop column orc_primeira, drop column orc_esperas, drop column orc_retomada_em, drop column orc_encerrada_em;
drop table joana_memoria.orc_base;
commit;

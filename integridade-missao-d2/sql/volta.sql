-- Volta do pacote do D2 (integridade da missão). Devolve as funções como estavam. Vetos e adoções já gravados são trilha: ficam, e com eles as tabelas. Para sozinha se outra versão entrou por cima.
begin;
do $$
declare b record; c text[]; n int;
begin
  if to_regprocedure('public.joana_missao_parar(jsonb)') is null then raise exception 'PARAR: o pacote não está instalado'; end if;
  if exists (select 1 from joana_memoria.missao_adocoes d join joana_memoria.missoes m on m.id = d.missao and m.estado = 'ativa' join joana_memoria.missao_etapas e on e.missao = d.missao and e.n = d.n and e.estado = 'em_curso')
     or exists (select 1 from joana_memoria.missao_etapas e join joana_memoria.missoes m on m.id = e.missao and m.estado = 'ativa' where e.referencia is not null and e.estado = 'pendente') then raise exception 'PARAR: há missão ativa com etapa que aproveita tarefa existente; sem o pacote ela ficaria presa ou criaria tarefa nova'; end if;
  -- sem a capa, só o estado "parada" segura a missão
  if exists (select 1 from joana_memoria.missao_vetos v join joana_memoria.missoes m on m.id = v.missao where m.estado = 'ativa') then raise exception 'PARAR: há missão ativa com veto dirigido'; end if;
  select count(*) into n from joana_memoria.missao_integridade_base; if n <> 3 then raise exception 'PARAR: a versão anterior guardada não está completa'; end if;
  for b in select * from joana_memoria.missao_integridade_base loop
    if md5(pg_get_functiondef(b.funcao::regprocedure)) <> b.depois_md5 then raise exception 'PARAR: % mudou depois da instalação', b.funcao; end if;
    execute b.antes; if md5(pg_get_functiondef(b.funcao::regprocedure)) <> b.antes_md5 then raise exception 'PARAR: % não voltou idêntica', b.funcao; end if; end loop;
  foreach c slice 1 in array array[['_missao_vetada', 'joana_memoria.missoes'], ['_ret_veto', 'joana_memoria.intencoes'], ['missao_criar_etapa', '']] loop
    execute format('drop function joana_memoria.%I(%s)', c[1], c[2]); execute format('alter function joana_memoria.%I(%s) rename to %I', c[1] || '_geral', c[2], c[1]); end loop;
end $$;
drop function public.joana_missao_parar(jsonb), joana_memoria._missao_adotar(bigint, integer), joana_memoria._missao_adocao_fechar(bigint, integer), joana_memoria._missao_refs_conferir(bigint), joana_memoria._missao_ref_avaliar(bigint, integer), joana_memoria._missao_ref_parecer(text),
  joana_memoria._missao_outra_viva(bigint, bigint), joana_memoria._missao_comando_parar(text), joana_memoria._missao_sem_citacao(text), joana_memoria._missao_int_ligada(),
  joana_memoria._missao_retornos(bigint), joana_memoria._missao_vincular(bigint, text), joana_memoria._missao_vinculo_avaliar(bigint, text), joana_memoria._missao_int_guarda(text, jsonb), joana_memoria._missao_int_parada(bigint);
do $$ begin
  if not exists (select 1 from joana_memoria.missao_adocoes) and not exists (select 1 from joana_memoria.missao_vetos) and not exists (select 1 from joana_memoria.missao_etapas where referencia is not null or intencao_historica is not null) then
    drop table joana_memoria.missao_adocoes, joana_memoria.missao_vetos; alter table joana_memoria.missao_etapas drop column referencia, drop column intencao_historica; end if; end $$;
drop table joana_memoria.missao_integridade_base;
delete from joana_memoria.config where chave = 'missao_integridade';
commit;

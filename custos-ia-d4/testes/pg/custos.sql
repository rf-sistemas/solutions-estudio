-- Testes da proposta SQL num PG16 DESCARTÁVEL (testes/pg/rodar.sh). Cada bloco falha com exceção se a regra não vale.
\set ON_ERROR_STOP on
insert into custos_ia.regras (id, dimensao, valor, periodo, limite_micro) values
  ('G-DIA', 'global', '*', 'dia', 10000000), ('F-DIA', 'funcionario', '*', 'dia', 1000000);

do $$ declare a jsonb; b jsonb; c jsonb; d jsonb := '{"ia":"gpt-5.4-mini","provedor":"openai","rota":"externo","funcionario":"ana","projeto":"sol","cliente":"rf"}';
begin
  a := custos_ia.reservar(d, 600000);  if not (a->>'ok')::boolean then raise exception 'P01 reserva que cabe foi recusada: %', a; end if;
  b := custos_ia.reservar(d, 500000);  if (b->>'ok')::boolean or b->>'regra' <> 'F-DIA' then raise exception 'P02 reserva ativa não contou: %', b; end if;
  c := custos_ia.reservar(d || '{"funcionario":"bia"}', 900000); if not (c->>'ok')::boolean then raise exception 'P03 limite por funcionário não é individual'; end if;
  perform custos_ia.liquidar((a->>'reserva')::bigint, '{"brl_micro":550000,"tokens_entrada":100,"tokens_saida":10}');
  if (select count(*) from custos_ia.alertas where tipo = 'aviso' and chave = 'ana') <> 1 then raise exception 'P04 aviso de 50%% ausente ou repetido'; end if;
  perform custos_ia.liberar((c->>'reserva')::bigint);
  begin perform custos_ia.liberar((c->>'reserva')::bigint); raise exception 'P05 liberou duas vezes';
  exception when sqlstate '22023' then null; end;
  -- estouro real → trava
  a := custos_ia.reservar(d, 400000);
  perform custos_ia.liquidar((a->>'reserva')::bigint, '{"brl_micro":900000}');
  if not exists (select 1 from custos_ia.travas where regra = 'F-DIA' and chave = 'ana' and destravada_em is null) then raise exception 'P06 sem trava no estouro'; end if;
  b := custos_ia.reservar(d, 1); if b->>'codigo' <> 'trava' then raise exception 'P07 trava não bloqueou: %', b; end if;
  begin perform custos_ia.destravar('F-DIA', 'ana', 'joana', 'x'); raise exception 'P08 outro destravou';
  exception when sqlstate '42501' then null; end;
  perform custos_ia.destravar('F-DIA', 'ana', 'renato', 'conferido');
  b := custos_ia.reservar(d, 1); if b->>'codigo' <> 'bloqueio_limite' then raise exception 'P09 depois de destravar, o limite do dia continua valendo: %', b; end if;
  raise notice 'P01..P09 ok';
end $$;

-- livro só acrescenta e é encadeado
do $$ begin
  begin update custos_ia.lancamentos set brl_micro = 0; raise exception 'P10 update aceito'; exception when raise_exception then
    if sqlerrm like 'P10%' then raise; end if; end;
  begin delete from custos_ia.lancamentos; raise exception 'P11 delete aceito'; exception when raise_exception then
    if sqlerrm like 'P11%' then raise; end if; end;
  if custos_ia.conferir_livro() is not null then raise exception 'P12 cadeia quebrada sem adulteração'; end if;
  raise notice 'P10..P12 ok';
end $$;

-- autorização: forma e teto
do $$ declare r jsonb; begin
  begin insert into custos_ia.autorizacoes (id, emissor, emitida_em, valida_ate, funcionarios, projetos, modelos, teto_micro, finalidade, texto_canonico, assinatura, conferida_por)
    values ('AUT-20270111-X001', 'renato', now(), now() + interval '31 days', '{ana}', '{sol}', '{gpt-5.4-mini}', 1000000, 'teste prazo', 't', 'a', 'teste');
    raise exception 'P13 aceitou 31 dias'; exception when check_violation then null; end;
  begin insert into custos_ia.autorizacoes (id, emissor, emitida_em, valida_ate, funcionarios, projetos, modelos, teto_micro, finalidade, texto_canonico, assinatura, conferida_por)
    values ('AUT-20270111-X002', 'renato', now(), now() + interval '5 days', '{*}', '{sol}', '{gpt-5.4-mini}', 1000000, 'teste curinga', 't', 'a', 'teste');
    raise exception 'P14 aceitou curinga'; exception when check_violation then null; end;
  begin insert into custos_ia.autorizacoes (id, emissor, emitida_em, valida_ate, funcionarios, projetos, modelos, teto_micro, finalidade, texto_canonico, assinatura, conferida_por)
    values ('AUT-20270111-X003', 'joana', now(), now() + interval '5 days', '{ana}', '{sol}', '{gpt-5.4-mini}', 1000000, 'teste emissor', 't', 'a', 'teste');
    raise exception 'P15 aceitou outro emissor'; exception when check_violation then null; end;
  insert into custos_ia.autorizacoes (id, emissor, emitida_em, valida_ate, funcionarios, projetos, modelos, teto_micro, finalidade, texto_canonico, assinatura, conferida_por)
    values ('AUT-20270111-OK01', 'renato', now(), now() + interval '5 days', '{caio}', '{sol}', '{gpt-5.4-mini}', 300000, 'teste teto', 't', 'a', 'teste');
  r := custos_ia.reservar('{"ia":"gpt-5.4-mini","provedor":"openai","rota":"externo","funcionario":"caio","projeto":"sol","cliente":"rf","autorizacao":"AUT-20270111-OK01"}', 300000);
  if not (r->>'ok')::boolean then raise exception 'P16 teto da autorização recusou o que cabe: %', r; end if;
  r := custos_ia.reservar('{"ia":"gpt-5.4-mini","provedor":"openai","rota":"externo","funcionario":"caio","projeto":"sol","cliente":"rf","autorizacao":"AUT-20270111-OK01"}', 1);
  if r->>'regra' <> 'AUT:AUT-20270111-OK01' then raise exception 'P17 teto da autorização não bloqueou: %', r; end if;
  raise notice 'P13..P17 ok';
end $$;

-- painel
do $$ declare p jsonb; begin
  p := custos_ia.painel(current_date - 1, current_date + 1);
  if p->>'formato' <> 'PAINEL-FINANCEIRO-IA/1.0' then raise exception 'P18 formato'; end if;
  if (p->'totais'->>'total_brl_micro')::bigint <> (select sum((x->>'total_brl_micro')::bigint) from jsonb_array_elements(p->'por_dimensao'->'funcionario') x) then
    raise exception 'P19 soma por funcionário ≠ total'; end if;
  if (p->'totais'->>'brl_micro')::bigint <> 1450000 then raise exception 'P20 total da API errado: %', p->'totais'; end if;
  raise notice 'P18..P20 ok';
end $$;

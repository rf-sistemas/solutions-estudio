-- Rodadas novas sobre os ciclos de ../../fechamento/testes/10_casos.sql. Ordens e fases passam pelas funções REAIS da Central; a assinatura é a simulada (lab.assinado).
set check_function_bodies = off;
-- ordem nova já concluída. Tudo numa transação, para poder ser desfeito
create function lab.concluiu(c text, s text, tp text, d text, assinado boolean default true, por text default null) returns void language plpgsql as $$ declare e text := coalesce(por, case tp when 'executar' then 'dev1-claude' else 'd3-hml' end); begin
  perform lab.ordem(c, s, tp, case tp when 'executar' then 'dev1-claude' else 'desenvolvedor-3' end);
  perform pts_hml._fase(o.id, o.para, f, case f when 'conclusao' then d else 'x' end, null, e) from pts_hml.ordens o, unnest(array['recebida', 'conclusao']) f where o.ordem_id = lab.cod(c, s);
  if tp = 'auditar' and assinado then insert into lab.assinado values (lab.cod(c, s)); end if; end $$;
create function lab.refez(c text, s text, d text, e text) returns void language sql as $$ select pts_hml._fase(o.id, o.para, 'conclusao', d, null, e) from pts_hml.ordens o where o.ordem_id = lab.cod(c, s) $$;
-- DUPLA (achado 1): a primeira auditoria pediu correção e a segunda, da MESMA entrega, aprovou e encerrou o ciclo nativo como apto
create procedure lab.dupla(c text, x text) language plpgsql as $$ begin
  call lab.ciclo(c, x, 'CORRIGIR', null, 'correcao', 'corrigir'); call lab.outra(c, 'CX', 'auditar', 'desenvolvedor-3', 'd3-hml', lab.parecer(c, 'CX', 'APROVADO', x)); insert into lab.assinado values (lab.cod(c, 'CX'));
  insert into joana_memoria.retornos (atividade, intencao, protocolo, tarefa, ordem_codigo, agente, fase, em, origem, estado, decisao, codigo) select lab.fid(c, 'CX'), intencao, protocolo, tarefa, lab.cod(c, 'CX'), agente, fase, now(), origem, 'encerrado', 'concluir', 'apto'
    from joana_memoria.retornos where ordem_codigo = lab.cod(c, 'BX');
  insert into joana_memoria.retorno_ordens select lab.cod(c, 'CX'), lab.fid(c, 'AX'), intencao, 'desenvolvedor-3', 'auditar', 'auditoria-2', repeat(x, 40), 'x' from joana_memoria.retorno_ordens where ordem_id = lab.cod(c, 'BX'); commit; end $$;
create function lab.focar2(c text, x text) returns void language sql as $$ select lab.focar(c, x, jsonb_build_object('auditoria', lab.cod(c, 'CX'))) $$;
call lab.dupla('DUPLAA', 'a'); call lab.dupla('DUPLAB', 'b');

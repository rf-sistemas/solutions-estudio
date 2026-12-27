-- Ajudantes deste delta. Motor, vigia, registro e Central são os REAIS; só a rede é simulada (net._http_response) e os prazos são encurtados:
-- prazo negativo = "já passou", para o motor e o vigia cobrarem na hora, sem mexer em data de linha nenhuma.
set check_function_bodies = off;
create function lab.vivo() returns void language sql as $$ update pts_hml.agentes set ativo = true, situacao = 'disponivel', prazo_aceite_min = -5, prazo_execucao_min = -5 where id in ('revisor-auto', 'desenvolvedor-3');
  update pts_hml.config set valor = '-5' where chave = 'vigia_sem_resposta_min' $$;
-- n voltas de: motor aciona → o agente responde 200 e some → motor recolhe → vigia
create function lab.voltas(n int) returns void language plpgsql as $$ begin for i in 1..n loop
  perform pts_hml.motor_ciclo(); insert into net._http_response (id, status_code, content) select req_id, 200, 'ok' from pts_hml.acionamentos where resultado = 'pendente' and req_id is not null on conflict do nothing;
  perform pts_hml.motor_ciclo(); perform pts_hml.vigia_sem_resposta(); end loop; end $$;
-- o que a tarefa sofreu: acionamentos do revisor / do auditor / itens reabertos pelo vigia / avisos de agente parado
create function lab.sofreu(c text) returns text language sql volatile as $$ select concat_ws('/', (select count(*) from pts_hml.acionamentos where tarefa = lab.tk(c) and agente = 'revisor-auto'), (select count(*) from pts_hml.acionamentos where tarefa = lab.tk(c) and agente = 'desenvolvedor-3'),
  (select count(*) from pts_hml.caixa where tarefa = lab.tk(c) and dados ? 'reenvio_de'), (select count(*) from pts_hml.decisoes where tarefa = lab.tk(c) and motivo = 'agente_parado')) $$;
create function lab.disp(c text) returns boolean language sql volatile as $$ select pts_hml.c8_dispensa(lab.tk(c)) $$;
-- retrato de tudo que motor e vigia escrevem, sem horas
create function lab.retrato() returns text language sql volatile as $$ select concat_ws(E'\n',
  (select string_agg(concat_ws('|', id, agente, tarefa, motivo, dados - 'aviso', encerrado, recebido_em is null), E'\n' order by id) from pts_hml.caixa),
  (select string_agg(concat_ws('|', caixa_id, agente, tarefa, tentativa, resultado, status_http), E'\n' order by id) from pts_hml.acionamentos),
  (select string_agg(concat_ws('|', tarefa, motivo, left(detalhe, 60)), E'\n' order by id) from pts_hml.decisoes),
  (select string_agg(concat_ws('|', id, ativo, situacao), E'\n' order by id) from pts_hml.agentes), (select string_agg(resumo::text, E'\n' order by id) from pts_hml.motor_log)) $$;
-- entrega pelo caminho normal, pelo próprio executor
create function lab.entregou(c text, obs text default 'feito') returns void language sql as $$ select lab.ev(c, 'dev1-claude', 'dev1-claude', '{"tipo":"estado","estado":"em_execucao"}'), lab.ev(c, 'dev1-claude', 'dev1-claude', jsonb_build_object('tipo', 'estado', 'estado', 'executada', 'obs', obs)) $$;

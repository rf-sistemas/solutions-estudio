-- Ajudantes com dados FICTÍCIOS (só banco descartável). Ordens, fases, notas e estados passam pelas funções REAIS (pts_central e registrar_evento);
-- só a tarefa nasce por INSERT, porque o envelope assinado não é assunto deste teste. O primeiro evento já entra na cadeia de hash real.
create schema lab;
set check_function_bodies = off;   -- o conciliador ainda não existe quando os ajudantes nascem
create function lab.tk(c text) returns text language sql immutable as $$ select 'TSK-20260101-' || c $$;
create function lab.tarefa(c text, atribuir boolean default true) returns void language plpgsql as $$ begin
  set local session_replication_role = replica;
  insert into pts_hml.tarefas (id, projeto, ambiente, emissor, corpo_sha256, envelope, estado, seq, executor, revisor, camada, processamento, peso)
    values (lab.tk(c), 'teste', 'homologacao', 'solutions-estudio', repeat('0', 64), '{}', 'criada', 0, 'dev1-claude', 'revisor-auto', 'x', 'x', 1);
  set local session_replication_role = origin;
  perform pts_hml._gravar(lab.tk(c), 'estado', '{"estado":"criada"}', 'joana', 'solutions-estudio', now(), null);
  if atribuir then perform lab.ev(c, 'solutions-estudio', 'orquestrador', '{"tipo":"estado","estado":"atribuida"}'); end if; end $$;
create function lab.ev(c text, e text, por text, d jsonb) returns void language plpgsql as $$ declare r jsonb; begin
  r := pts_hml.registrar_evento(e, lab.tk(c), (select seq + 1 from pts_hml.tarefas where id = lab.tk(c)), por, now(), d, null);
  if r->>'status' <> '201' then raise exception 'evento %: %', d, r; end if; end $$;
create function lab.cod(c text, s text) returns text language sql immutable as $$ select 'ORD-20260101-' || c || s $$;
create function lab.ordem(c text, s text, tp text default 'executar', para text default 'dev1-claude') returns void language plpgsql as $$ declare r jsonb; begin
  r := public.pts_central('emitir', jsonb_build_object('conferida', true, 'assinatura', '{}'::jsonb, 'origem', 'painel', 'humano', 'renato.couto', 'ord', jsonb_build_object('ordem_id', lab.cod(c, s),
    'classe', 'hml_baixo_risco', 'para', para, 'tarefa', lab.tk(c), 'tipo', tp, 'texto', 'ordem fictícia', 'emissor', 'renato.couto', 'expira_em', now() + interval '5 hours')));
  if r->>'status' <> '201' then raise exception 'emitir: %', r; end if; end $$;
create function lab.fase(c text, s text, f text, d text default 'x', e text default 'dev1-claude') returns void language plpgsql as $$ declare r jsonb; begin
  r := public.pts_central('fase', jsonb_build_object('emissor', e, 'codigo', lab.cod(c, s), 'fase', f, 'detalhe', d));
  if r->>'status' <> '201' then raise exception 'fase %: %', f, r; end if; end $$;
create function lab.entrega(x text) returns text language sql immutable as $$ select 'feito' || chr(10) || 'ENTREGA: repo=rf-sistemas/solutions-estudio ramo=entrega/x commit=' || repeat(x, 40) $$;
create function lab.parecer(c text, s text, res text, x text) returns text language sql immutable as $$ select 'PARECER: ' || res || ' ordem=' || lab.cod(c, s) || ' commit=' || repeat(x, 40)
  || ' parecer=rf-sistemas/solutions-tests@' || repeat('9', 40) || '/p.md sha256=' || repeat('8', 64) $$;
-- ordem de execução inteira do D1: recebida → execução → conclusão com ENTREGA
create procedure lab.feita(c text, s text, x text) language plpgsql as $$ begin
  perform lab.ordem(c, s); commit; perform lab.fase(c, s, 'recebida'); commit; perform lab.fase(c, s, 'execucao'); commit; perform lab.fase(c, s, 'conclusao', lab.entrega(x)); commit; end $$;
create procedure lab.outra(c text, s text, tp text, para text, e text, d text) language plpgsql as $$ begin
  perform lab.ordem(c, s, tp, para); commit; perform lab.fase(c, s, 'recebida', 'x', e); commit; perform lab.fase(c, s, 'conclusao', d, e); commit; end $$;
create procedure lab.caso(c text, x text) language plpgsql as $$ begin perform lab.tarefa(c); commit; call lab.feita(c, 'A', x); end $$;
create function lab.est(c text) returns text language sql volatile as $$ select estado || ':' || seq from pts_hml.tarefas where id = lab.tk(c) $$;
create function lab.tipos(c text) returns text language sql volatile as $$ select string_agg(tipo || coalesce('=' || (dados->>'estado'), ''), ',' order by seq) from pts_hml.eventos where tarefa = lab.tk(c) $$;
create function lab.gr(c text, acorda boolean default false) returns jsonb language sql as $$ select pts_hml.c8_conciliar(lab.tk(c), true, acorda) $$;
create function lab.recusa(c text, trecho text, acorda boolean default false) returns boolean language plpgsql as $$ declare a text := lab.est(c); r jsonb; begin
  r := lab.gr(c, acorda); if (r->>'status' = '422' and strpos(r->>'falta', trecho) > 0 and r->'gravados' = '[]' and lab.est(c) = a) then return true; end if;
  raise notice '%: %', c, r; return false; end $$;
create function lab.nada(c text) returns boolean language plpgsql as $$ declare a text := lab.est(c); r jsonb; begin
  r := lab.gr(c); return r->>'status' = '200' and strpos(r->>'motivo', 'nada a conciliar') = 1 and r->'gravados' = '[]' and lab.est(c) = a; end $$;
create function lab.cadeia(c text) returns boolean language sql volatile as $$ select (k->>'cadeia_ok')::boolean and (k->>'seq_continua')::boolean and (k->>'transicoes_ok')::boolean and (k->>'materializado_ok')::boolean
  from pts_hml.conferir_cadeia(lab.tk(c)) k $$;
-- A-4: registra o repositório autorizado de cada ordem de execução, como o Renato faria ordem por ordem
create function lab.autoriza(r text default 'rf-sistemas/solutions-estudio') returns void language sql as $$ insert into pts_hml.config
  select 'c8_repos_autorizados', jsonb_object_agg(ordem_id, r) from pts_hml.ordens where tipo = 'executar' on conflict (chave) do update set valor = excluded.valor $$;
create function lab.ligar() returns void language sql as $$ insert into pts_hml.config values ('c8_estados_central', 'true') on conflict (chave) do update set valor = 'true'; select lab.autoriza() $$;
-- itens de caixa da tarefa, e quantos o motor REAL aciona num ciclo depois de ligar os agentes automáticos
create function lab.itens(c text) returns text language sql volatile as $$ select string_agg(agente || ':' || motivo || ':' || case when encerrado is null then 'aberto' when encerrado ~ '^C-8: retido' then 'retido' else encerrado end, ',' order by id) from pts_hml.caixa where tarefa = lab.tk(c) $$;
create function lab.motor(c text) returns int language plpgsql as $$ begin
  update pts_hml.agentes set ativo = true where id in ('revisor-auto', 'desenvolvedor-3'); perform pts_hml.motor_ciclo();
  return (select count(*) from pts_hml.acionamentos where tarefa = lab.tk(c)); end $$;
create function lab.ok(id text, nome text, v boolean) returns text language sql immutable as $$ select case when v then 'OK    ' else 'FALHA ' end || id || '  ' || nome $$;

-- ---------- casos ----------
-- PILOTO (molde da TSK-20261223-BV78WD): 2 execuções do D1, auditoria que reprova a 1ª, auditoria CONFORME de OUTRO commit, nota do D1
call lab.caso('PILOTO', 'a');
call lab.outra('PILOTO', 'B', 'auditar', 'desenvolvedor-3', 'd3-hml', 'PARECER: CORRIGIR do commit a');
call lab.feita('PILOTO', 'C', 'b');
call lab.outra('PILOTO', 'D', 'auditar', 'desenvolvedor-3', 'd3-hml', 'PARECER: CONFORME, sem divergência de referência. commit ' || repeat('c', 40));
select lab.ev('PILOTO', 'dev1-claude', 'dev1-claude', '{"tipo":"nota","texto":"ORD-20260101-PILOTOC: feito"}') \g /dev/null
select lab.tarefa('SOAUDI') \g /dev/null
call lab.outra('SOAUDI', 'A', 'auditar', 'desenvolvedor-3', 'd3-hml', 'PARECER: CONFORME');
-- PIL02 (molde desta tarefa): uma execução concluída, com nota, tarefa ainda atribuída
call lab.caso('PIL02X', 'd'); select lab.ev('PIL02X', 'dev1-claude', 'dev1-claude', '{"tipo":"nota","texto":"ORD-20260101-PIL02XA: concluída"}') \g /dev/null
-- K04: informar e revisar concluídas não movem estado, nem com linha ENTREGA no texto
select lab.tarefa('KINFOR'), lab.tarefa('KREVIS') \g /dev/null
call lab.outra('KINFOR', 'A', 'informar', 'dev1-claude', 'dev1-claude', lab.entrega('1'));
call lab.outra('KREVIS', 'A', 'revisar', 'dev1-claude', 'dev1-claude', lab.entrega('1'));
-- falta de prova
select lab.tarefa('SEMLIN'), lab.tarefa('SEMREC'), lab.tarefa('ABERTA'), lab.tarefa('IMPEDI'), lab.tarefa('CRIADA', false) \g /dev/null
select lab.ordem('SEMLIN', 'A'), lab.ordem('SEMREC', 'A'), lab.ordem('ABERTA', 'A'), lab.ordem('IMPEDI', 'A') \g /dev/null
select lab.fase('SEMLIN', 'A', 'recebida'), lab.fase('ABERTA', 'A', 'recebida'), lab.fase('IMPEDI', 'A', 'recebida') \g /dev/null
select lab.fase('SEMLIN', 'A', 'conclusao', 'feito, sem a linha'), lab.fase('SEMREC', 'A', 'conclusao', lab.entrega('2')), lab.fase('IMPEDI', 'A', 'impedimento', 'falta acesso') \g /dev/null
call lab.feita('CRIADA', 'A', '3');
-- repetição: a mesma conclusão duas vezes; duas conclusões com commits diferentes (a Central recusa a segunda; aqui entram por baixo)
call lab.caso('REPETE', '4'); call lab.caso('DIFERE', '4');
select pts_hml._fase(o.id, o.para, 'conclusao', lab.entrega(case when o.ordem_id ~ 'REPETE' then '4' else '5' end), null, 'dev1-claude') from pts_hml.ordens o where o.ordem_id in (lab.cod('REPETE', 'A'), lab.cod('DIFERE', 'A')) \g /dev/null
-- quem fez: ordem de outro agente; conclusão gravada por outro emissor
select lab.tarefa('OUTROA') \g /dev/null
call lab.outra('OUTROA', 'A', 'executar', 'desenvolvedor-3', 'd3-hml', lab.entrega('6'));
call lab.caso('EMISSO', '7'); select lab.tarefa('PORCEN'), lab.ordem('PORCEN', 'A'), lab.fase('PORCEN', 'A', 'recebida') \g /dev/null
select pts_hml._fase(o.id, o.para, 'conclusao', lab.entrega('7'), null, 'central') from pts_hml.ordens o where o.ordem_id = lab.cod('PORCEN', 'A') \g /dev/null
-- várias ordens: nova em andamento; nova cancelada; devolvida depois da entrega; ordem nova depois da devolução
call lab.caso('NOVAAB', '8'); select lab.ordem('NOVAAB', 'B'), lab.fase('NOVAAB', 'B', 'recebida') \g /dev/null
call lab.caso('NOVACA', '8'); select lab.ordem('NOVACA', 'B') \g /dev/null
select pts_hml._fase(o.id, o.para, 'cancelada', 'x', null, 'renato.couto') from pts_hml.ordens o where o.ordem_id = lab.cod('NOVACA', 'B') \g /dev/null
call lab.caso('DEVOLV', '9'); select lab.ev('DEVOLV', 'dev1-claude', 'dev1-claude', '{"tipo":"estado","estado":"em_execucao"}') \g /dev/null
select lab.ev('DEVOLV', 'dev1-claude', 'dev1-claude', '{"tipo":"estado","estado":"executada"}') \g /dev/null
select lab.ev('DEVOLV', 'revisor-auto', 'revisor-auto', '{"tipo":"teste","testes":{"resultado":"reprovado"}}') \g /dev/null
-- já em execução; registrada pelo próprio agente
call lab.caso('EMEXEC', 'e'); select lab.ev('EMEXEC', 'dev1-claude', 'dev1-claude', '{"tipo":"estado","estado":"em_execucao"}') \g /dev/null
-- adulterações, travas e revisor ligado: preparadas dentro de cada teste
call lab.caso('ADULFA', 'f'); call lab.caso('ADULOR', 'f'); call lab.caso('TRAVAD', 'f'); call lab.caso('VENCID', 'f'); call lab.caso('REVLIG', 'f'); call lab.caso('PARCIA', 'f'); call lab.caso('CONCOR', 'f'); call lab.caso('SEMEMI', 'f');
call lab.caso('TARDIO', 'f'); call lab.caso('TARDI2', 'f'); call lab.caso('TARDI3', 'f'); call lab.caso('REPENV', 'f');
-- A-4: entrega de outro repositório
select lab.tarefa('REPDIV'), lab.ordem('REPDIV', 'A'), lab.fase('REPDIV', 'A', 'recebida') \g /dev/null
select lab.fase('REPDIV', 'A', 'conclusao', replace(lab.entrega('f'), 'solutions-estudio', 'solutions-tests')) \g /dev/null
-- tudo o que NÃO pode mudar ao conciliar
create function lab.efeitos() returns text language sql volatile as $$ select concat_ws('/', (select count(*) from pts_hml.ordens), (select count(*) from pts_hml.ordem_atividade), (select count(*) from pts_hml.acionamentos_central),
  (select count(*) from pts_hml.acionamentos), (select count(*) from pts_hml.alertas), (select count(*) from pts_hml.decisoes), (select count(*) from prova_eventos.dev_fila), (select count(*) from prova_eventos.dev_envios), (select count(*) from prova_eventos.envios), (select last_value from net.req_seq), (select md5(string_agg(c::text, '' order by chave)) from pts_hml.config c)) $$;

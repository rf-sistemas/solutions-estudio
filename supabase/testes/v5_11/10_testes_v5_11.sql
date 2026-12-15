-- Suíte SQL da v5.11 (PG16 local, banco descartável). Cada "ok - …" é uma asserção; a 1ª falha para o script (ON_ERROR_STOP).
-- O tempo é simulado recuando colunas MUTÁVEIS (acionamentos_central.em, ordens.atualizada_em/proxima_em, mensagens.enviada_em) ou
-- baixando prazos na config; a atividade das ordens continua imutável (o próprio teste confere).
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;
create or replace function pg_temp.ok(c boolean, nome text) returns void language plpgsql as $$
begin if c is not true then raise exception 'FALHOU: %', nome; end if; raise notice 'ok - %', nome; end $$;
create or replace function pg_temp.v(op text, p jsonb) returns jsonb language sql as $$ select public.pts_central_v511(op, p) $$;
create or replace function pg_temp.id(cod text) returns bigint language sql as $$ select id from pts_hml.ordens where ordem_id = cod $$;
create or replace function pg_temp.est(cod text) returns text language sql as $$ select estado from pts_hml.ordens where ordem_id = cod $$;
create or replace function pg_temp.emitir(cod text, prio text default 'normal', validade interval default '10 hours', para text default 'dev1-claude') returns jsonb language sql as $$
  select public.pts_central('emitir', jsonb_build_object('conferida','true','origem','joana_mcp','humano','joana','prioridade',prio,
    'assinatura', jsonb_build_object('alg','Ed25519','sig','assinatura-de-' || cod),
    'ord', jsonb_build_object('versao','ORD/1','ordem_id',cod,'para',para,'tarefa','TSK-20261213-DEV102','tipo','executar','texto','teste ' || cod,
      'emissor','joana','chave_id','j1','classe','hml_baixo_risco','expira_em', to_char((now() + validade) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')))) $$;
create or replace function pg_temp.acionar(cod text, reac boolean default false) returns jsonb language sql as $$
  select public.pts_central_v511('acionar_checar', jsonb_build_object('id', pg_temp.id(cod), 'reacionamento', case when reac then 'true' else 'false' end)) $$;
create or replace function pg_temp.fase(cod text, f text, tok text, det text default 'ok', emissor text default 'dev1-claude') returns jsonb language sql as $$
  select public.pts_central_v511('fase', jsonb_build_object('emissor',emissor,'codigo',cod,'fase',f,'token',tok,'detalhe',det,'sessao','sessão de teste')) $$;
create or replace function pg_temp.ultimo_ac(cod text) returns bigint language sql as $$ select max(id) from pts_hml.acionamentos_central where ordem = pg_temp.id(cod) $$;
-- "passa o tempo" do intervalo: recua os acionamentos do agente E o início da janela aberta (só no teste: o gatilho de imutabilidade
-- da janela é desligado e religado dentro da mesma chamada)
create or replace function pg_temp.passar_intervalo(mins int default 11) returns void language plpgsql as $$
begin
  update pts_hml.acionamentos_central set em = em - make_interval(mins => mins) where agente = 'dev1-claude';
  alter table pts_hml.janelas disable trigger janelas_imutavel;
  update pts_hml.janelas set inicio = inicio - make_interval(mins => mins) where encerrada_em is null;
  alter table pts_hml.janelas enable trigger janelas_imutavel;
end $$;
create or replace function pg_temp.n_ativ(cod text, f text) returns int language sql as $$ select count(*)::int from pts_hml.ordem_atividade where ordem = pg_temp.id(cod) and fase = f $$;

-- tokens das "sessões" (gerados pela sessão; aqui fixos para o teste)
\set tk1 '''aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa11111111111111111111111111111111'''
\set tk2 '''bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb22222222222222222222222222222222'''
\set tk3 '''cccccccccccccccccccccccccccccccc33333333333333333333333333333333'''
\set tk4 '''dddddddddddddddddddddddddddddddd44444444444444444444444444444444'''
\set tk5 '''eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee55555555555555555555555555555555'''

-- ===================================================== preparação: janela real do D1 (teto 2 — cenário do achado A3)
select pg_temp.ok(public.pts_central_janela('abrir', jsonb_build_object('ord', jsonb_build_object('ordem_id','ORD-20261215-JANELA01'), 'assinatura', '{}'::jsonb,
  'humano','renato.couto','agentes', jsonb_build_object('dev1-claude', 2), 'fim', now() + interval '6 hours'))->>'status' = '201', 'janela aberta (D1 teto 2, intervalo 10)');
select pg_temp.ok((select ativo and limite_dia = 2 and intervalo_min = 10 from pts_hml.canais where agente = 'dev1-claude'), 'canal do D1 ligado pela janela');

-- ===================================================== T6 âncora na emissão
select pg_temp.ok(pg_temp.emitir('ORD-20261215-T1AAAAAA')->>'status' = '201', 'emitida A');
select pg_temp.ok(pg_temp.emitir('ORD-20261215-T1BBBBBB')->>'status' = '201', 'emitida B');
select pg_temp.ok((select ancora = pts_hml._ordem_ancora(ordem_id, ord, assinatura) from pts_hml.ordens where ordem_id = 'ORD-20261215-T1AAAAAA'), 'A5: âncora da ordem = sha256(ordem assinada + assinatura)');
select pg_temp.ok((select position(o.ancora in a.detalhe) > 0 from pts_hml.ordens o join pts_hml.ordem_atividade a on a.ordem = o.id and a.fase = 'emitida' where o.ordem_id = 'ORD-20261215-T1AAAAAA'), 'A5: a 1ª fase (emitida) carrega a âncora e entra no hash');

-- ===================================================== T1 trava por agente
select pg_temp.ok(pg_temp.acionar('ORD-20261215-T1AAAAAA')->>'acionar' = 'true', 'T1: A aciona');
select pg_temp.ok((select ordem = pg_temp.id('ORD-20261215-T1AAAAAA') and token_sha256 is null from pts_hml.central_travas where agente = 'dev1-claude'), 'T1/A9: trava de A criada SEM token (o /fire não leva token)');
select pg_temp.ok(pg_temp.acionar('ORD-20261215-T1BBBBBB')->>'motivo' = 'agente ocupado', 'T1: B espera — agente ocupado');
select pg_temp.ok(pg_temp.acionar('ORD-20261215-T1BBBBBB')->>'motivo' = 'agente ocupado', 'T1: B continua esperando');
select pg_temp.ok(pg_temp.n_ativ('ORD-20261215-T1BBBBBB', 'aguardando') = 1, 'T1/F6: espera registrada uma vez só (nada silencioso, sem ruído)');
select pg_temp.ok((select reacionar and estado = 'pendente' from pts_hml.ordens where ordem_id = 'ORD-20261215-T1BBBBBB'), 'T1: B fica na fila (reacionar)');
select pg_temp.ok(jsonb_array_length(pg_temp.v('reacionar_lista', '{}')) = 0, 'T1: agente ocupado não entra na lista de reacionamento');
do $$ begin
  begin insert into pts_hml.central_travas (agente, ordem) values ('dev1-claude', pg_temp.id('ORD-20261215-T1BBBBBB')); raise exception 'segunda trava entrou';
  exception when unique_violation then null; end;
end $$;
select pg_temp.ok(true, 'T1: a PK impede segunda trava do mesmo agente mesmo fora da função');

-- ===================================================== T2 token autenticado
select pg_temp.ok(pg_temp.fase('ORD-20261215-T1AAAAAA', 'recebida', null)->>'status' = '422', 'T2: fase sem token → 422');
select pg_temp.ok(pg_temp.fase('ORD-20261215-T1AAAAAA', 'recebida', 'curto')->>'status' = '422', 'T2: token curto → 422');
select pg_temp.ok(pg_temp.fase('ORD-20261215-T1AAAAAA', 'execucao', :tk1)->>'status' = '403', 'T2: 1ª fase tem de ser recebida/sessao_iniciada');
select pg_temp.ok(pg_temp.fase('ORD-20261215-T1AAAAAA', 'recebida', :tk1, 'ok', 'd3-hml')->>'status' = '404', 'T2: emissor de outro agente → 404');
select pg_temp.ok(pg_temp.fase('ORD-20261215-T1AAAAAA', 'recebida', :tk1)->>'status' = '201', 'T2: sessão 1 reivindica a trava');
select pg_temp.ok((select token_sha256 = encode(extensions.digest(:tk1, 'sha256'), 'hex') from pts_hml.central_travas where agente = 'dev1-claude'), 'T2: banco guarda só o sha256');
select pg_temp.ok(not exists (select 1 from pts_hml.ordem_atividade where detalhe like '%' || :tk1 || '%' or sessao like '%' || :tk1 || '%')
  and not exists (select 1 from pts_hml.eventos where dados::text like '%' || :tk1 || '%'), 'T2: token em claro não aparece em lugar nenhum');
select pg_temp.ok(pg_temp.fase('ORD-20261215-T1AAAAAA', 'sessao_iniciada', :tk2)->>'status' = '403', 'T2: outra sessão não entra');
select pg_temp.ok(pg_temp.fase('ORD-20261215-T1AAAAAA', 'recebida', :tk1)->>'repetida' = 'true' and pg_temp.n_ativ('ORD-20261215-T1AAAAAA', 'recebida') = 1, 'F4: fase repetida → 200 sem nova linha');
select pg_temp.ok(pg_temp.fase('ORD-20261215-T1AAAAAA', 'conclusao', :tk1)->>'status' = '409', 'T2: conclusão fora de ordem → 409');
select pg_temp.ok(pg_temp.fase('ORD-20261215-T1AAAAAA', 'sessao_iniciada', :tk1)->>'status' = '201', 'T2: sessão iniciada');
select pg_temp.ok(public.pts_central_v511('sinal', jsonb_build_object('emissor','dev1-claude','codigo','ORD-20261215-T1AAAAAA','token',:tk2))->>'status' = '403', 'T4: sinal com token errado → 403');
select pg_temp.ok(public.pts_central_v511('sinal', jsonb_build_object('emissor','dev1-claude','codigo','ORD-20261215-T1AAAAAA','token',:tk1))->>'status' = '200', 'T4: sinal com o token');
select pg_temp.ok(pg_temp.fase('ORD-20261215-T1AAAAAA', 'execucao', :tk1)->>'status' = '201', 'T2: execução');
select pg_temp.ok(pg_temp.fase('ORD-20261215-T1AAAAAA', 'conclusao', :tk1, '')->>'status' = '422', 'conclusão sem detalhe → 422');
select pg_temp.ok((pg_temp.fase('ORD-20261215-T1AAAAAA', 'conclusao', :tk1, 'feito: commit x')->'ancora'->>'pts_seq') is not null, 'T6: conclusão publica a âncora no PTS');
select pg_temp.ok(pg_temp.est('ORD-20261215-T1AAAAAA') = 'concluida' and not exists (select 1 from pts_hml.central_travas where agente = 'dev1-claude'), 'T1: conclusão libera a trava');
select pg_temp.ok((select token_final_sha256 = encode(extensions.digest(:tk1, 'sha256'), 'hex') from pts_hml.ordens where ordem_id = 'ORD-20261215-T1AAAAAA'), 'A4: guarda o sha256 do token que encerrou');
select pg_temp.ok(pg_temp.fase('ORD-20261215-T1AAAAAA', 'conclusao', :tk1, 'feito')->>'repetida' = 'true', 'A4: repetição com o token que encerrou → 200');
select pg_temp.ok(pg_temp.fase('ORD-20261215-T1AAAAAA', 'conclusao', :tk2, 'feito')->>'status' = '409', 'A4: outro token em ordem encerrada → 409');
select pg_temp.ok(pg_temp.fase('ORD-20261215-T1AAAAAA', 'impedimento', :tk1, 'x')->>'status' = '409', 'A4: fase nova em ordem encerrada → 409');
select pg_temp.ok((select count(*) = 1 from pts_hml.eventos e join pts_hml.central_ancoras a on a.tarefa = e.tarefa and a.seq = e.seq
  where a.ordem = pg_temp.id('ORD-20261215-T1AAAAAA') and e.dados->>'texto' like '%' || a.ultimo_hash || '%'), 'T6/A5: o último hash está numa nota do PTS (cadeia do registro)');
select pg_temp.ok(pg_temp.v('conferir_fases', '{"codigo":"ORD-20261215-T1AAAAAA"}')->>'integra' = 'true', 'T6: cadeia de fases íntegra e ancorada');
select pg_temp.ok(public.pts_central_v57('conferir_fases', '{"codigo":"ORD-20261215-T1AAAAAA"}')->>'integra' = 'true', 'regressão: conferência da v5.7 continua íntegra (fórmula do hash igual)');
do $$ begin
  begin update pts_hml.ordem_atividade set detalhe = 'adulterado' where ordem = pg_temp.id('ORD-20261215-T1AAAAAA'); raise exception 'atividade alterada';
  exception when others then if sqlerrm = 'atividade alterada' then raise; end if; end;
end $$;
select pg_temp.ok(true, 'atividade continua imutável');
update pts_hml.ordens set ancora = repeat('f', 64) where ordem_id = 'ORD-20261215-T1AAAAAA';
select pg_temp.ok(pg_temp.v('conferir_fases', '{"codigo":"ORD-20261215-T1AAAAAA"}')->>'integra' = 'false', 'A5: âncora trocada é detectada');
update pts_hml.ordens set ancora = pts_hml._ordem_ancora(ordem_id, ord, assinatura) where ordem_id = 'ORD-20261215-T1AAAAAA';

-- ===================================================== fila: B sai por prioridade; espera o intervalo (já estava na fila)
select pg_temp.ok(pg_temp.emitir('ORD-20261215-T1CCCCCC', 'maxima')->>'status' = '201', 'emitida C (máxima)');
select pg_temp.ok(pg_temp.acionar('ORD-20261215-T1CCCCCC')->>'motivo' = 'intervalo', 'C (nova, agente livre, dentro do intervalo) → regra v5.10');
select pg_temp.ok(pg_temp.est('ORD-20261215-T1CCCCCC') = 'impedida', 'regressão v5.10 C1: ordem NOVA barrada pelo intervalo vira impedimento (config padrão)');
select pg_temp.ok((select (v.value->>'ordem_id') = 'ORD-20261215-T1BBBBBB' from jsonb_array_elements(pg_temp.v('reacionar_lista', '{}')) v), 'fila: B (que esperava) é a próxima');
select pg_temp.ok(pg_temp.acionar('ORD-20261215-T1BBBBBB', true)->>'motivo' = 'intervalo mínimo', 'A3/fila: B (já na fila) ESPERA o intervalo, não é impedida');
select pg_temp.ok(pg_temp.est('ORD-20261215-T1BBBBBB') = 'pendente' and (select proxima_em > now() from pts_hml.ordens where ordem_id = 'ORD-20261215-T1BBBBBB'), 'fila: espera com hora marcada');
select pg_temp.ok(jsonb_array_length(pg_temp.v('reacionar_lista', '{}')) = 0, 'fila: fora da lista até a hora');
select pg_temp.passar_intervalo(); update pts_hml.ordens set proxima_em = now() where ordem_id = 'ORD-20261215-T1BBBBBB';
select pg_temp.ok(pg_temp.acionar('ORD-20261215-T1BBBBBB', true)->>'acionar' = 'true', 'fila: B aciona depois do intervalo');
select pg_temp.ok(pg_temp.fase('ORD-20261215-T1BBBBBB', 'recebida', :tk1)->>'status' = '403', 'A9: token antigo (já usado) não assume o acionamento novo');

-- ===================================================== T3 tentativas limitadas (falha não consome teto)
select pg_temp.ok((public.pts_central_v511('acionamento_resultado', jsonb_build_object('acionamento', pg_temp.ultimo_ac('ORD-20261215-T1BBBBBB'), 'status_http', 503, 'resposta', 'indisponível'))->>'nova_tentativa_em') is not null, 'T3: 1ª falha → nova tentativa');
select pg_temp.ok(pg_temp.est('ORD-20261215-T1BBBBBB') = 'pendente' and not exists (select 1 from pts_hml.central_travas where agente = 'dev1-claude'), 'T3: falha devolve à fila e solta a trava');
select pg_temp.ok((select proxima_em between now() + interval '55 seconds' and now() + interval '65 seconds' from pts_hml.ordens where ordem_id = 'ORD-20261215-T1BBBBBB'), 'T3: espera 1 min');
select pg_temp.ok(public.pts_central_v511('acionamento_resultado', jsonb_build_object('acionamento', pg_temp.ultimo_ac('ORD-20261215-T1BBBBBB'), 'status_http', 503))->>'status' = '409', 'T3: resultado repetido → 409 (idempotente)');
select pg_temp.ok(pg_temp.acionar('ORD-20261215-T1BBBBBB', true)->>'motivo' = 'aguardando nova tentativa do canal', 'T3: antes da hora não aciona');
update pts_hml.ordens set proxima_em = now() where ordem_id = 'ORD-20261215-T1BBBBBB';
select pg_temp.ok((pg_temp.acionar('ORD-20261215-T1BBBBBB', true)->>'tentativa')::int = 2, 'A3: 2ª tentativa sem esperar o intervalo de 10 min (a falha não conta)');
select pg_temp.ok((public.pts_central_v511('acionamento_resultado', jsonb_build_object('acionamento', pg_temp.ultimo_ac('ORD-20261215-T1BBBBBB'), 'status_http', 429))->>'nova_tentativa_em')::timestamptz > now() + interval '115 seconds', 'T3: 2ª falha → espera 2 min');
update pts_hml.ordens set proxima_em = now() where ordem_id = 'ORD-20261215-T1BBBBBB';
select pg_temp.ok((pg_temp.acionar('ORD-20261215-T1BBBBBB', true)->>'tentativa')::int = 3, 'A3: com teto 2 a 3ª tentativa NÃO vira teto');
select pg_temp.ok(public.pts_central_v511('acionamento_resultado', jsonb_build_object('acionamento', pg_temp.ultimo_ac('ORD-20261215-T1BBBBBB'), 'status_http', 500))->>'impedida' = 'true', 'T3: 3ª falha → impedimento');
select pg_temp.ok(pg_temp.est('ORD-20261215-T1BBBBBB') = 'impedida' and exists (select 1 from pts_hml.alertas where ordem = pg_temp.id('ORD-20261215-T1BBBBBB') and detalhe like '%canal falhou 3 vezes%'), 'T3: impedimento com alerta');
select pg_temp.ok(exists (select 1 from pts_hml.eventos where dados->>'texto' like '%ORD-20261215-T1BBBBBB%IMPEDIDA (canal)%[âncora:%'), 'T3/T6: nota à Joana com a âncora');
select pg_temp.ok((select count(*) from pts_hml.acionamentos_central a join pts_hml.janelas j on j.encerrada_em is null and a.em >= j.inicio where a.agente = 'dev1-claude' and a.resultado <> 'falhou') = 1, 'A3: só 1 acionamento conta no teto (as 3 falhas não)');

-- ===================================================== /fire sem resultado (ciclo) e retomada 1x da v5.7 com a trava
select pg_temp.ok(pg_temp.emitir('ORD-20261215-T1DDDDDD')->>'status' = '201', 'emitida D');
select pg_temp.passar_intervalo();
select pg_temp.ok(pg_temp.acionar('ORD-20261215-T1DDDDDD')->>'acionar' = 'true', 'D aciona (teto 2: 2º que conta)');
update pts_hml.acionamentos_central set em = em - interval '3 minutes' where id = pg_temp.ultimo_ac('ORD-20261215-T1DDDDDD');
select pg_temp.ok((pts_hml.central_ciclo()->'v511'->>'sem_resultado')::int >= 1, 'T3: ciclo trata /fire sem resultado em 2 min');
select pg_temp.ok((select resultado = 'aceito' from pts_hml.acionamentos_central where id = pg_temp.ultimo_ac('ORD-20261215-T1AAAAAA')), 'T3: sem resultado, mas a sessão chegou (A) → aceito, sem falha');
select pg_temp.ok(pg_temp.est('ORD-20261215-T1DDDDDD') = 'pendente' and (select tentativas_canal = 1 from pts_hml.ordens where ordem_id = 'ORD-20261215-T1DDDDDD'), 'T3: sem resultado = falha com nova tentativa');
update pts_hml.ordens set proxima_em = now() where ordem_id = 'ORD-20261215-T1DDDDDD';
select pg_temp.ok(pg_temp.acionar('ORD-20261215-T1DDDDDD', true)->>'acionar' = 'true', 'D: 2ª tentativa (a sem-resultado não consumiu o teto 2)');
select pg_temp.ok(public.pts_central_v511('acionamento_resultado', jsonb_build_object('acionamento', pg_temp.ultimo_ac('ORD-20261215-T1DDDDDD'), 'status_http', 201))->>'aceito' = 'true', 'D: canal aceitou');
update pts_hml.ordens set atualizada_em = now() - interval '21 minutes' where ordem_id = 'ORD-20261215-T1DDDDDD';
select pg_temp.ok((pts_hml.central_ciclo()->>'reacionar')::int = 1, 'retomada 1x (v5.7) continua');
select pg_temp.ok(pg_temp.est('ORD-20261215-T1DDDDDD') = 'pendente' and not exists (select 1 from pts_hml.central_travas where agente = 'dev1-claude'), 'retomada solta a trava');
select pg_temp.ok(pg_temp.acionar('ORD-20261215-T1DDDDDD', true)->>'motivo' = 'teto', 'regressão v5.10: a retomada conta no teto (teto 2 atingido) → impedimento');
select pg_temp.ok(pg_temp.est('ORD-20261215-T1DDDDDD') = 'impedida', 'D impedida por teto (registrada)');

-- ===================================================== T4 prazo de execução e validade na fila (janela nova, teto 6)
select public.pts_central_janela('encerrar', '{"motivo":"teste"}');
select pg_temp.ok(public.pts_central_janela('abrir', jsonb_build_object('ord', jsonb_build_object('ordem_id','ORD-20261215-JANELA02'), 'assinatura', '{}'::jsonb,
  'humano','renato.couto','agentes', jsonb_build_object('dev1-claude', 6), 'fim', now() + interval '6 hours'))->>'status' = '201', 'janela 2 (teto 6)');
select pg_temp.ok(pg_temp.emitir('ORD-20261215-T4EEEEEE')->>'status' = '201' and pg_temp.emitir('ORD-20261215-T4FFFFFF', 'normal', '40 minutes')->>'status' = '201', 'emitidas E e F (F vale 40 min)');
select pg_temp.passar_intervalo();
select pg_temp.ok(pg_temp.acionar('ORD-20261215-T4EEEEEE')->>'acionar' = 'true', 'E aciona');
select pg_temp.ok(pg_temp.acionar('ORD-20261215-T4FFFFFF')->>'motivo' = 'agente ocupado', 'F espera E');
select pg_temp.ok(pg_temp.fase('ORD-20261215-T4EEEEEE', 'recebida', :tk3)->>'status' = '201' and pg_temp.fase('ORD-20261215-T4EEEEEE', 'execucao', :tk3)->>'status' = '201', 'E em execução');
update pts_hml.config set valor = '0'::jsonb where chave = 'central_prazo_execucao_min';
update pts_hml.ordens set expira_em = now() + interval '20 minutes' where ordem_id = 'ORD-20261215-T4FFFFFF';
select pg_temp.ok((select (x->'v511'->>'prazo_execucao')::int = 1 and (x->'v511'->>'validade_fila')::int = 1 from (select pts_hml.central_ciclo() x) s), 'T4: ciclo impede execução sem sinal e a espera sem validade');
update pts_hml.config set valor = '90'::jsonb where chave = 'central_prazo_execucao_min';
select pg_temp.ok(pg_temp.est('ORD-20261215-T4EEEEEE') = 'impedida' and not exists (select 1 from pts_hml.central_travas where agente = 'dev1-claude'), 'T4: execução sem sinal libera a fila');
select pg_temp.ok(pg_temp.est('ORD-20261215-T4FFFFFF') = 'impedida', 'T4: quem esperou e perdeu validade é impedido (registrado)');
select pg_temp.ok(pg_temp.fase('ORD-20261215-T4EEEEEE', 'conclusao', :tk3, 'tarde')->>'status' = '409', 'T4: sessão que perdeu o prazo não conclui (precisa reabrir)');

-- ===================================================== regressões v5.10 (validade C3, sem janela, J-01)
select pg_temp.ok(pg_temp.emitir('ORD-20261215-T5GGGGGG', 'normal', '20 minutes')->>'status' = '201', 'emitida G (20 min)');
select pg_temp.ok(pg_temp.acionar('ORD-20261215-T5GGGGGG')->>'motivo' = 'validade', 'regressão v5.10 C3: < 25 min → impedimento validade');
select public.pts_central_janela('encerrar', '{"motivo":"teste"}');
select pg_temp.ok(pg_temp.emitir('ORD-20261215-T5HHHHHH')->>'status' = '201', 'emitida H sem janela');
select pg_temp.ok(pg_temp.acionar('ORD-20261215-T5HHHHHH')->>'motivo' = 'sem janela aberta para o agente' and pg_temp.est('ORD-20261215-T5HHHHHH') = 'pendente', 'regressão J-01: sem janela a ordem nova espera (pendente)');
select pg_temp.ok(public.pts_central_janela('abrir', jsonb_build_object('ord', jsonb_build_object('ordem_id','ORD-20261215-JANELA03'), 'assinatura', '{}'::jsonb,
  'humano','renato.couto','agentes', jsonb_build_object('dev1-claude', 3), 'fim', now() + interval '2 hours'))->>'status' = '201', 'janela 3');
select pg_temp.ok((select reacionar from pts_hml.ordens where ordem_id = 'ORD-20261215-T5HHHHHH'), 'regressão J-01: ao abrir, a pendente entra na fila');
select pg_temp.ok(jsonb_array_length(pg_temp.v('reacionar_lista', '{}')) = 1, 'fila: H na lista');
select pg_temp.ok(public.pts_central('painel', '{"dias":1}') ? 'ordens', 'regressão: painel da v5.10 responde');

-- ===================================================== T5 mensagens
select pg_temp.ok(public.pts_central_v511('msg_enviar', '{"porta":"central","para":"dev1-claude","tipo":"pergunta","texto":"qual o commit?","ordem":"ORD-20261215-T1AAAAAA"}')->>'status' = '201', 'C1: central → D1');
select public.pts_central_v511('msg_enviar', '{"porta":"central","para":"dev1-claude","tipo":"pergunta","texto":"qual o commit?","ordem":"ORD-20261215-T1AAAAAA"}')->>'id' as m1 \gset
select pg_temp.ok(public.pts_central_v511('msg_enviar', '{"porta":"central","para":"dev1-claude","tipo":"pergunta","texto":"qual o commit?","ordem":"ORD-20261215-T1AAAAAA"}')->>'repetida' = 'true', 'C1: igual e aberta → a mesma (idempotente)');
select pg_temp.ok(public.pts_central_v511('msg_enviar', '{"porta":"central","de":"joana","para":"dev1-claude","tipo":"aviso","texto":"x"}')->>'status' = '403', 'A7: de declarado diferente do autenticado → 403');
select pg_temp.ok(public.pts_central_v511('msg_enviar', '{"para":"dev1-claude","tipo":"aviso","texto":"x"}')->>'status' = '403', 'A7: sem autenticação → 403');
select pg_temp.ok(public.pts_central_v511('msg_enviar', '{"emissor":"dev1-claude","para":"dev1-claude","tipo":"aviso","texto":"x"}')->>'status' = '422', 'C4: para si mesmo → 422');
select pg_temp.ok(public.pts_central_v511('msg_enviar', '{"porta":"central","para":"dev1-claude","tipo":"resposta","texto":"x"}')->>'status' = '422', 'C3: resposta só por responder');
select pg_temp.ok(jsonb_array_length(public.pts_central_v511('msg_caixa', '{"emissor":"dev1-claude"}')->'mensagens') = 1, 'caixa do D1 com 1 mensagem');
select pg_temp.ok(public.pts_central_v511('msg_confirmar', jsonb_build_object('emissor','d3-hml','id',:'m1'))->>'status' = '403', 'C2: só o destinatário confirma');
select pg_temp.ok(public.pts_central_v511('msg_responder', jsonb_build_object('emissor','dev1-claude','id',:'m1','texto','abc','pts',jsonb_build_object('tarefa','TSK-20261213-DEV102','seq',1)))->>'status' = '409', 'C3: responder antes de confirmar → 409');
select pg_temp.ok(public.pts_central_v511('msg_confirmar', jsonb_build_object('emissor','dev1-claude','id',:'m1'))->>'status' = '201', 'C2: D1 confirma');
select pg_temp.ok(public.pts_central_v511('msg_confirmar', jsonb_build_object('emissor','dev1-claude','id',:'m1'))->>'repetida' = 'true', 'C2: confirmar de novo → 200');
select pg_temp.ok(public.pts_central_v511('msg_responder', jsonb_build_object('emissor','dev1-claude','id',:'m1','texto','abc','pts',jsonb_build_object('tarefa','TSK-20261213-DEV102','seq',9999)))->>'erro' like 'A6: evento PTS inexistente%', 'A6: referência inventada → 422');
select pg_temp.ok(public.pts_central_v511('msg_responder', jsonb_build_object('emissor','dev1-claude','id',:'m1','texto','abc','pts',jsonb_build_object('tarefa','TSK-20261213-DEV102','seq',(select min(seq) from pts_hml.eventos where emissor = 'solutions-estudio'))))->>'erro' like 'A6: o evento PTS não foi gravado%', 'A6: evento de outro emissor → 422');
select pg_temp.ok(public.pts_central_v511('msg_responder', jsonb_build_object('emissor','dev1-claude','id',:'m1','texto','abc','pts',jsonb_build_object('tarefa','TSK-20261213-DEV102','seq',(select min(seq) from pts_hml.eventos where emissor = 'dev1-claude'))))->>'erro' like 'A6: o evento PTS é anterior%', 'A6: evento do D1 anterior à pergunta → 422');
select (pts_hml.registrar_evento('dev1-claude','TSK-20261213-DEV102',(select seq + 1 from pts_hml.tarefas where id = 'TSK-20261213-DEV102'),'dev1-claude',now(),'{"tipo":"nota","texto":"[D1] commit abc"}',null))->>'seq' as seq_d1 \gset
select pg_temp.ok((select (r->>'status') = '201' and r->>'pts_sha256' = (select sha256 from pts_hml.eventos where tarefa = 'TSK-20261213-DEV102' and seq = :seq_d1)
  from (select public.pts_central_v511('msg_responder', jsonb_build_object('emissor','dev1-claude','por','dev1-claude','id',:'m1','texto','commit abc','pts',jsonb_build_object('tarefa','TSK-20261213-DEV102','seq',:seq_d1))) r) s), 'C3/A6: resposta com evento real do D1, sha256 do evento guardado');
select pg_temp.ok((select de = 'dev1-claude' and para = 'central' and tipo = 'resposta' and em_resposta_a = :'m1' from pts_hml.central_mensagens where id = (select resposta from pts_hml.central_mensagens where id = :'m1')), 'C4: resposta no sentido oposto');
select pg_temp.ok(public.pts_central_v511('msg_responder', jsonb_build_object('emissor','dev1-claude','id',:'m1','texto','commit abc','pts',jsonb_build_object('tarefa','TSK-20261213-DEV102','seq',:seq_d1)))->>'repetida' = 'true', 'C3: responder de novo com a mesma referência → 200');
select pg_temp.ok(public.pts_central_v511('msg_enviar', '{"porta":"central","para":"dev1-claude","tipo":"pergunta","texto":"qual o commit?","ordem":"ORD-20261215-T1AAAAAA"}')->>'status' = '201', 'A8: a mesma pergunta pode ser feita de novo depois de respondida');
select pg_temp.ok(public.pts_central_v511('msg_enviar', '{"emissor":"dev1-claude","para":"joana","tipo":"pergunta","texto":"posso seguir?","chave":"d1-q-1"}')->>'status' = '201', 'C4: agente → Joana com chave');
select pg_temp.ok(public.pts_central_v511('msg_enviar', '{"emissor":"dev1-claude","para":"joana","tipo":"pergunta","texto":"posso seguir?","chave":"d1-q-1"}')->>'repetida' = 'true', 'chave: mesma chave e conteúdo → a mesma');
select pg_temp.ok(public.pts_central_v511('msg_enviar', '{"emissor":"dev1-claude","para":"joana","tipo":"pergunta","texto":"outra coisa","chave":"d1-q-1"}')->>'status' = '422', 'chave: mesma chave, outro conteúdo → 422');
update pts_hml.central_mensagens set enviada_em = now() - interval '6 minutes' where estado = 'enviada';
select pts_hml.central_ciclo();
update pts_hml.central_mensagens set enviada_em = now() - interval '6 minutes' where estado = 'enviada';
select pts_hml.central_ciclo();
update pts_hml.central_mensagens set enviada_em = now() - interval '6 minutes' where estado = 'enviada';
select pg_temp.ok((pts_hml.central_ciclo()->'v511'->>'msg_sem_confirmacao')::int >= 1, 'C2: depois de 2 reenvios → sem_confirmacao');
select pg_temp.ok(exists (select 1 from pts_hml.alertas where tipo = 'mensagem_sem_confirmacao'), 'C2: sem confirmação vira alerta (nada silencioso)');
select pg_temp.ok(exists (select 1 from pts_hml.central_mensagens_hist where tipo = 'reenviada'), 'C2: reenvios registrados');
select pg_temp.ok(pg_temp.v('conferir_mensagens', '{}')->>'integra' = 'true', 'C5: histórico de mensagens íntegro');
select pg_temp.ok(exists (select 1 from pts_hml.central_ancoras a join pts_hml.eventos e on e.tarefa = a.tarefa and e.seq = a.seq where a.escopo = 'mensagens' and e.dados->>'texto' like '%' || a.ultimo_hash || '%'), 'T6: histórico de mensagens ancorado no PTS');
do $$ begin
  begin update pts_hml.central_mensagens_hist set por = 'x'; raise exception 'hist alterado';
  exception when others then if sqlerrm = 'hist alterado' then raise; end if; end;
end $$;
select pg_temp.ok(true, 'C5: histórico imutável');

-- ===================================================== cascas: caminhos antigos passam pela v5.11
select pg_temp.ok(public.pts_central('fase', '{"emissor":"dev1-claude","codigo":"ORD-20261215-T5HHHHHH","fase":"recebida","sessao":"x"}')->>'status' = '422', 'casca: pts_central(fase) sem token → 422 (v5.11)');
select pg_temp.ok(jsonb_array_length(public.pts_central_v57('reacionar_lista', '{}')) = 1, 'casca: pts_central_v57(reacionar_lista) = lista da v5.11');
select pg_temp.ok(public.pts_central_v57('alertas', '{}') is not null and public.pts_central('minhas', '{"emissor":"dev1-claude"}') ? 'ordens', 'casca: demais operações seguem iguais');
select pg_temp.ok((public.pts_central('acionar_checar', jsonb_build_object('id', pg_temp.id('ORD-20261215-T5HHHHHH'), 'reacionamento', 'true'))->>'acionar')::boolean, 'casca: pts_central(acionar_checar) é o da v5.11');
select pg_temp.ok(exists (select 1 from pts_hml.central_travas where ordem = pg_temp.id('ORD-20261215-T5HHHHHH')), 'casca: … e cria a trava');
select pg_temp.ok(public.pts_central('acionamento_resultado', jsonb_build_object('acionamento', pg_temp.ultimo_ac('ORD-20261215-T5HHHHHH'), 'status_http', 200))->>'aceito' = 'true', 'casca: pts_central(acionamento_resultado) é o da v5.11');
select pg_temp.ok(pg_temp.fase('ORD-20261215-T5HHHHHH', 'recebida', :tk5)->>'status' = '201' and pg_temp.fase('ORD-20261215-T5HHHHHH', 'execucao', :tk5)->>'status' = '201'
  and pg_temp.fase('ORD-20261215-T5HHHHHH', 'conclusao', :tk5, 'fim do teste')->>'status' = '201', 'H concluída (nada em andamento para a volta)');

-- ===================================================== permissões
select pg_temp.ok(not has_function_privilege('authenticated', 'public.pts_central_v511(text, jsonb)', 'execute') and not has_function_privilege('anon', 'public.pts_central_v511(text, jsonb)', 'execute')
  and has_function_privilege('service_role', 'public.pts_central_v511(text, jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.pts_central(text, jsonb)', 'execute') and not has_function_privilege('anon', 'public.pts_central_v510(text, jsonb)', 'execute')
  and has_function_privilege('service_role', 'public.pts_central(text, jsonb)', 'execute') and has_function_privilege('service_role', 'public.pts_central_v57(text, jsonb)', 'execute'), 'permissões: só service_role chama as portas (novas e cascas)');
select pg_temp.ok(not has_table_privilege('authenticated', 'pts_hml.central_travas', 'select') and not has_table_privilege('anon', 'pts_hml.central_mensagens', 'select'), 'permissões: tabelas novas fechadas');
select pg_temp.ok((select count(*) = 0 from pts_hml.canais where ativo and agente <> 'dev1-claude'), 'nenhum canal ligado além do da janela de teste');
\echo FIM_V511_OK

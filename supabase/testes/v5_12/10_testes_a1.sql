-- A1 · fila por intervalo no servidor (v5.12). Cada "ok - …" é uma asserção; a 1ª falha para o script.
\ir 01_ajudantes.sql

-- ============ preparação: janela do D1 com teto 3 e intervalo 10 (canal ligado pela janela)
select pg_temp.ok(pg_temp.abrir(3)->>'status' = '201', 'janela aberta (D1 teto 3, intervalo 10)');
select pg_temp.ok(pg_temp.emitir('ORD-20261216-A1AAAAAA')->>'status' = '201' and pg_temp.emitir('ORD-20261216-A1BBBBBB')->>'status' = '201', 'ordens A e B emitidas');
select pg_temp.ok(pg_temp.acionar('ORD-20261216-A1AAAAAA')->>'acionar' = 'true', 'A aciona (1º acionamento da janela)');
select pg_temp.ok(pg_temp.concluir('ORD-20261216-A1AAAAAA'), 'sessão de A chega e conclui (trava liberada)');

-- ============ A1-1 barrada pelo intervalo → fila (não impedimento)
select pg_temp.ok((pg_temp.acionar('ORD-20261216-A1BBBBBB') @> '{"acionar":false,"fila":true,"motivo":"intervalo mínimo"}'), 'A1-1: B barrada pelo intervalo entra na fila do servidor');
select pg_temp.ok(pg_temp.fila('ORD-20261216-A1BBBBBB') = 'pendente' and pg_temp.est('ORD-20261216-A1BBBBBB') = 'pendente', 'A1-1: 1 linha pendente e a ordem continua pendente');
select pg_temp.ok(not exists (select 1 from pts_hml.ordem_atividade where ordem = pg_temp.id('ORD-20261216-A1BBBBBB') and fase = 'impedimento'), 'A1-1: nenhum impedimento na ordem');
select pg_temp.ok((select liberada_em = (select max(em) from pts_hml.acionamentos_central) + interval '10 minutes' from pts_hml.fila_intervalo where ordem = 'ORD-20261216-A1BBBBBB'), 'A1-1: liberada_em = último acionamento + intervalo');
select pg_temp.ok((select count(*) = 1 from pts_hml.ordem_atividade where ordem = pg_temp.id('ORD-20261216-A1BBBBBB') and fase = 'aguardando' and detalhe like 'A1:%'), 'A1-1: espera registrada (fase aguardando, 1 vez)');
select pg_temp.ok(pg_temp.acionar('ORD-20261216-A1BBBBBB')->>'motivo' like 'na fila A1%', 'A1-1: a cancela não aciona por fora da fila (disparo único)');
select pg_temp.ok(not exists (select 1 from jsonb_array_elements(public.pts_central_v57('reacionar_lista', '{}')) x where x->>'ordem_id' = 'ORD-20261216-A1BBBBBB'), 'A1-1: reacionar_lista não lista ordem conduzida pela fila');
select pg_temp.ok(jsonb_array_length(pg_temp.varrer()->'disparar') = 0 and pg_temp.fila('ORD-20261216-A1BBBBBB') = 'pendente', 'A1-1: antes de vencer a varredura não dispara');
do $$ begin
  begin insert into pts_hml.fila_intervalo (ordem, ordem_ref, para, liberada_em) values ('ORD-X', pg_temp.id('ORD-20261216-A1AAAAAA'), 'dev1-claude', now()); raise exception 'código inválido entrou';
  exception when check_violation then raise notice 'ok - R-04: código fora do padrão não entra na fila (check)'; end;
  begin delete from pts_hml.fila_intervalo; raise exception 'apagou';
  exception when raise_exception then if sqlerrm like '%não se apaga%' then raise notice 'ok - P-3: linha da fila não se apaga'; else raise; end if; end;
end $$;

-- ============ A1-4 outro acionamento no meio → aguarda o novo intervalo (F7)
select pg_temp.passar(8);
insert into pts_hml.acionamentos_central (ordem, agente, resultado, status_http, em, tentativa) values (pg_temp.id('ORD-20261216-A1AAAAAA'), 'dev1-claude', 'aceito', 200, now() - interval '1 minute', 9);
select pg_temp.passar(3);   -- B venceu (8+3 > 10), mas houve acionamento há 4 min
select pg_temp.ok((select liberada_em <= now() from pts_hml.fila_intervalo where ordem = 'ORD-20261216-A1BBBBBB'), 'A1-4: B vencida');
select pg_temp.ok((pg_temp.varrer() @> '{"esperando":1,"disparar":[]}'), 'A1-4: F7 — outro acionamento no meio: aguardar');
select pg_temp.ok((select estado = 'pendente' and voltas = 1 and liberada_em > now() + interval '5 minutes' from pts_hml.fila_intervalo where ordem = 'ORD-20261216-A1BBBBBB'), 'A1-4: nova liberação = acionamento do meio + intervalo');

-- ============ disparo: decisão e reivindicação na mesma transação
select pg_temp.passar(7);
create temp table v1 as select pg_temp.varrer() as r;
select pg_temp.ok((select jsonb_array_length(r->'disparar') = 1 and r->'disparar'->0->>'ordem_id' = 'ORD-20261216-A1BBBBBB' and r->'disparar'->0 ? 'assinatura' and r->'disparar'->0 ? 'ord' from v1), 'A1: vencida e F0–F7 ok → 1 disparo (com ordem e assinatura para a função conferir antes do /fire)');
select pg_temp.ok(pg_temp.fila('ORD-20261216-A1BBBBBB') = 'disparando' and pg_temp.est('ORD-20261216-A1BBBBBB') = 'acionada'
  and (select ordem = pg_temp.id('ORD-20261216-A1BBBBBB') from pts_hml.central_travas where agente = 'dev1-claude'), 'R-03: disparando + trava + acionamento no mesmo commit');
select pg_temp.ok(jsonb_array_length(pg_temp.varrer()->'disparar') = 0, 'disparo único: a 2ª varredura não dispara de novo');
select pg_temp.ok(public.pts_central('fila_resultado', jsonb_build_object('codigo','ORD-20261216-A1BBBBBB','acionamento', 999999,'status_http',200))->>'status' = '409', '409: resultado de outro acionamento');
select pg_temp.ok(public.pts_central('fila_resultado', jsonb_build_object('codigo','ORD-20261216-A1BBBBBB','acionamento', pg_temp.ultimo_ac('ORD-20261216-A1BBBBBB'),'status_http',200,'resposta','ok'))->>'fila' = 'disparada', 'P-1: 2xx → disparada (teto consumido após envio aceito)');
select pg_temp.ok(public.pts_central('fila_resultado', jsonb_build_object('codigo','ORD-20261216-A1BBBBBB','acionamento', pg_temp.ultimo_ac('ORD-20261216-A1BBBBBB'),'status_http',200))->>'status' = '409', '409: resultado repetido');
select pg_temp.ok(pg_temp.consumo() = 3, 'P-1: consumo = 3 (A, o do meio, B)');
do $$ begin
  begin update pts_hml.fila_intervalo set estado = 'pendente' where ordem = 'ORD-20261216-A1BBBBBB'; raise exception 'voltou';
  exception when raise_exception then if sqlerrm like '%terminal%' then raise notice 'ok - estado terminal não volta (sem redisparo)'; else raise; end if; end;
end $$;
select pg_temp.ok(pg_temp.concluir('ORD-20261216-A1BBBBBB'), 'sessão de B conclui');

-- ============ A1-3 teto atingido entre barrar e vencer
select pg_temp.ok(pg_temp.emitir('ORD-20261216-A1CCCCCC')->>'status' = '201', 'C emitida');
select pg_temp.passar(5);
select pg_temp.ok(pg_temp.acionar('ORD-20261216-A1CCCCCC')->>'acionar' = 'false', 'C: teto 3 já consumido → não aciona');
select pg_temp.ok(pg_temp.est('ORD-20261216-A1CCCCCC') = 'impedida' and pg_temp.fila('ORD-20261216-A1CCCCCC') is null, 'C1: teto é impedimento direto (não entra na fila)');

-- ============ nova janela (teto 4) para os casos de envio
select public.pts_central_janela('encerrar', '{"motivo":"teste"}');
select pg_temp.passar(30);
select pg_temp.ok(pg_temp.abrir(4)->>'status' = '201', 'nova janela (teto 4)');
select pg_temp.ok(pg_temp.aciona_conclui('ORD-20261216-A1EEEEEE'), 'E aciona e conclui (consumo 1)');

-- ============ P-1 recusa HTTP definitiva → estorno transacional
select pg_temp.ok((pg_temp.barrar('ORD-20261216-A1FFFFFF')->>'fila')::boolean, 'F barrada → fila');
select pg_temp.passar(11);
select pg_temp.ok(jsonb_array_length(pg_temp.varrer()->'disparar') = 1, 'F disparando');
select pg_temp.ok(pg_temp.consumo() = 2, 'P-1: teto reservado na reivindicação (consumo 2)');
select pg_temp.ok(pg_temp.resultado('ORD-20261216-A1FFFFFF', '{"status_http":503,"resposta":"indisponível"}') @> '{"fila":"falha_envio","estorno":true}', 'P-1: 503 → falha_envio com estorno');
select pg_temp.ok(pg_temp.consumo() = 1 and (select estorno like 'recusa HTTP 503%' and resultado = 'falhou' from pts_hml.acionamentos_central where id = pg_temp.ultimo_ac('ORD-20261216-A1FFFFFF')), 'P-1: estorno na mesma transação (consumo volta a 1)');
select pg_temp.ok(pg_temp.est('ORD-20261216-A1FFFFFF') = 'pendente' and (select tentativas_canal = 1 from pts_hml.ordens where ordem_id = 'ORD-20261216-A1FFFFFF')
  and not exists (select 1 from pts_hml.central_travas), 'falha de canal segue a T3 da v5.11 (nova tentativa limitada); trava solta');
update pts_hml.ordens set estado = 'cancelada', reacionar = false where ordem_id = 'ORD-20261216-A1FFFFFF' and estado = 'pendente';

-- ============ R-02/F-01 sem retorno → não estorna, não redispara, impedimento para o Renato
insert into pts_hml.acionamentos_central (ordem, agente, resultado, status_http, em, tentativa) values (pg_temp.id('ORD-20261216-A1EEEEEE'), 'dev1-claude', 'aceito', 200, now(), 9);
select pg_temp.ok((pg_temp.barrar('ORD-20261216-A1GGGGGG')->>'fila')::boolean, 'G barrada → fila');
select pg_temp.passar(11);
select pg_temp.ok(jsonb_array_length(pg_temp.varrer()->'disparar') = 1, 'G sai da fila');
select pg_temp.ok(pg_temp.fila('ORD-20261216-A1GGGGGG') = 'disparando', 'G disparando');
update pts_hml.acionamentos_central set em = em - interval '3 minutes' where id = pg_temp.ultimo_ac('ORD-20261216-A1GGGGGG');
select pts_hml._central_ciclo_v511();   -- o ciclo da v5.11 fecha /fire sem resultado em 2 min
select pg_temp.ok(pg_temp.fila('ORD-20261216-A1GGGGGG') = 'sem_retorno' and pg_temp.est('ORD-20261216-A1GGGGGG') = 'impedida', 'R-02: sem retorno → sem_retorno + impedimento (não volta à fila)');
select pg_temp.ok((select estorno is null and resultado = 'falhou' and status_http is null from pts_hml.acionamentos_central where id = pg_temp.ultimo_ac('ORD-20261216-A1GGGGGG')) and pg_temp.consumo() = 3,
  'F-01: sem retorno NÃO estorna (pode ter chegado): consumo 3 = E + meio + G');
select pg_temp.ok(exists (select 1 from pts_hml.alertas where chave = 'fila_sem_retorno:' || pg_temp.ultimo_ac('ORD-20261216-A1GGGGGG')), 'R-02: alerta para o Renato');
select pg_temp.ok(jsonb_array_length(pg_temp.varrer()->'disparar') = 0, 'R-02: a varredura não redispara');
select pg_temp.ok((select count(*) = 1 from pts_hml.acionamentos_central where ordem = pg_temp.id('ORD-20261216-A1GGGGGG')), 'R-02: um único acionamento de G');

-- ============ assinatura recusada pela função antes do /fire → estorno + impedimento
insert into pts_hml.acionamentos_central (ordem, agente, resultado, status_http, em, tentativa) values (pg_temp.id('ORD-20261216-A1EEEEEE'), 'dev1-claude', 'falhou', 500, now(), 9);
insert into pts_hml.acionamentos_central (ordem, agente, resultado, em, tentativa, estorno) values (pg_temp.id('ORD-20261216-A1EEEEEE'), 'dev1-claude', 'aceito', now(), 9, null);
select pg_temp.ok((pg_temp.barrar('ORD-20261216-A1HHHHHH')->>'fila') is null, 'H: teto 4 consumido (E, meio, G, extra) → não entra na fila');
select pg_temp.ok(pg_temp.est('ORD-20261216-A1HHHHHH') = 'impedida' and exists (select 1 from pts_hml.ordem_atividade where ordem = pg_temp.id('ORD-20261216-A1HHHHHH') and fase = 'impedimento' and detalhe like '%teto%'),
  'F-01/P-1 na cancela: o sem retorno de G conta no teto → H impedida por TETO (a v5.11 sozinha contaria 3 e impediria por intervalo)');
select public.pts_central_janela('encerrar', '{"motivo":"teste"}');
select pg_temp.passar(30);
select pg_temp.ok(pg_temp.abrir(4)->>'status' = '201', 'nova janela (teto 4)');
insert into pts_hml.acionamentos_central (ordem, agente, resultado, status_http, em, tentativa) values (pg_temp.id('ORD-20261216-A1EEEEEE'), 'dev1-claude', 'aceito', 200, now(), 9);
select pg_temp.ok((pg_temp.barrar('ORD-20261216-A1IIIIII')->>'fila')::boolean, 'I barrada → fila');
select pg_temp.passar(11);
select pg_temp.ok(jsonb_array_length(pg_temp.varrer()->'disparar') = 1, 'I disparando');
select pg_temp.ok(pg_temp.consumo() = 2, 'I: teto reservado (consumo 2)');
select pg_temp.ok(pg_temp.resultado('ORD-20261216-A1IIIIII', '{"assinatura_recusada":"true","motivo":"chave j1 retirada"}') @> '{"fila":"impedida","estorno":true}', 'A1-3: chave retirada (assinatura recusada antes do /fire) → impedida com estorno');
select pg_temp.ok(pg_temp.est('ORD-20261216-A1IIIIII') = 'impedida' and pg_temp.consumo() = 1 and not exists (select 1 from pts_hml.central_travas), 'A1-3: ordem impedida, teto estornado (consumo 1), trava solta');

-- ============ A1-3 revogação: janela encerrada entre barrar e vencer
insert into pts_hml.acionamentos_central (ordem, agente, resultado, status_http, em, tentativa) values (pg_temp.id('ORD-20261216-A1EEEEEE'), 'dev1-claude', 'aceito', 200, now(), 9);
select pg_temp.ok((pg_temp.barrar('ORD-20261216-A1JJJJJJ')->>'fila')::boolean, 'J barrada → fila');
select public.pts_central_janela('encerrar', '{"motivo":"revogada pelo Renato (teste)"}');
select pg_temp.passar(11);
select pg_temp.ok(pg_temp.varrer() @> '{"impedidas":1,"disparar":[]}', 'A1-3: REVOGAÇÃO da janela → varredura impede, sem disparo');
select pg_temp.ok(pg_temp.fila('ORD-20261216-A1JJJJJJ') = 'impedida' and pg_temp.est('ORD-20261216-A1JJJJJJ') = 'impedida'
  and (select motivo like 'janela:%' from pts_hml.fila_intervalo where ordem = 'ORD-20261216-A1JJJJJJ'), 'A1-3: J impedida com motivo janela');

-- ============ A1-3 expiração: validade fica curta enquanto espera
select pg_temp.ok(pg_temp.abrir(4)->>'status' = '201', 'nova janela (teto 4)');
insert into pts_hml.acionamentos_central (ordem, agente, resultado, status_http, em, tentativa) values (pg_temp.id('ORD-20261216-A1EEEEEE'), 'dev1-claude', 'aceito', 200, now(), 9);
select pg_temp.ok((pg_temp.barrar('ORD-20261216-A1KKKKKK', '50 minutes')->>'fila')::boolean, 'K (validade 50 min) barrada → fila');
select pg_temp.passar(11);
update pts_hml.ordens set expira_em = now() + interval '20 minutes' where ordem_id = 'ORD-20261216-A1KKKKKK';   -- o tempo passou: faltam 20 min
select pg_temp.ok(pg_temp.varrer() @> '{"impedidas":1,"disparar":[]}', 'A1-3: EXPIRAÇÃO → varredura impede, sem disparo');
select pg_temp.ok(pg_temp.fila('ORD-20261216-A1KKKKKK') = 'impedida' and pg_temp.est('ORD-20261216-A1KKKKKK') = 'impedida'
  and (select motivo like 'validade:%' from pts_hml.fila_intervalo where ordem = 'ORD-20261216-A1KKKKKK'), 'A1-3: K impedida com motivo validade (< 25 min)');
insert into pts_hml.acionamentos_central (ordem, agente, resultado, status_http, em, tentativa) values (pg_temp.id('ORD-20261216-A1EEEEEE'), 'dev1-claude', 'aceito', 200, now(), 9);
select pg_temp.ok((pg_temp.barrar('ORD-20261216-A1LLLLLL', '30 minutes')->>'fila') is null, 'L (validade 30 min) não entra na fila');
select pg_temp.ok(pg_temp.est('ORD-20261216-A1LLLLLL') = 'impedida', 'validade que não cobre intervalo + 25 min não entra na fila (impedimento da v5.11)');

-- ============ R-04 linha envenenada: só ela vira impedida, a varredura segue
insert into pts_hml.acionamentos_central (ordem, agente, resultado, status_http, em, tentativa) values (pg_temp.id('ORD-20261216-A1EEEEEE'), 'dev1-claude', 'aceito', 200, now() - interval '1 minute', 9);
select pg_temp.ok((pg_temp.barrar('ORD-20261216-A1MMMMMM')->>'fila')::boolean, 'M barrada → fila');
select pg_temp.ok((pg_temp.barrar('ORD-20261216-A1NNNNNN')->>'fila')::boolean, 'N barrada → fila');
update pts_hml.fila_intervalo set liberada_em = liberada_em - interval '1 second' where ordem = 'ORD-20261216-A1MMMMMM';   -- M primeiro na varredura
create or replace function pg_temp.veneno() returns trigger language plpgsql as $$ begin if new.ordem = pg_temp.id('ORD-20261216-A1MMMMMM') then raise exception 'linha envenenada'; end if; return new; end $$;
create trigger zz_veneno before insert on pts_hml.ordem_atividade for each row execute function pg_temp.veneno();
select pg_temp.passar(11);
create temp table v2 as select pg_temp.varrer() as r;
drop trigger zz_veneno on pts_hml.ordem_atividade;
select pg_temp.ok((select (r->>'erros')::int = 1 and jsonb_array_length(r->'disparar') = 1 and r->'disparar'->0->>'ordem_id' = 'ORD-20261216-A1NNNNNN' from v2), 'R-04: erro em M não derruba a varredura; N dispara');
select pg_temp.ok(pg_temp.fila('ORD-20261216-A1MMMMMM') = 'impedida' and (select motivo like 'erro na varredura:%linha envenenada%' from pts_hml.fila_intervalo where ordem = 'ORD-20261216-A1MMMMMM'), 'R-04: só M vira impedida, com o erro');
select pg_temp.ok((select not reacionar from pts_hml.ordens where ordem_id = 'ORD-20261216-A1MMMMMM') and exists (select 1 from pts_hml.alertas where chave = 'fila_erro:' || pg_temp.id('ORD-20261216-A1MMMMMM'))
  and not exists (select 1 from jsonb_array_elements(public.pts_central_v57('reacionar_lista', '{}')) x where x->>'ordem_id' = 'ORD-20261216-A1MMMMMM'), 'R-04: M não fica no reacionamento automático (nem a fase pôde ser gravada): parada + alerta');
select pg_temp.ok(pg_temp.concluir('ORD-20261216-A1NNNNNN'), 'N: resultado 200 (fila disparada) e a sessão conclui');
select pg_temp.ok(pg_temp.fila('ORD-20261216-A1NNNNNN') = 'disparada', 'N disparada');

-- ============ ordem cancelada fora da fila fecha a linha junto
select public.pts_central_janela('encerrar', '{"motivo":"teste"}');
select pg_temp.passar(30);
select pg_temp.ok(pg_temp.abrir(4)->>'status' = '201', 'nova janela (teto 4)');
insert into pts_hml.acionamentos_central (ordem, agente, resultado, status_http, em, tentativa) values (pg_temp.id('ORD-20261216-A1EEEEEE'), 'dev1-claude', 'aceito', 200, now(), 9);
select pg_temp.ok((pg_temp.barrar('ORD-20261216-A1OOOOOO')->>'fila')::boolean, 'O barrada → fila');
select pts_hml._fase(pg_temp.id('ORD-20261216-A1OOOOOO'), 'dev1-claude', 'cancelada', 'Renato cancelou (teste)', null, 'renato');
select pg_temp.ok(pg_temp.fila('ORD-20261216-A1OOOOOO') = 'impedida', 'ordem cancelada fora da fila → linha impedida (nada fica pendurado)');

-- ============ código fora do padrão da fila: comportamento da v5.11 (impedimento por intervalo)
select pg_temp.ok((pg_temp.barrar('ORD-20261216-A1PPPP')->>'fila') is null, 'código curto: barrar sem fila');
select pg_temp.ok(pg_temp.est('ORD-20261216-A1PPPP') = 'impedida', 'R-04: código fora do padrão não entra; v5.11 impede');

-- ============ permissões: nada novo exposto
select pg_temp.ok(not has_function_privilege('service_role', 'public.pts_central_v512(text,jsonb)', 'execute') and not has_function_privilege('anon', 'public.pts_central_v512(text,jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.pts_central_v512(text,jsonb)', 'execute'), 'permissões: porta v5.12 sem execute para anon/authenticated/service_role');
select pg_temp.ok(has_function_privilege('service_role', 'public.pts_central(text,jsonb)', 'execute') and not has_function_privilege('authenticated', 'public.pts_central(text,jsonb)', 'execute')
  and not has_table_privilege('anon', 'pts_hml.fila_intervalo', 'select') and not has_table_privilege('authenticated', 'pts_hml.fila_intervalo', 'select'), 'permissões: as de antes, fila fechada');
select pg_temp.ok(public.pts_central_v57('conferir_fases', '{"codigo":"ORD-20261216-A1BBBBBB"}')->>'integra' = 'true', 'cadeia das fases da ordem B íntegra na conferência da v5.7');
\echo FIM_A1_OK

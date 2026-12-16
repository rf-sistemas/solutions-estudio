-- PROPOSTA T3 (v5.14, ORD-20261216-RYEKW9NL): fora da fila, retorno incerto do /fire NÃO gera nova tentativa automática.
-- Banco NOVO: base + v5.12 + v5.13 + v5.14. No fim: volta na ordem v5.14 → v5.13 → v5.12 (a v5.12 recusa se a v5.14 ainda estiver).
\ir 01_ajudantes.sql
create or replace function pg_temp.res(cod text, st int) returns jsonb language sql as $$
  select public.pts_central('acionamento_resultado', jsonb_build_object('acionamento', pg_temp.ultimo_ac(cod), 'status_http', st, 'resposta', 'canal ' || st)) $$;
create or replace function pg_temp.aciona(cod text) returns boolean language plpgsql as $$
begin
  perform pg_temp.passar(11);
  if pg_temp.emitir(cod)->>'status' <> '201' then return false; end if;
  return pg_temp.acionar(cod)->>'acionar' = 'true';
end $$;
create or replace function pg_temp.sem_redisparo(cod text) returns boolean language sql as $$
  select pg_temp.est(cod) = 'impedida' and not (select reacionar from pts_hml.ordens where ordem_id = cod)
     and (select count(*) = 1 from pts_hml.acionamentos_central where ordem = pg_temp.id(cod))
     and not exists (select 1 from jsonb_array_elements(public.pts_central_v57('reacionar_lista', '{}')) x where x->>'ordem_id' = cod)
     and not exists (select 1 from pts_hml.central_travas) $$;
create or replace function pg_temp.fechar(cod text) returns boolean language plpgsql as $$
begin
  if pg_temp.fase(cod, 'sessao_iniciada')->>'status' <> '201' or pg_temp.fase(cod, 'execucao')->>'status' <> '201'
     or pg_temp.fase(cod, 'conclusao', 'feito')->>'status' <> '201' then return false; end if;
  return pg_temp.est(cod) = 'concluida';
end $$;
select pg_temp.ok(to_regprocedure('pts_hml._central_resultado_v512(bigint,integer,text)') is not null, 'v5.14 aplicada sobre a v5.12');
select pg_temp.ok(pg_temp.abrir(12)->>'status' = '201', 'janela (teto 12)');

-- retorno ambíguo por fora da fila → impedimento, sem nova tentativa
select pg_temp.ok(pg_temp.aciona('ORD-20261216-T3504000'), 'T3: ordem acionada pela v5.11 (fora da fila)');
select pg_temp.ok(pg_temp.res('ORD-20261216-T3504000', 504) @> '{"t3":"sem_retorno","estorno":false,"status_http":504}' and not (pg_temp.res('ORD-20261216-T3504000', 504) ? 'nova_tentativa_em'),
  'T3: 504 → sem nova tentativa (resposta t3 sem_retorno); repetição do resultado não muda nada');
select pg_temp.ok(pg_temp.sem_redisparo('ORD-20261216-T3504000'), 'T3: 504 → impedida, sem reacionar, 1 acionamento, fora da reacionar_lista, trava solta');
select pg_temp.ok((select resultado = 'falhou' and status_http = 504 and estorno is null from pts_hml.acionamentos_central where id = pg_temp.ultimo_ac('ORD-20261216-T3504000'))
  and exists (select 1 from pts_hml.alertas where chave = 't3_sem_retorno:' || pg_temp.ultimo_ac('ORD-20261216-T3504000'))
  and exists (select 1 from pts_hml.ordem_atividade where ordem = pg_temp.id('ORD-20261216-T3504000') and fase = 'acionamento_falhou' and detalhe like '%SEM nova tentativa%'),
  'T3: acionamento falhou com 504 (sem estorno), fase acionamento_falhou e alerta para o Renato');
select pg_temp.ok(pg_temp.consumo() = 1, 'T3: o 504 consome o teto');
select pg_temp.ok(pg_temp.aciona('ORD-20261216-T3500000') and pg_temp.res('ORD-20261216-T3500000', 500) ? 't3' and pg_temp.sem_redisparo('ORD-20261216-T3500000'), 'T3: 500 → mesmo tratamento');
select pg_temp.ok(pg_temp.aciona('ORD-20261216-T3408000') and pg_temp.res('ORD-20261216-T3408000', 408) ? 't3' and pg_temp.sem_redisparo('ORD-20261216-T3408000'), 'T3: 408 → mesmo tratamento');
-- sem resultado em 2 min (ciclo da v5.11)
select pg_temp.ok(pg_temp.aciona('ORD-20261216-T3000000'), 'T3: ordem acionada, /fire sem resultado');
update pts_hml.acionamentos_central set em = em - interval '3 minutes' where id = pg_temp.ultimo_ac('ORD-20261216-T3000000');
select pts_hml._central_ciclo_v511();
select pg_temp.ok(pg_temp.sem_redisparo('ORD-20261216-T3000000') and (select status_http is null and resultado = 'falhou' from pts_hml.acionamentos_central where id = pg_temp.ultimo_ac('ORD-20261216-T3000000')),
  'T3: sem resultado em 2 min → impedida pelo ciclo, sem nova tentativa');
select pts_hml._central_ciclo_v511();
select pg_temp.ok((select count(*) = 1 from pts_hml.acionamentos_central where ordem = pg_temp.id('ORD-20261216-T3000000')), 'T3: o 2º ciclo também não redispara');

-- o que NÃO muda
select pg_temp.ok(pg_temp.aciona('ORD-20261216-T3503000') and pg_temp.res('ORD-20261216-T3503000', 503) ? 'nova_tentativa_em'
  and pg_temp.est('ORD-20261216-T3503000') = 'pendente', 'T3: recusa comprovada 503 → nova tentativa limitada da v5.11 (segura: nada foi aceito)');
update pts_hml.ordens set estado = 'cancelada', reacionar = false where ordem_id = 'ORD-20261216-T3503000';
select pg_temp.ok(pg_temp.aciona('ORD-20261216-T3200000') and pg_temp.res('ORD-20261216-T3200000', 200) @> '{"aceito":true}', 'T3: 2xx → aceito (v5.11)');
select pg_temp.ok(pg_temp.fase('ORD-20261216-T3200000', 'recebida')->>'status' = '201' and pg_temp.fechar('ORD-20261216-T3200000'), 'T3: a sessão segue normal');
select pg_temp.ok(pg_temp.aciona('ORD-20261216-T3SES000') and pg_temp.fase('ORD-20261216-T3SES000', 'recebida')->>'status' = '201'
  and pg_temp.res('ORD-20261216-T3SES000', 504) @> '{"aceito":true}', 'T3: 504 depois de a sessão já ter chegado → aceito (v5.11), sem impedimento');
select pg_temp.ok(pg_temp.fechar('ORD-20261216-T3SES000'), 'T3: sessão conclui');
-- fila A1 continua com a v5.12
insert into pts_hml.acionamentos_central (ordem, agente, resultado, status_http, em, tentativa) values (pg_temp.id('ORD-20261216-T3200000'), 'dev1-claude', 'aceito', 200, now(), 9);
select pg_temp.ok((pg_temp.barrar('ORD-20261216-T3F50400')->>'fila')::boolean, 'T3: ordem da fila');
select pg_temp.passar(11);
select pg_temp.ok(jsonb_array_length(pg_temp.varrer()->'disparar') = 1 and pg_temp.resultado('ORD-20261216-T3F50400', '{"status_http":504}') @> '{"fila":"sem_retorno","estorno":false}',
  'T3: disparo da fila com 504 continua decidido pela v5.12 (A-01)');

-- volta: a v5.12 recusa antes da v5.14; ordem certa v5.14 → v5.13 → v5.12
\set ON_ERROR_STOP 0
\ir ../../procedimentos/od016_v5_12_volta.sql
\set ON_ERROR_STOP 1
select pg_temp.ok(to_regprocedure('public.pts_central_v512(text,jsonb)') is not null, 'volta: a da v5.12 RECUSA com a v5.14 aplicada (nada muda)');
\ir ../../procedimentos/od016_v5_14_volta.sql
select pg_temp.ok(to_regprocedure('pts_hml._central_resultado_v512(bigint,integer,text)') is null
  and position('fila_intervalo' in (select prosrc from pg_proc where oid = 'pts_hml._central_resultado(bigint,integer,text)'::regprocedure)) > 0, 'volta v5.14: _central_resultado da v5.12 de volta');
select pg_temp.ok(pg_temp.aciona('ORD-20261216-T3V50400') and pg_temp.res('ORD-20261216-T3V50400', 504) ? 'nova_tentativa_em', 'volta v5.14: fora da fila, 504 volta à nova tentativa da v5.11');
update pts_hml.ordens set estado = 'cancelada', reacionar = false where ordem_id = 'ORD-20261216-T3V50400';
\ir ../../procedimentos/od016_v5_13_volta.sql
\ir ../../procedimentos/od016_v5_12_volta.sql
select pg_temp.ok(to_regprocedure('public.pts_central_v512(text,jsonb)') is null and to_regprocedure('pts_hml._recusa_comprovada(integer)') is null
  and to_regprocedure('pts_hml.registrar_maestro(text,text,integer,text,text,text,text,text,jsonb)') is null, 'volta v5.13 e v5.12 em seguida');
select pg_temp.ok((select count(*) > 0 from pts_hml.acionamentos_central where estorno is null and resultado = 'falhou' and status_http = 504)
  and exists (select 1 from pts_hml.alertas where chave like 't3_sem_retorno:%'), 'volta: nada apagado (acionamentos, alertas)');
\echo FIM_T3_OK

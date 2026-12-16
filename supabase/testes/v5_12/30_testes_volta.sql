-- Volta da v5.13 e da v5.12 (P-3: sem drop, sem perda de pendência) e reaplicação. Roda depois de 10 e 20, no mesmo banco.
\ir 01_ajudantes.sql
-- a ordem M (parada pelo erro da varredura no 10_testes_a1) recebe a decisão do Renato: cancelar (para isolar a Q nesta prova)
select pts_hml._fase(id, para, 'cancelada', 'Renato decide: cancelar a ordem parada pela fila (teste)', null, 'renato') from pts_hml.ordens where ordem_id = 'ORD-20261216-A1MMMMMM' and estado = 'pendente';
select public.pts_central_janela('encerrar', '{"motivo":"teste"}');
select pg_temp.passar(30);
select pg_temp.ok(pg_temp.abrir(6)->>'status' = '201', 'janela para a volta (teto 6)');
-- R em voo (disparando) e Q pendente na fila
select pg_temp.ok(pg_temp.aciona_conclui('ORD-20261216-V0AAAAAA'), 'V0 aciona e conclui');
select pg_temp.ok((pg_temp.barrar('ORD-20261216-V0RRRRRR')->>'fila')::boolean, 'R barrada → fila');
select pg_temp.passar(11);
select pg_temp.ok(jsonb_array_length(pg_temp.varrer()->'disparar') = 1 and pg_temp.fila('ORD-20261216-V0RRRRRR') = 'disparando', 'R disparando (em voo)');
create temp table antes as select (select count(*) from pts_hml.fila_intervalo) as nf, (select count(*) from pts_hml.eventos_maestro) as nm;

-- 1) a volta da v5.12 RECUSA com disparo em voo (e não muda nada)
\set ON_ERROR_STOP 0
\ir ../../procedimentos/od016_v5_12_volta.sql
\set ON_ERROR_STOP 1
select pg_temp.ok(to_regprocedure('public.pts_central_v512(text,jsonb)') is not null and pg_temp.fila('ORD-20261216-V0RRRRRR') = 'disparando', 'volta v5.12: recusada com disparo em voo, nada mudou');
select pg_temp.ok(pg_temp.concluir('ORD-20261216-V0RRRRRR') and pg_temp.fila('ORD-20261216-V0RRRRRR') = 'disparada', 'R: resultado do /fire e sessão concluída');
insert into pts_hml.acionamentos_central (ordem, agente, resultado, status_http, em, tentativa) values (pg_temp.id('ORD-20261216-V0AAAAAA'), 'dev1-claude', 'aceito', 200, now(), 9);
select pg_temp.ok((pg_temp.barrar('ORD-20261216-V0QQQQQQ')->>'fila')::boolean, 'Q barrada → fila (pendente na hora da volta)');
create temp table q as select liberada_em from pts_hml.fila_intervalo where ordem = 'ORD-20261216-V0QQQQQQ';

-- 2) volta da v5.13 e da v5.12
\ir ../../procedimentos/od016_v5_13_volta.sql
\ir ../../procedimentos/od016_v5_12_volta.sql
select pg_temp.ok(to_regprocedure('public.pts_central_v512(text,jsonb)') is null and to_regprocedure('pts_hml._central_resultado_v511(bigint,integer,text)') is null
  and position('v512' in (select prosrc from pg_proc where oid = 'public.pts_central(text,jsonb)'::regprocedure)) = 0
  and position('v512' in (select prosrc from pg_proc where oid = 'public.pts_central_v57(text,jsonb)'::regprocedure)) = 0
  and position('fila_intervalo' in (select prosrc from pg_proc where oid = 'pts_hml._central_resultado(bigint,integer,text)'::regprocedure)) = 0, 'volta v5.12: cascas e _central_resultado da v5.11 de volta');
select pg_temp.ok(to_regclass('pts_hml.fila_intervalo') is not null and (select count(*) from pts_hml.fila_intervalo) = (select nf + 1 from antes), 'P-3: a fila NÃO foi apagada (todas as linhas ficam)');
select pg_temp.ok(pg_temp.fila('ORD-20261216-V0QQQQQQ') = 'devolvida' and pg_temp.est('ORD-20261216-V0QQQQQQ') = 'pendente'
  and (select reacionar and proxima_em = (select liberada_em from q) and aviso_espera like 'intervalo:%' from pts_hml.ordens where ordem_id = 'ORD-20261216-V0QQQQQQ'), 'P-3: Q devolvida à espera da v5.11 (pendente, reacionar, proxima_em = liberação)');
select pg_temp.passar(11);
select pg_temp.ok(exists (select 1 from jsonb_array_elements(public.pts_central_v57('reacionar_lista', '{}')) x where x->>'ordem_id' = 'ORD-20261216-V0QQQQQQ'), 'P-3: sem perda — a v5.11 lista Q quando o intervalo vence');
select pg_temp.ok(pg_temp.acionar('ORD-20261216-V0QQQQQQ')->>'acionar' = 'true', 'P-3: sem perda — a v5.11 aciona Q, sem nova assinatura');
select pg_temp.ok(pg_temp.concluir('ORD-20261216-V0QQQQQQ'), 'Q concluída');
select pg_temp.ok(to_regprocedure('pts_hml.registrar_maestro(text,text,integer,text,text,text,text,text,jsonb)') is null and to_regprocedure('pts_hml.maestro_ancorar(text)') is null, 'volta v5.13: porta de escrita removida');
select pg_temp.ok((select count(*) from pts_hml.eventos_maestro) = (select nm from antes) and (pts_hml.maestro_conferir('TSK-20261213-DEV102') ? 'integra'), 'volta v5.13: registro e conferência ficam (sem perda)');
select pg_temp.ok(has_function_privilege('service_role', 'public.pts_central(text,jsonb)', 'execute') and not has_function_privilege('authenticated', 'public.pts_central(text,jsonb)', 'execute'), 'volta: permissões originais');
select pg_temp.ok(public.pts_central_v57('conferir_fases', '{"codigo":"ORD-20261216-V0RRRRRR"}')->>'integra' = 'true', 'volta: ordem conduzida pela fila continua íntegra na conferência da v5.7');

-- 3) reaplicação (idempotente) sobre os dados existentes
\ir ../../pts_hml_v5_12_fila_intervalo.sql
\ir ../../pts_hml_v5_13_registro_maestro.sql
select pg_temp.ok(to_regprocedure('public.pts_central_v512(text,jsonb)') is not null and to_regprocedure('pts_hml.registrar_maestro(text,text,integer,text,text,text,text,text,jsonb)') is not null
  and pg_temp.fila('ORD-20261216-V0QQQQQQ') = 'devolvida', 'reaplicação da v5.12 e v5.13 depois da volta (dados preservados)');
insert into pts_hml.acionamentos_central (ordem, agente, resultado, status_http, em, tentativa) values (pg_temp.id('ORD-20261216-V0AAAAAA'), 'dev1-claude', 'aceito', 200, now(), 9);
select pg_temp.ok((pg_temp.barrar('ORD-20261216-V0SSSSSS')->>'fila')::boolean, 'depois da reaplicação a fila volta a funcionar');
\echo FIM_VOLTA_OK

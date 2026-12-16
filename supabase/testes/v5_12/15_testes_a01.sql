-- A-01 / A-02 / A-03 (nota 151 do D3, ORD-20261216-RYEKW9NL) sobre a v5.12. Roda depois do 10_testes_a1, no mesmo banco.
-- A-01: só a RECUSA COMPROVADA (4xx exceto 408; 503; 529) estorna. 408/500/502/504 (e outros) são retorno AMBÍGUO: sem estorno,
--       sem redisparo, impedimento + alerta (como o sem retorno). Duplicidade e teto conferidos.
-- A-02: falha com status AMBÍGUO por fora da fila (nova tentativa da v5.11) passa a contar no teto; recusa comprovada não.
-- A-03: TRUNCATE na fila é recusado.
\ir 01_ajudantes.sql
create or replace function pg_temp.disparo_fila(cod text) returns int language plpgsql as $$
declare r jsonb;
begin   -- um acionamento recente (de outra ordem) barra pelo intervalo → fila → vence → varredura reivindica
  insert into pts_hml.acionamentos_central (ordem, agente, resultado, status_http, em, tentativa) values (pg_temp.id('ORD-20261216-A1EEEEEE'), 'dev1-claude', 'aceito', 200, now(), 9);
  r := pg_temp.barrar(cod);
  if coalesce((r->>'fila')::boolean, false) is not true then raise exception 'FALHOU: % não entrou na fila: %', cod, r; end if;
  perform pg_temp.passar(11);
  return jsonb_array_length(pg_temp.varrer()->'disparar');
end $$;
create or replace function pg_temp.nova_janela(teto int) returns void language plpgsql as $$
begin
  perform public.pts_central_janela('encerrar', '{"motivo":"teste A-01"}');
  perform pg_temp.passar(30);
  if pg_temp.abrir(teto)->>'status' <> '201' then raise exception 'FALHOU: janela não abriu'; end if;
end $$;
-- uma prova de retorno AMBÍGUO pela fila: devolve o que aconteceu
create or replace function pg_temp.ambiguo(cod text, st int) returns boolean language plpgsql as $$
declare c0 int; r jsonb; ac bigint;
begin
  if pg_temp.disparo_fila(cod) <> 1 then raise exception 'FALHOU: % não disparou', cod; end if;
  c0 := pg_temp.consumo(); ac := pg_temp.ultimo_ac(cod);
  r := pg_temp.resultado(cod, jsonb_build_object('status_http', st, 'resposta', 'gateway ' || st));
  return r @> '{"fila":"sem_retorno","estorno":false}' and (r->>'status_http')::int = st
     and pg_temp.fila(cod) = 'sem_retorno' and pg_temp.est(cod) = 'impedida'
     and (select estorno is null and resultado = 'falhou' and status_http = st and resposta like 'retorno ambíguo do canal (' || st || ')%' from pts_hml.acionamentos_central where id = ac)
     and pg_temp.consumo() = c0                                                   -- não estornou (o teto reservado continua consumido)
     and exists (select 1 from pts_hml.alertas where chave = 'fila_sem_retorno:' || ac)
     and jsonb_array_length(pg_temp.varrer()->'disparar') = 0                     -- sem redisparo
     and not exists (select 1 from jsonb_array_elements(public.pts_central_v57('reacionar_lista', '{}')) x where x->>'ordem_id' = cod)
     and (select count(*) = 1 from pts_hml.acionamentos_central where ordem = pg_temp.id(cod))
     and not exists (select 1 from pts_hml.central_travas);
end $$;
create or replace function pg_temp.recusa(cod text, st int) returns boolean language plpgsql as $$
declare c0 int; r jsonb; ac bigint;
begin
  if pg_temp.disparo_fila(cod) <> 1 then raise exception 'FALHOU: % não disparou', cod; end if;
  c0 := pg_temp.consumo(); ac := pg_temp.ultimo_ac(cod);
  r := pg_temp.resultado(cod, jsonb_build_object('status_http', st, 'resposta', 'recusado ' || st));
  return r @> '{"fila":"falha_envio","estorno":true}' and pg_temp.fila(cod) = 'falha_envio'
     and (select estorno = 'recusa HTTP ' || st || ' (fila A1)' and status_http = st from pts_hml.acionamentos_central where id = ac)
     and pg_temp.consumo() = c0 - 1;                                              -- estornado na mesma transação
end $$;

-- ============ A-01: retorno ambíguo (500, 502, 504, 408) → sem estorno, sem redisparo, impedimento + alerta
select pg_temp.ok(pts_hml._recusa_comprovada(400) and pts_hml._recusa_comprovada(404) and pts_hml._recusa_comprovada(429) and pts_hml._recusa_comprovada(499)
  and pts_hml._recusa_comprovada(503) and pts_hml._recusa_comprovada(529), 'A-01: recusa comprovada = 4xx (exceto 408), 503, 529');
select pg_temp.ok(not pts_hml._recusa_comprovada(408) and not pts_hml._recusa_comprovada(500) and not pts_hml._recusa_comprovada(502) and not pts_hml._recusa_comprovada(504)
  and not pts_hml._recusa_comprovada(501) and not pts_hml._recusa_comprovada(599) and not pts_hml._recusa_comprovada(0) and not pts_hml._recusa_comprovada(null)
  and not pts_hml._recusa_comprovada(302) and not pts_hml._recusa_comprovada(200), 'A-01: 408/500/501/502/504/599/0/nulo/3xx/2xx NÃO são recusa comprovada');
select pg_temp.nova_janela(12);
select pg_temp.ok(pg_temp.ambiguo('ORD-20261216-AB500000', 500), 'A-01: 500 → sem_retorno, SEM estorno, sem redisparo, impedida + alerta, trava solta');
select pg_temp.ok(pg_temp.ambiguo('ORD-20261216-AB502000', 502), 'A-01: 502 → sem_retorno, SEM estorno, sem redisparo, impedida + alerta, trava solta');
select pg_temp.ok(pg_temp.ambiguo('ORD-20261216-AB504000', 504), 'A-01: 504 → sem_retorno, SEM estorno, sem redisparo, impedida + alerta, trava solta');
select pg_temp.ok(pg_temp.ambiguo('ORD-20261216-AB408000', 408), 'A-01: 408 → sem_retorno, SEM estorno, sem redisparo, impedida + alerta, trava solta');
select pg_temp.ok((select count(*) = 4 from pts_hml.ordem_atividade a join pts_hml.ordens o on o.id = a.ordem
  where o.ordem_id in ('ORD-20261216-AB500000','ORD-20261216-AB502000','ORD-20261216-AB504000','ORD-20261216-AB408000') and a.fase = 'impedimento' and a.detalhe like '%retorno ambíguo%'),
  'A-01: impedimento registrado nas 4 ordens, com o status ambíguo');
select pg_temp.ok(pg_temp.consumo() = 8, 'A-01: consumo 8 = 4 acionamentos de apoio + 4 ambíguos (nenhum estornado)');
select pts_hml._central_ciclo_v511();
select pg_temp.ok(jsonb_array_length(pg_temp.varrer()->'disparar') = 0 and (select count(*) = 1 from pts_hml.acionamentos_central where ordem = pg_temp.id('ORD-20261216-AB504000')),
  'A-01: nem o ciclo nem a varredura redisparam o 504 (1 acionamento só)');

-- ============ A-01: recusa comprovada (404, 429, 503, 529) → estorno transacional
select pg_temp.nova_janela(12);
select pg_temp.ok(pg_temp.recusa('ORD-20261216-AB404000', 404), 'A-01: 404 → falha_envio com estorno');
update pts_hml.ordens set estado = 'cancelada', reacionar = false where ordem_id = 'ORD-20261216-AB404000' and estado = 'pendente';
select pg_temp.ok(pg_temp.recusa('ORD-20261216-AB429000', 429), 'A-01: 429 → falha_envio com estorno');
update pts_hml.ordens set estado = 'cancelada', reacionar = false where ordem_id = 'ORD-20261216-AB429000' and estado = 'pendente';
select pg_temp.ok(pg_temp.recusa('ORD-20261216-AB503000', 503), 'A-01: 503 → falha_envio com estorno');
update pts_hml.ordens set estado = 'cancelada', reacionar = false where ordem_id = 'ORD-20261216-AB503000' and estado = 'pendente';
select pg_temp.ok(pg_temp.recusa('ORD-20261216-AB529000', 529), 'A-01: 529 → falha_envio com estorno');
update pts_hml.ordens set estado = 'cancelada', reacionar = false where ordem_id = 'ORD-20261216-AB529000' and estado = 'pendente';
select pg_temp.ok(pg_temp.consumo() = 4, 'A-01: consumo 4 = só os acionamentos de apoio (as 4 recusas estornadas)');

-- ============ A-01 duplicidade e teto: o 504 consome o teto e nada é redisparado
select pg_temp.nova_janela(3);
select pg_temp.ok(pg_temp.aciona_conclui('ORD-20261216-AT000001'), 'teto: 1º acionamento (consumo 1)');
select pg_temp.ok((pg_temp.barrar('ORD-20261216-AT000002')->>'fila')::boolean, 'teto: 2ª ordem barrada → fila');
select pg_temp.passar(11);
select pg_temp.ok(jsonb_array_length(pg_temp.varrer()->'disparar') = 1, 'teto: 2ª ordem disparando (consumo 2)');
select pg_temp.ok(pg_temp.resultado('ORD-20261216-AT000002', '{"status_http":504,"resposta":"Gateway Timeout"}') @> '{"fila":"sem_retorno","estorno":false}', 'teto: 504 → sem_retorno');
select pg_temp.ok(pg_temp.consumo() = 2, 'teto: o 504 continua consumido (consumo 2)');
select pg_temp.passar(11);
select pg_temp.ok(pg_temp.aciona_conclui('ORD-20261216-AT000003'), 'teto: 3ª ordem aciona (consumo 3 = teto)');
select pg_temp.passar(11);
create temp table at4 as select pg_temp.barrar('ORD-20261216-AT000004') as r;   -- efeito antes da conferência (ordem de avaliação)
select pg_temp.ok((select r->>'acionar' = 'false' and r->>'motivo' = 'teto' from at4) and pg_temp.est('ORD-20261216-AT000004') = 'impedida'
  and exists (select 1 from pts_hml.ordem_atividade where ordem = pg_temp.id('ORD-20261216-AT000004') and fase = 'impedimento' and detalhe like '%teto%'),
  'teto: a 4ª ordem é impedida por TETO (com estorno do 504 ela passaria — sessão fora do teto)');
select pg_temp.ok((select count(*) from pts_hml.acionamentos_central a join pts_hml.ordens o on o.id = a.ordem where o.ordem_id like 'ORD-20261216-AT%') = 3,
  'duplicidade: 3 acionamentos para 3 ordens, nenhum repetido');

-- ============ A-02: falha com status por FORA da fila (nova tentativa da v5.11) — ambígua conta, recusa comprovada não
select pg_temp.nova_janela(12);
select pg_temp.ok(pg_temp.emitir('ORD-20261216-AD500000')->>'status' = '201' and pg_temp.acionar('ORD-20261216-AD500000')->>'acionar' = 'true', 'A-02: ordem acionada pela v5.11 (fora da fila)');
select pg_temp.ok(public.pts_central('acionamento_resultado', jsonb_build_object('acionamento', pg_temp.ultimo_ac('ORD-20261216-AD500000'), 'status_http', 500, 'resposta', 'erro')) ? 'nova_tentativa_em',
  'A-02: 500 por fora da fila segue a nova tentativa da v5.11 (T3 sem a v5.14)');
select pg_temp.ok(pg_temp.consumo() = 1, 'A-02: o 500 ambíguo CONTA no teto (antes não contava)');
update pts_hml.ordens set estado = 'cancelada', reacionar = false where ordem_id = 'ORD-20261216-AD500000';
select pg_temp.passar(11);
select pg_temp.ok(pg_temp.emitir('ORD-20261216-AD503000')->>'status' = '201' and pg_temp.acionar('ORD-20261216-AD503000')->>'acionar' = 'true', 'A-02: 2ª ordem acionada pela v5.11');
select pg_temp.ok(public.pts_central('acionamento_resultado', jsonb_build_object('acionamento', pg_temp.ultimo_ac('ORD-20261216-AD503000'), 'status_http', 503, 'resposta', 'indisponível')) ? 'nova_tentativa_em',
  'A-02: 503 por fora da fila → nova tentativa da v5.11');
select pg_temp.ok(pg_temp.consumo() = 1, 'A-02: a recusa comprovada 503 NÃO conta no teto');
update pts_hml.ordens set estado = 'cancelada', reacionar = false where ordem_id = 'ORD-20261216-AD503000';

-- ============ A-03: TRUNCATE recusado na fila
do $$ begin
  begin truncate pts_hml.fila_intervalo; raise exception 'truncou';
  exception when raise_exception then if sqlerrm like '%TRUNCATE recusado%' then raise notice 'ok - A-03: TRUNCATE na fila recusado (gatilho de instrução)'; else raise; end if; end;
end $$;
select pg_temp.ok((select count(*) > 0 from pts_hml.fila_intervalo), 'A-03: a fila continua com as linhas');
select pg_temp.ok(not has_function_privilege('anon', 'pts_hml._recusa_comprovada(int)', 'execute') and not has_function_privilege('authenticated', 'pts_hml._recusa_comprovada(int)', 'execute'),
  'permissões: _recusa_comprovada fechada');
\echo FIM_A01_OK

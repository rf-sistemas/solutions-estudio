-- Testes da janela personalizada (TSK-20261217-G1EB1T). Só em Postgres DESCARTÁVEL (montado por rodar.sh). Nunca no banco real.
-- Cada caso grava uma linha em resultado(caso, ok, detalhe); o rodar.sh falha se algum ok = false.
\set ON_ERROR_STOP 1
set client_min_messages = warning;
create temp table resultado (n serial, caso text, ok boolean, detalhe text);
create or replace function pg_temp.ok(c text, cond boolean, d text default null) returns void language sql as
  $$ insert into resultado (caso, ok, detalhe) values (c, coalesce(cond, false), d) $$;

-- canais = valores do ar em 17/12/2026 (D1 12/10 min; D2 12/10; D3 6/30, todos rotina por API e desligados)
update pts_hml.canais set tipo = 'claude_code_api', ativo = false, limite_dia = 12, intervalo_min = 10 where agente in ('dev1-claude','desenvolvedor-2');
update pts_hml.canais set tipo = 'claude_code_api', ativo = false, limite_dia = 6, intervalo_min = 30 where agente = 'desenvolvedor-3';

create or replace function pg_temp.ordem(p_para text, p_tarefa text default 'TSK-20261213-DEV102') returns bigint language sql as $$
  insert into pts_hml.ordens (ordem_id, codigo, para, tarefa, tipo, texto, origem, humano, selo, ord, assinatura, emissor_ord, classe, expira_em)
  values ('ORD-20261217-' || upper(substr(md5(random()::text), 1, 8)), 'C-' || md5(random()::text), p_para, p_tarefa, 'executar', 'teste', 'painel', 'renato.couto', '-',
          '{}'::jsonb, '{}'::jsonb, 'renato.couto', 'hml_baixo_risco', now() + interval '6 hours') returning id $$;
-- histórico: acionamentos antigos gravados sem passar pelo gatilho (como os 7 do D1 e os 4 do D3 em 17/12)
create or replace function pg_temp.historico(p_agente text, p_n int, p_ha interval) returns void language plpgsql as $$
begin
  set local session_replication_role = replica;   -- só para semear o passado; cada caso que usa vem em transação própria
  insert into pts_hml.acionamentos_central (ordem, agente, resultado, em) select pg_temp.ordem(p_agente), p_agente, 'aceito', now() - p_ha + (g || ' minutes')::interval from generate_series(1, p_n) g;
end $$;
create or replace function pg_temp.abrir(p_ag jsonb, p_t24 jsonb, p_esc jsonb default null, p_horas numeric default 6, p_v text default 'JANELA/2') returns jsonb language sql as $$
  select public.pts_central_janela('abrir', jsonb_build_object('versao', p_v, 'ord', jsonb_build_object('ordem_id', 'ORD-20261217-' || upper(substr(md5(random()::text),1,8))),
    'assinatura', '{}'::jsonb, 'humano', 'renato.couto', 'agentes', p_ag, 'teto24', p_t24, 'escopo', p_esc, 'fim', now() + make_interval(secs => p_horas * 3600))) $$;
create or replace function pg_temp.acionar(p_ordem bigint) returns text language plpgsql as $$
begin
  insert into pts_hml.acionamentos_central (ordem, agente) values (p_ordem, (select para from pts_hml.ordens where id = p_ordem));
  return 'ok';
exception when others then return 'recusado: ' || sqlerrm;
end $$;
create or replace function pg_temp.fechar() returns void language sql as $$ select public.pts_central_janela('encerrar', '{}'::jsonb) $$;

-- J2-01 cenário da Joana: D1 com 7 usados nas últimas 24 h + pede 2 a mais sob teto 12 → abre; aciona 2; o 3º é recusado (quantidade da janela)
select pg_temp.historico('dev1-claude', 7, interval '10 hours');
do $$ declare r jsonb := pg_temp.abrir('{"dev1-claude":2}', '{"dev1-claude":12}', '["TSK-20261213-DEV102"]'); s jsonb; o bigint := pg_temp.ordem('dev1-claude'); a text; b text; c text;
begin
  perform pg_temp.ok('J2-01a abre com 7 usados e pedido 2 (saldo 5)', (r->>'status')::int = 201, r::text);
  s := r->'saldos'->'dev1-claude';
  perform pg_temp.ok('J2-01b saldo real: usados_24h 7, teto 12, saldo_24h 5, saldo da janela 2, saldo efetivo 2',
    (s->>'usados_24h')::int = 7 and (s->>'teto_24h')::int = 12 and (s->>'saldo_24h')::int = 5 and (s->>'saldo_janela')::int = 2 and (s->>'saldo')::int = 2, s::text);
  a := pg_temp.acionar(o); b := pg_temp.acionar(pg_temp.ordem('dev1-claude')); c := pg_temp.acionar(pg_temp.ordem('dev1-claude'));
  perform pg_temp.ok('J2-01c 8º e 9º acionamentos entram; o 10º é recusado pela quantidade da janela', a = 'ok' and b = 'ok' and c like 'recusado:%(janela)%', a || ' / ' || b || ' / ' || c);
  perform pg_temp.ok('J2-01d limite_dia do canal NÃO mudou ao abrir (continua 12)', (select limite_dia from pts_hml.canais where agente = 'dev1-claude') = 12, null);
  perform pg_temp.fechar();
end $$;

-- J2-02 reabrir não zera: com 9 usados, a janela nova só pode pedir até 3
do $$ declare r jsonb := pg_temp.abrir('{"dev1-claude":4}', '{"dev1-claude":12}'); r2 jsonb;
begin
  perform pg_temp.ok('J2-02a reabrir com pedido 4 e saldo 3 → recusa "saldo insuficiente" (contador das 24 h não zera)', (r->>'status')::int = 409 and r->>'erro' like 'saldo insuficiente%usados 9 de 12%', r::text);
  r2 := pg_temp.abrir('{"dev1-claude":3}', '{"dev1-claude":12}');
  perform pg_temp.ok('J2-02b pedido 3 (= saldo) abre', (r2->>'status')::int = 201, r2::text);
  perform pg_temp.fechar();
end $$;

-- J2-03 autorização insuficiente: pedido acima do saldo e acima do máximo por janela
do $$ declare r jsonb := pg_temp.abrir('{"dev1-claude":13}', '{"dev1-claude":12}'); r2 jsonb := pg_temp.abrir('{"dev1-claude":6}', '{"dev1-claude":12}');
begin
  perform pg_temp.ok('J2-03a quantidade 13 > máximo por janela (12) → 422', (r->>'status')::int = 422, r::text);
  perform pg_temp.ok('J2-03b quantidade 6 com saldo 3 → 409 saldo insuficiente', (r2->>'status')::int = 409 and r2->>'erro' like 'saldo insuficiente%', r2::text);
end $$;

-- J2-04 política mudou depois da assinatura (teto24 assinado ≠ vigente)
do $$ declare r jsonb := pg_temp.abrir('{"dev1-claude":1}', '{"dev1-claude":20}');
begin perform pg_temp.ok('J2-04 teto24 assinado 20 ≠ vigente 12 → 409 "assine de novo"', (r->>'status')::int = 409 and r->>'erro' like '%mudou depois da assinatura%', r::text); end $$;

-- J2-05 validade: fim no passado; janela acima de 24 h; JANELA/1 acima de 12 h
do $$ declare r1 jsonb := pg_temp.abrir('{"dev1-claude":1}', '{"dev1-claude":12}', null, -0.1); r2 jsonb := pg_temp.abrir('{"dev1-claude":1}', '{"dev1-claude":12}', null, 25);
  r3 jsonb := pg_temp.abrir('{"dev1-claude":1}', null, null, 13, 'JANELA/1'); r4 jsonb := pg_temp.abrir('{"dev1-claude":1}', '{"dev1-claude":12}', null, 24);
begin
  perform pg_temp.ok('J2-05a validade expirada → 409', (r1->>'status')::int = 409 and r1->>'erro' like 'validade expirada%', r1::text);
  perform pg_temp.ok('J2-05b 25 h → 422 (máximo 24 h)', (r2->>'status')::int = 422, r2::text);
  perform pg_temp.ok('J2-05c JANELA/1 com 13 h → 422 (legado continua 12 h)', (r3->>'status')::int = 422, r3::text);
  perform pg_temp.ok('J2-05d 24 h em qualquer horário → abre', (r4->>'status')::int = 201, r4::text);
  perform pg_temp.fechar();
end $$;

-- J2-06 D3 bloqueado: não abre, e nem uma janela antiga (JANELA/1, gravada direto) deixa acionar o D3
do $$ declare r jsonb := pg_temp.abrir('{"desenvolvedor-3":1}', '{"desenvolvedor-3":6}'); a text;
begin
  perform pg_temp.ok('J2-06a abrir com D3 → 403 agente bloqueado', (r->>'status')::int = 403 and r->>'erro' like 'agente bloqueado: desenvolvedor-3%', r::text);
  insert into pts_hml.janelas (ordem_id, ord, assinatura, humano, agentes, anterior, fim) values ('ORD-20261217-LEGADO01', '{}', '{}', 'renato.couto', '{"desenvolvedor-3":2}', '{}', now() + interval '1 hour');
  update pts_hml.canais set ativo = true where agente = 'desenvolvedor-3';
  a := pg_temp.acionar(pg_temp.ordem('desenvolvedor-3'));
  perform pg_temp.ok('J2-06b janela legada que liste o D3 → o gatilho recusa (bloqueado)', a like 'recusado:%(bloqueado)%', a);
  perform pg_temp.ok('J2-06c o ciclo fecha a janela que tem agente bloqueado', (public.pts_central_janela('ciclo', '{}')->'fechadas'->0->>'motivo') like 'agente bloqueado%', null);
  perform pg_temp.ok('J2-06d canal do D3 volta a desligado', not (select ativo from pts_hml.canais where agente = 'desenvolvedor-3'), null);
end $$;

-- J2-07 D2 bloqueado (Maestro/D2) também
do $$ declare r jsonb := pg_temp.abrir('{"dev1-claude":1,"desenvolvedor-2":1}', '{"dev1-claude":12,"desenvolvedor-2":12}');
begin perform pg_temp.ok('J2-07 janela com D1+D2 → 403 (D2 bloqueado), nada abre', (r->>'status')::int = 403 and r->>'erro' like '%desenvolvedor-2%'
  and not exists (select 1 from pts_hml.janelas where encerrada_em is null), r::text); end $$;

-- J2-08 agente não autorizado na janela: janela só do D1; ordem para o D2 não aciona
do $$ declare r jsonb := pg_temp.abrir('{"dev1-claude":1}', '{"dev1-claude":12}'); a text;
begin
  update pts_hml.config set valor = jsonb_set(valor, '{desenvolvedor-2,bloqueado}', 'false') where chave = 'central_politica';
  a := pg_temp.acionar(pg_temp.ordem('desenvolvedor-2'));
  perform pg_temp.ok('J2-08 D2 fora da janela (mesmo desbloqueado) → recusado (sem_janela)', a like 'recusado:%(sem_janela)%', a);
  update pts_hml.config set valor = jsonb_set(valor, '{desenvolvedor-2,bloqueado}', 'true') where chave = 'central_politica';
  perform pg_temp.fechar();
end $$;

-- J2-09 orçamento zero com custo > 0 → não abre; orçamento suficiente → abre só o que cabe
do $$ declare r jsonb; r2 jsonb;
begin
  update pts_hml.config set valor = jsonb_set(jsonb_set(valor, '{dev1-claude,custo_brl_acionamento}', '5'), '{dev1-claude,orcamento_brl_24h}', '0') where chave = 'central_politica';
  r := pg_temp.abrir('{"dev1-claude":1}', '{"dev1-claude":12}');
  perform pg_temp.ok('J2-09a orçamento zero (custo R$ 5) → 409 orçamento insuficiente', (r->>'status')::int = 409 and r->>'erro' like 'orçamento insuficiente%', r::text);
  update pts_hml.config set valor = jsonb_set(valor, '{dev1-claude,orcamento_brl_24h}', '55') where chave = 'central_politica';   -- 9 usados × 5 = 45; cabem 2
  r := pg_temp.abrir('{"dev1-claude":3}', '{"dev1-claude":12}'); r2 := pg_temp.abrir('{"dev1-claude":2}', '{"dev1-claude":12}');
  perform pg_temp.ok('J2-09b orçamento R$ 55 com R$ 45 gastos: pedido 3 recusado, pedido 2 abre', (r->>'status')::int = 409 and (r2->>'status')::int = 201, r::text || ' / ' || r2::text);
  perform pg_temp.fechar();
  update pts_hml.config set valor = jsonb_set(jsonb_set(valor, '{dev1-claude,custo_brl_acionamento}', '0'), '{dev1-claude,orcamento_brl_24h}', '0') where chave = 'central_politica';
end $$;

-- J2-10 política ausente ou inválida = não verificável → não abre e não aciona
do $$ declare r jsonb; pol jsonb := (select valor from pts_hml.config where chave = 'central_politica');
begin
  update pts_hml.config set valor = valor - 'dev1-claude' where chave = 'central_politica';
  r := pg_temp.abrir('{"dev1-claude":1}', '{"dev1-claude":12}');
  perform pg_temp.ok('J2-10a sem política → 403 não verificável', (r->>'status')::int = 403 and r->>'erro' like '%não verificável%', r::text);
  update pts_hml.config set valor = jsonb_set(pol, '{dev1-claude,teto_24h}', '0') where chave = 'central_politica';
  r := pg_temp.abrir('{"dev1-claude":1}', '{"dev1-claude":0}');
  perform pg_temp.ok('J2-10b teto 0 (fora de 1..24, "ilimitado" impossível) → 403', (r->>'status')::int = 403, r::text);
  update pts_hml.config set valor = jsonb_set(pol, '{dev1-claude,teto_24h}', '100') where chave = 'central_politica';
  r := pg_temp.abrir('{"dev1-claude":1}', '{"dev1-claude":100}');
  perform pg_temp.ok('J2-10c teto 100 (acima do limite duro 24) → 403', (r->>'status')::int = 403, r::text);
  update pts_hml.config set valor = pol where chave = 'central_politica';
end $$;

-- J2-11 escopo: só tarefa assinada aciona
do $$ declare r jsonb := pg_temp.abrir('{"dev1-claude":2}', '{"dev1-claude":12}', '["TSK-20261217-G1EB1T"]'); a text; v jsonb; o bigint := pg_temp.ordem('dev1-claude');
begin
  a := pg_temp.acionar(o);
  perform pg_temp.ok('J2-11a ordem da DEV102 com escopo G1EB1T → gatilho recusa (escopo)', a like 'recusado:%(escopo)%', a);
  v := public.pts_central_janela('avaliar', jsonb_build_object('id', o));
  perform pg_temp.ok('J2-11b avaliar → impedimento com motivo escopo (sem acionar)', v->>'motivo' = 'escopo' and (v->>'impedida')::boolean, v::text);
  perform pg_temp.fechar();
end $$;

-- J2-12 não reativa ordens antigas: pendente com reacionar = false continua false depois de abrir
do $$ declare o bigint := pg_temp.ordem('dev1-claude'); r jsonb;
begin
  r := pg_temp.abrir('{"dev1-claude":1}', '{"dev1-claude":12}');
  perform pg_temp.ok('J2-12 abrir não marca ordem antiga para reacionar', (r->>'status')::int = 201 and not (select reacionar from pts_hml.ordens where id = o), r::text);
  perform pg_temp.fechar();
end $$;

-- J2-13 sem janela: avaliar não impede (a ordem espera a janela, como hoje) e o gatilho recusa
do $$ declare o bigint := pg_temp.ordem('dev1-claude'); v jsonb := public.pts_central_janela('avaliar', jsonb_build_object('id', o)); a text := pg_temp.acionar(o);
begin
  perform pg_temp.ok('J2-13 sem janela: avaliar = espera (não impede); gatilho recusa', not (v->>'pode')::boolean and v->>'impedida' is null and a like 'recusado:%(sem_janela)%', v::text || ' / ' || a);
end $$;

-- J2-14 janela vencida: o gatilho recusa mesmo antes de o ciclo fechar
do $$ declare a text;
begin
  insert into pts_hml.janelas (ordem_id, ord, assinatura, humano, agentes, anterior, fim, inicio) values ('ORD-20261217-VENCIDA1', '{}', '{}', 'renato.couto', '{"dev1-claude":5}', '{}', now() - interval '1 minute', now() - interval '2 hours');
  a := pg_temp.acionar(pg_temp.ordem('dev1-claude'));
  perform pg_temp.ok('J2-14 janela com fim passado → recusado (sem_janela)', a like 'recusado:%(sem_janela)%', a);
  perform public.pts_central_janela('ciclo', '{}');
end $$;

-- J2-15 teto 24 h: com 12 usados o D1 não aciona nem com janela; libera_em informado
do $$ declare s jsonb;
begin
  perform pg_temp.historico('dev1-claude', 3, interval '5 hours');   -- 9 + 3 = 12
  s := pts_hml._central_saldo('dev1-claude');
  perform pg_temp.ok('J2-15a 12 de 12 nas 24 h: saldo 0, motivo teto_24h, libera_em preenchido', (s->>'saldo')::int = 0 and s->>'motivo' = 'teto_24h' and s->>'libera_em' is not null, s::text);
  perform pg_temp.ok('J2-15b abrir com teto atingido → 409', (pg_temp.abrir('{"dev1-claude":1}', '{"dev1-claude":12}')->>'status')::int = 409, null);
end $$;

-- J2-16 situação: saldo por agente e limites para a tela
do $$ declare s jsonb := public.pts_central_janela('situacao', '{}');
begin perform pg_temp.ok('J2-16 situacao traz saldos dos 3 agentes e os limites 1..24 h', (select count(*) from jsonb_object_keys(s->'saldos')) = 3
  and (s->'limites'->>'horas_max')::int = 24 and (s->'saldos'->'desenvolvedor-3'->>'bloqueado')::boolean, null); end $$;

-- J2-17 janela imutável inclui os campos novos
do $$ declare e text;
begin
  begin update pts_hml.janelas set escopo = '["X"]' where id = (select max(id) from pts_hml.janelas); e := 'mudou';
  exception when others then e := sqlerrm; end;
  perform pg_temp.ok('J2-17 escopo de janela gravada não muda', e like 'janela só muda para encerrar%', e);
end $$;

-- ===== delta do parecer D3 (17/12) =====
-- papel comum (sem superusuário, BYPASSRLS como o service_role e o dono), com escrita na tabela — como o postgres e o service_role do Supabase
do $$ begin if not exists (select 1 from pg_roles where rolname = 'escritor_comum') then create role escritor_comum nosuperuser bypassrls; end if; end $$;
grant usage on schema pts_hml to escritor_comum;
grant select, insert, update, delete, truncate on pts_hml.acionamentos_central to escritor_comum;
-- J2-25 G-3: regra de consumo segue a Central instalada (v5.10: falha consome; v5.11: falha não consome; v5.12+: _recusa_comprovada)
do $$ declare r pts_hml.acionamentos_central; c10 boolean; c11 boolean;
begin
  select * into r from pts_hml.acionamentos_central limit 1; r.resultado := 'falhou'; r.status_http := 500;
  if to_regprocedure('pts_hml._recusa_comprovada(integer)') is null and to_regprocedure('public.pts_central_v511(text,jsonb)') is null then
    c10 := pts_hml._janela_consome(r);
    create function public.pts_central_v511(text, jsonb) returns jsonb language sql as 'select null::jsonb';
    c11 := pts_hml._janela_consome(r);
    drop function public.pts_central_v511(text, jsonb);
    perform pg_temp.ok('J2-25 falha 500: consome na v5.10, não consome na v5.11 (a v5.12 está em J2-19)', c10 and not c11, c10 || '/' || c11);
  else perform pg_temp.ok('J2-25 (pulado: base já tem v5.11+)', true, ''); end if;
end $$;
-- regra da v5.12 instalada só para o delta (a base local é a v5.10 de hoje): o mesmo texto de _recusa_comprovada do 37eb1c4
create function pts_hml._recusa_comprovada(st integer) returns boolean language sql immutable as
  $f$ select coalesce((st between 400 and 499 and st <> 408) or st in (503, 529), false) $f$;
-- J2-18 G-2: contadores imutáveis por fora
do $$ declare r jsonb; o bigint; ac bigint; e1 text; e2 text; e3 text; e4 text; antes int;
begin
  update pts_hml.config set valor = jsonb_set(valor, '{dev1-claude,teto_24h}', '24') where chave = 'central_politica';
  update pts_hml.config set valor = jsonb_set(valor, '{dev1-claude,max_janela}', '12') where chave = 'central_politica';
  r := pg_temp.abrir('{"dev1-claude":3}', '{"dev1-claude":24}');
  o := pg_temp.ordem('dev1-claude'); perform pg_temp.acionar(o); select max(id) into ac from pts_hml.acionamentos_central;
  antes := (pts_hml._central_saldo('dev1-claude')->>'usados_24h')::int;
  set local role escritor_comum;
  begin update pts_hml.acionamentos_central set em = now() - interval '2 days' where id = ac; e1 := 'passou'; exception when others then e1 := sqlerrm; end;
  begin delete from pts_hml.acionamentos_central where id = ac; e2 := 'passou'; exception when others then e2 := sqlerrm; end;
  begin truncate pts_hml.acionamentos_central; e3 := 'passou'; exception when others then e3 := sqlerrm; end;
  begin update pts_hml.acionamentos_central set agente = 'desenvolvedor-2' where id = ac; e4 := 'passou'; exception when others then e4 := sqlerrm; end;
  reset role;
  perform pg_temp.ok('J2-18a mover a hora (em) do acionamento → recusado', e1 like 'central: ordem, agente e hora%', e1);
  perform pg_temp.ok('J2-18b DELETE → recusado', e2 like 'central: acionamento não se apaga%', e2);
  perform pg_temp.ok('J2-18c TRUNCATE → recusado', e3 like 'central: acionamentos_central não se apaga%', e3);
  perform pg_temp.ok('J2-18d trocar o agente → recusado; contador intacto', e4 like 'central: ordem, agente%' and (pts_hml._central_saldo('dev1-claude')->>'usados_24h')::int = antes, e4);
  perform pg_temp.fechar();
end $$;
-- J2-18e caminho legítimo (v5.10 acionamento_resultado): pendente → falhou 401 devolve o saldo
do $$ declare ac bigint; antes int; depois int;
begin
  perform pg_temp.abrir('{"dev1-claude":1}', '{"dev1-claude":24}'); perform pg_temp.acionar(pg_temp.ordem('dev1-claude'));
  select max(id) into ac from pts_hml.acionamentos_central; antes := (pts_hml._central_saldo('dev1-claude')->>'usados_24h')::int;
  perform public.pts_central('acionamento_resultado', jsonb_build_object('acionamento', ac, 'status_http', 401, 'resposta', 'token recusado'));
  depois := (pts_hml._central_saldo('dev1-claude')->>'usados_24h')::int;
  perform pg_temp.ok('J2-18e resultado legítimo (pendente → falhou 401) passa e devolve o saldo (recusa comprovada)', depois = antes - 1, antes || ' → ' || depois);
  perform pg_temp.fechar();
end $$;
-- J2-18f depois do resultado gravado (outra transação), maquiar para 401 ou estornar → recusado
do $$ declare ac bigint; e1 text; e2 text;
begin
  perform pg_temp.abrir('{"dev1-claude":1}', '{"dev1-claude":24}'); perform pg_temp.acionar(pg_temp.ordem('dev1-claude'));
  select max(id) into ac from pts_hml.acionamentos_central;
  perform public.pts_central('acionamento_resultado', jsonb_build_object('acionamento', ac, 'status_http', 500, 'resposta', 'ambíguo'));
  perform pg_temp.fechar();
end $$;
do $$ declare ac bigint := (select max(id) from pts_hml.acionamentos_central); e1 text;
begin
  set local role escritor_comum;
  begin update pts_hml.acionamentos_central set status_http = 401 where id = ac; e1 := 'passou'; exception when others then e1 := sqlerrm; end;
  reset role;
  perform pg_temp.ok('J2-18f resultado 500 já gravado: maquiar para 401 noutra transação → recusado (saldo não volta)', e1 like 'central: devolver saldo só%', e1);
end $$;
-- J2-18g fixture local (3c): só com a sessão ligada E conexão de superusuário; sem ligar, nem o superusuário passa
do $$ declare ac bigint := (select max(id) from pts_hml.acionamentos_central); e0 text; e1 text;
begin
  begin update pts_hml.acionamentos_central set em = em - interval '1 minute' where id = ac; e0 := 'passou'; exception when others then e0 := sqlerrm; end;
  perform set_config('pts_hml.fixture_local', 'on', true);
  begin update pts_hml.acionamentos_central set em = em where id = ac; e1 := 'passou'; exception when others then e1 := sqlerrm; end;
  perform set_config('pts_hml.fixture_local', 'off', true);
  perform pg_temp.ok('J2-18g superusuário sem a chave da sessão → recusado; com a chave (teste local) → passa', e0 like 'central:%' and e1 = 'passou', e0 || ' / ' || e1);
end $$;
-- J2-18h fixture local com a chave, mas a CONEXÃO não é de superusuário (como postgres/service_role no Supabase) → recusado
set session authorization escritor_comum;
set pts_hml.fixture_local = 'on';
do $$ declare ac bigint := (select max(id) from pts_hml.acionamentos_central); e text;
begin
  begin update pts_hml.acionamentos_central set em = em - interval '1 minute' where id = ac; e := 'passou'; exception when others then e := sqlerrm; end;
  create temp table if not exists r18h (e text); delete from r18h; insert into r18h values (e);
end $$;
reset pts_hml.fixture_local;
reset session authorization;
do $$ declare e text := (select e from r18h); begin
  perform pg_temp.ok('J2-18h chave ligada numa conexão sem superusuário → recusado', e like 'central:%', e); end $$;
-- J2-24 JANELA/1 legado: limite_dia = quantidade durante a janela e volta ao fechar; JANELA/2 não mexe
do $$ declare r jsonb; l1 int; l2 int; l3 int;
begin
  r := pg_temp.abrir('{"dev1-claude":2}', null, null, 2, 'JANELA/1'); l1 := (select limite_dia from pts_hml.canais where agente = 'dev1-claude');
  perform pg_temp.fechar(); l2 := (select limite_dia from pts_hml.canais where agente = 'dev1-claude');
  r := pg_temp.abrir('{"dev1-claude":2}', '{"dev1-claude":24}'); l3 := (select limite_dia from pts_hml.canais where agente = 'dev1-claude'); perform pg_temp.fechar();
  perform pg_temp.ok('J2-24 JANELA/1: limite_dia 2 na janela e 12 ao fechar; JANELA/2: continua 12', l1 = 2 and l2 = 12 and l3 = 12, l1 || '/' || l2 || '/' || l3);
end $$;
-- J2-19 G-5: o que consome = regra da v5.12
do $$ declare a pts_hml.acionamentos_central;
begin
  a.resultado := 'falhou'; a.status_http := 401; perform pg_temp.ok('J2-19a falhou 401 (recusa comprovada) não consome', not pts_hml._janela_consome(a));
  a.status_http := 408; perform pg_temp.ok('J2-19b falhou 408 (ambíguo) consome', pts_hml._janela_consome(a));
  a.status_http := 500; perform pg_temp.ok('J2-19c falhou 500 (ambíguo) consome', pts_hml._janela_consome(a));
  a.status_http := 503; perform pg_temp.ok('J2-19d falhou 503 (recusa comprovada na v5.12) não consome', not pts_hml._janela_consome(a));
  a.resultado := 'aceito'; a.status_http := 200; perform pg_temp.ok('J2-19e aceito consome', pts_hml._janela_consome(a));
  a.resultado := 'pendente'; a.status_http := null; perform pg_temp.ok('J2-19f pendente consome (reserva)', pts_hml._janela_consome(a));
end $$;
-- J2-19g estorno não consome (a coluna existe a partir da v5.12; aqui criada e removida só para o teste)
alter table pts_hml.acionamentos_central add column estorno text;
do $$ declare a pts_hml.acionamentos_central;
begin
  a.resultado := 'aceito'; a.status_http := 200; a.estorno := 'recusa HTTP 503 (fila A1)';
  perform pg_temp.ok('J2-19g acionamento estornado não consome', not pts_hml._janela_consome(a));
end $$;
alter table pts_hml.acionamentos_central drop column estorno;
-- J2-20 G-6: quantidade acima do limite_dia do canal → 422
do $$ declare r jsonb;
begin
  update pts_hml.canais set limite_dia = 3 where agente = 'dev1-claude';
  r := pg_temp.abrir('{"dev1-claude":5}', '{"dev1-claude":24}');
  perform pg_temp.ok('J2-20 limite_dia 3 e pedido 5 → 422 (não assina o que o acionar_checar cortaria)', (r->>'status')::int = 422 and r->>'erro' like '%limite_dia%', r::text);
  update pts_hml.canais set limite_dia = 12 where agente = 'dev1-claude';
end $$;
-- J2-21 G-7: reapresentar a mesma ordem de janela → 409
do $$ declare r1 jsonb; r2 jsonb; p jsonb := jsonb_build_object('versao','JANELA/2','ord',jsonb_build_object('ordem_id','ORD-20261217-REAPRE01'),'assinatura','{}'::jsonb,
  'humano','renato.couto','agentes','{"dev1-claude":1}'::jsonb,'teto24','{"dev1-claude":24}'::jsonb,'fim',now()+interval '1 hour');
begin
  r1 := public.pts_central_janela('abrir', p); perform pg_temp.fechar(); r2 := public.pts_central_janela('abrir', p);
  perform pg_temp.ok('J2-21 mesma ordem de janela reapresentada → 409 (antes: 500)', (r1->>'status')::int = 201 and (r2->>'status')::int = 409 and r2->>'erro' like '%já foi usada%', r2::text);
end $$;
-- J2-22 G-9: mudança da política vira alerta com quem e o antes/depois
do $$ declare n0 int := (select count(*) from pts_hml.alertas where tipo = 'politica_alterada'); d text;
begin
  update pts_hml.config set valor = jsonb_set(valor, '{dev1-claude,teto_24h}', '12') where chave = 'central_politica';
  select detalhe into d from pts_hml.alertas where tipo = 'politica_alterada' order by id desc limit 1;
  perform pg_temp.ok('J2-22 mudar a política gera alerta politica_alterada com quem e antes/depois', (select count(*) from pts_hml.alertas where tipo = 'politica_alterada') = n0 + 1
    and d like '%por postgres%antes%"teto_24h": 24%depois%"teto_24h": 12%', d);
end $$;
-- J2-23 G-4: impedimento por teto 24 h diz quando libera
do $$ declare s jsonb;
begin
  perform pg_temp.historico('dev1-claude', 12, interval '1 hour');
  s := pts_hml._central_saldo('dev1-claude');
  perform pg_temp.ok('J2-23 teto 24 h: detalhe traz "libera às" e "nova ordem assinada"', s->>'detalhe' like '%libera às%nova ordem assinada%', s->>'detalhe');
end $$;

select n, case when ok then 'ok  ' else 'FALHA' end r, caso, case when ok then '' else coalesce(detalhe,'') end from resultado order by n;
drop function pts_hml._recusa_comprovada(integer);
select 'TOTAL ' || count(*) filter (where ok) || '/' || count(*) from resultado;

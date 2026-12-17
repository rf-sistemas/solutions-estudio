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

select n, case when ok then 'ok  ' else 'FALHA' end r, caso, case when ok then '' else coalesce(detalhe,'') end from resultado order by n;
select 'TOTAL ' || count(*) filter (where ok) || '/' || count(*) from resultado;

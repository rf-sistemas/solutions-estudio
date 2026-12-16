-- A3 · P0.3 no servidor e registro durável (v5.13). Roda depois de 10_testes_a1.sql (mesmo banco) ou sozinho.
\ir 01_ajudantes.sql
create or replace function pg_temp.ler(cod text) returns jsonb language sql as $$ select pts_hml.maestro_estado(cod, 'TSK-20261213-DEV102') $$;
create or replace function pg_temp.gravar(l jsonb, chave text, texto text, por text default 'dev1-claude') returns jsonb language sql as $$
  select pts_hml.registrar_maestro('dev1-claude', 'TSK-20261213-DEV102', (l->>'proximo_seq')::int, por, l->>'ordem', l->>'ordem_estado', l->>'estado_sha256', chave,
    jsonb_build_object('tipo','nota','texto',texto)) $$;
create or replace function pg_temp.n_mev() returns int language sql as $$ select count(*)::int from pts_hml.eventos_maestro $$;
create or replace function pg_temp.seq() returns int language sql as $$ select seq from pts_hml.tarefas where id = 'TSK-20261213-DEV102' $$;
select pg_temp.emitir('ORD-20261216-A3AAAAAA');

-- ============ P-2 estado canônico
create temp table l1 as select pg_temp.ler('ORD-20261216-A3AAAAAA') as l;
select pg_temp.ok((select l->>'status' = '200' and l->>'estado_canonico' like 'PTS-MAESTRO-ESTADO/1|ORD-20261216-A3AAAAAA|pendente|TSK-20261213-DEV102|' || pg_temp.seq() || '|%' from l1), 'P-2: texto canônico com campos fixos');
select pg_temp.ok((select l->>'estado_sha256' = encode(extensions.digest(convert_to(l->>'estado_canonico', 'UTF8'), 'sha256'), 'hex') from l1), 'P-2: estado_sha256 = sha256(texto canônico UTF-8)');
select pg_temp.ok((select split_part(l->>'estado_canonico', '|', 6) = (select sha256 from pts_hml.eventos where tarefa = 'TSK-20261213-DEV102' order by seq desc limit 1)
  and split_part(l->>'estado_canonico', '|', 7) = (select hash from pts_hml.ordem_atividade where ordem = pg_temp.id('ORD-20261216-A3AAAAAA') order by id desc limit 1) from l1), 'P-2: amarra a cauda do PTS e a última fase da ordem');
select pg_temp.ok(pg_temp.ler('ORD-20261216-A3AAAAAA') = (select l from l1), 'P-2: leitura repetida sem mudança dá o mesmo estado (determinístico)');
select pg_temp.ok(pts_hml.maestro_estado('ORD-1|x', 'TSK-20261213-DEV102')->>'status' = '422', 'P-2: campo com separador é recusado');

-- ============ escrita transacional
create temp table s0 as select pg_temp.seq() as s, pg_temp.n_mev() as n;
create temp table w1 as select pg_temp.gravar((select l from l1), 'd1-a3-chave-0001', '[D1] A3 nota 1') as r;
select pg_temp.ok((select r->>'status' = '201' from w1), 'A3: leitura atual → 201');
select pg_temp.ok(pg_temp.seq() = (select s + 1 from s0) and pg_temp.n_mev() = (select n + 1 from s0), 'A3: seq do PTS +1 e 1 registro durável');
select pg_temp.ok((select m.pts_sha256 = e.sha256 and m.seq = e.seq from pts_hml.eventos_maestro m join pts_hml.eventos e on e.tarefa = m.tarefa and e.seq = m.seq where m.chave_idempotencia = 'd1-a3-chave-0001'), 'A3: registro amarrado ao evento real do PTS (sha256)');
-- A3-1 (sequencial; a corrida de 2 sessões está em 40_concorrencia.sh)
select pg_temp.ok(pg_temp.gravar((select l from l1), 'd1-a3-chave-0002', '[D1] seq velho')->>'status' = '409', 'A3-1: seq velho → 409');
select pg_temp.ok(pg_temp.seq() = (select s + 1 from s0) and pg_temp.n_mev() = (select n + 1 from s0) and not exists (select 1 from pts_hml.eventos where dados->>'texto' = '[D1] seq velho'), 'A3-1: 409 sem escrita (PTS e registro)');
-- A3-4 idempotência
select pg_temp.ok((select pg_temp.gravar((select l from l1), 'd1-a3-chave-0001', '[D1] A3 nota 1') @> jsonb_build_object('status', 200, 'repetido', true, 'id', r->>'id') from w1), 'A3-4: mesma chave e mesmo conteúdo → 200 com o registro existente');
select pg_temp.ok(pg_temp.gravar((select l from l1), 'd1-a3-chave-0001', '[D1] outro texto')->>'status' = '409', 'A3-4: mesma chave com outro conteúdo → 409');
select pg_temp.ok(pg_temp.n_mev() = (select n + 1 from s0) and pg_temp.seq() = (select s + 1 from s0), 'A3-4: nada duplicado');
-- A3-2 a ordem muda entre a leitura e a escrita
create temp table l2 as select pg_temp.ler('ORD-20261216-A3AAAAAA') as l;
select pts_hml._fase(pg_temp.id('ORD-20261216-A3AAAAAA'), 'dev1-claude', 'cancelada', 'mudança concorrente (teste)', null, 'renato');
select pg_temp.ok(pg_temp.gravar((select l from l2), 'd1-a3-chave-0003', '[D1] depois da mudança')->>'status' = '409', 'A3-2: ordem mudou de estado depois da leitura → 409');
select pg_temp.ok(pg_temp.n_mev() = (select n + 1 from s0) and not exists (select 1 from pts_hml.eventos where dados->>'texto' = '[D1] depois da mudança'), 'A3-2: 409 sem escrita');
-- A3-3 estado_sha256 diferente (mesmo estado e mesmo seq; mudou só a cauda das fases)
create temp table l3 as select pg_temp.ler('ORD-20261216-A3AAAAAA') as l;
select pts_hml._fase(pg_temp.id('ORD-20261216-A3AAAAAA'), 'dev1-claude', 'aguardando', 'fase sem mudança de estado (teste)', null, 'central');
select pg_temp.ok((select pg_temp.ler('ORD-20261216-A3AAAAAA')->>'ordem_estado' = l->>'ordem_estado' and pg_temp.ler('ORD-20261216-A3AAAAAA')->>'proximo_seq' = l->>'proximo_seq' from l3), 'A3-3: estado e seq iguais, só a cauda mudou');
select pg_temp.ok(pg_temp.gravar((select l from l3), 'd1-a3-chave-0004', '[D1] sha velho')->>'status' = '409', 'A3-3: estado_sha256 diferente → 409');
select pg_temp.ok(pg_temp.gravar((select jsonb_set(pg_temp.ler('ORD-20261216-A3AAAAAA'), '{estado_sha256}', to_jsonb(repeat('a', 64)))), 'd1-a3-chave-0005', '[D1] sha falso')->>'status' = '409', 'A3-3: sha falso → 409');
select pg_temp.ok(pg_temp.n_mev() = (select n + 1 from s0), 'A3-3: 409 sem escrita');
-- recusa do próprio PTS (regra do registro) não grava nada
select pg_temp.ok(pg_temp.gravar(pg_temp.ler('ORD-20261216-A3AAAAAA'), 'd1-a3-chave-0006', '[D1] como outro', 'desenvolvedor-3')->>'status' = '403' and pg_temp.n_mev() = (select n + 1 from s0), 'A3: PTS recusa (ator alheio) → nada no registro durável');
select pg_temp.ok(pg_temp.gravar(pg_temp.ler('ORD-20261216-A3AAAAAA'), 'curta', 'x')->>'status' = '422', 'A3: chave inválida → 422');
-- 2º registro com leitura nova
select pg_temp.ok(pg_temp.gravar(pg_temp.ler('ORD-20261216-A3AAAAAA'), 'd1-a3-chave-0007', '[D1] A3 nota 2')->>'status' = '201', 'A3: leitura nova → 201 (2º elo)');
select pg_temp.ok((select b.hash_anterior = a.hash from pts_hml.eventos_maestro a, pts_hml.eventos_maestro b where a.chave_idempotencia = 'd1-a3-chave-0001' and b.chave_idempotencia = 'd1-a3-chave-0007'), 'A3: cadeia — o 2º aponta para o 1º');

-- ============ A3-5 cadeia conferida no insert e imutável
do $$ declare c pts_hml.eventos_maestro; begin
  select * into c from pts_hml.eventos_maestro order by seq desc limit 1;
  begin insert into pts_hml.eventos_maestro (id, chave_idempotencia, emissor, tarefa, seq, ordem_id, ordem_estado, estado_sha256, corpo_sha256, pts_sha256, hash_anterior, hash)
    values ('MEV-' || repeat('b', 24), 'forjada-0001', 'dev1-claude', c.tarefa, c.seq + 1, c.ordem_id, 'x', repeat('1', 64), repeat('2', 64), repeat('3', 64), repeat('f', 64),
            pts_hml._maestro_hash(repeat('f', 64), 'MEV-' || repeat('b', 24), c.tarefa, c.seq + 1, 'forjada-0001', repeat('2', 64), repeat('1', 64), repeat('3', 64)));
    raise exception 'entrou';
  exception when raise_exception then if sqlerrm like '%hash_anterior%' then raise notice 'ok - A3-5: hash anterior adulterado → insert recusado'; else raise; end if; end;
  begin insert into pts_hml.eventos_maestro (id, chave_idempotencia, emissor, tarefa, seq, ordem_id, ordem_estado, estado_sha256, corpo_sha256, pts_sha256, hash_anterior, hash)
    values ('MEV-' || repeat('b', 24), 'forjada-0002', 'dev1-claude', c.tarefa, c.seq + 1, c.ordem_id, 'x', repeat('1', 64), repeat('2', 64), repeat('3', 64), c.hash, repeat('e', 64));
    raise exception 'entrou';
  exception when raise_exception then if sqlerrm like '%hash não confere%' then raise notice 'ok - A3-5: hash forjado → insert recusado'; else raise; end if; end;
  begin update pts_hml.eventos_maestro set ordem_estado = 'x'; raise exception 'mudou';
  exception when raise_exception then if sqlerrm like '%não se altera%' then raise notice 'ok - A3-5: registro imutável (update)'; else raise; end if; end;
  begin delete from pts_hml.eventos_maestro; raise exception 'apagou';
  exception when raise_exception then if sqlerrm like '%não se altera%' then raise notice 'ok - A3-5: registro imutável (delete)'; else raise; end if; end;
end $$;

-- ============ A3-6 âncora externa e cauda truncada (E2-03)
select pg_temp.ok(pts_hml.maestro_conferir('TSK-20261213-DEV102') @> '{"integra":true,"total":2}', 'A3-6: cadeia íntegra (2 elos, cruzada com o PTS)');
create temp table a1 as select pts_hml.maestro_ancorar('TSK-20261213-DEV102') as r;
select pg_temp.ok((select r->>'status' = '201' and (r->>'pts_seq') is not null from a1), 'A3-6: âncora gravada em maestro_ancoras e numa nota do PTS');
select pg_temp.ok((select dados->>'texto' like '[maestro] âncora do registro: seq%' from pts_hml.eventos where tarefa = 'TSK-20261213-DEV102' and seq = (select (r->>'pts_seq')::int from a1)), 'A3-6: a nota do PTS leva seq e hash da cauda');
select pg_temp.ok(pts_hml.maestro_conferir('TSK-20261213-DEV102')->>'integra' = 'true', 'A3-6: âncora confere com a cauda');
-- simula quem tem acesso de dono e apaga a cauda (o gatilho é desligado só neste teste)
alter table pts_hml.eventos_maestro disable trigger eventos_maestro_imutavel;
delete from pts_hml.eventos_maestro where chave_idempotencia = 'd1-a3-chave-0007';
alter table pts_hml.eventos_maestro enable trigger eventos_maestro_imutavel;
select pg_temp.ok((select r->>'integra' = 'false' and r->>'erros' like '%cauda truncada%' from (select pts_hml.maestro_conferir('TSK-20261213-DEV102') as r) x), 'A3-6/E2-03: cauda truncada DETECTADA pela âncora');
select pg_temp.ok(not has_function_privilege('service_role', 'pts_hml.registrar_maestro(text,text,int,text,text,text,text,text,jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'pts_hml.registrar_maestro(text,text,int,text,text,text,text,text,jsonb)', 'execute')
  and not has_table_privilege('anon', 'pts_hml.eventos_maestro', 'select'), 'permissões: nada exposto (ligar ao pts-hml é etapa própria)');
\echo FIM_A3_OK

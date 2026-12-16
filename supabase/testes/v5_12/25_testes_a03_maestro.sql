-- A-03 (nota 151) no registro MAESTRO (v5.13): TRUNCATE recusado e conferência contra a NOTA-ÂNCORA DO PTS. Banco NOVO (base + v5.12 + v5.13).
\ir 01_ajudantes.sql
create or replace function pg_temp.ler(cod text) returns jsonb language sql as $$ select pts_hml.maestro_estado(cod, 'TSK-20261213-DEV102') $$;
create or replace function pg_temp.gravar(cod text, chave text, texto text) returns jsonb language plpgsql as $$
declare l jsonb := pg_temp.ler(cod);
begin
  return pts_hml.registrar_maestro('dev1-claude', 'TSK-20261213-DEV102', (l->>'proximo_seq')::int, 'dev1-claude', l->>'ordem', l->>'ordem_estado', l->>'estado_sha256',
    chave, jsonb_build_object('tipo','nota','texto',texto));
end $$;
select pg_temp.emitir('ORD-20261216-A3TTTTTT');
select pg_temp.ok(pg_temp.gravar('ORD-20261216-A3TTTTTT', 'd1-a03-chave-0001', '[D1] A-03 nota 1')->>'status' = '201'
  and pg_temp.gravar('ORD-20261216-A3TTTTTT', 'd1-a03-chave-0002', '[D1] A-03 nota 2')->>'status' = '201', 'A-03: 2 registros MAESTRO');
select pg_temp.ok((pts_hml.maestro_ancorar('TSK-20261213-DEV102')->>'pts_seq') is not null, 'A-03: âncora gravada (tabela + nota do PTS)');
select pg_temp.ok((select r->>'integra' = 'true' and r->'ancora_pts'->>'seq' = (r->>'cauda_seq') and (r->'ancora_pts'->>'total')::int = 2 from (select pts_hml.maestro_conferir('TSK-20261213-DEV102') r) x),
  'A-03: conferência íntegra e cruzada com a nota-âncora do PTS (seq, total)');

-- nota com o texto da âncora gravada por um AGENTE não vale como âncora (só a do orquestrador)
select pts_hml.registrar_evento('dev1-claude', 'TSK-20261213-DEV102', (select seq + 1 from pts_hml.tarefas where id = 'TSK-20261213-DEV102'), 'dev1-claude', now(),
  jsonb_build_object('tipo','nota','texto','[maestro] âncora do registro: seq 999, 999 eventos, último hash ' || repeat('0', 64)), null);
select pg_temp.ok(exists (select 1 from pts_hml.eventos where emissor = 'dev1-claude' and dados->>'texto' like '[maestro] âncora do registro: seq 999%'), 'A-03: (prova) nota com texto de âncora gravada por agente');
select pg_temp.ok(pts_hml.maestro_conferir('TSK-20261213-DEV102')->>'integra' = 'true', 'A-03: nota-âncora forjada por agente é ignorada (só emissor solutions-estudio / orquestrador)');

-- TRUNCATE recusado nas duas tabelas
do $$ begin
  begin truncate pts_hml.eventos_maestro; raise exception 'truncou';
  exception when raise_exception then if sqlerrm like '%TRUNCATE recusado%' then raise notice 'ok - A-03: TRUNCATE em eventos_maestro recusado'; else raise; end if; end;
  begin truncate pts_hml.maestro_ancoras; raise exception 'truncou';
  exception when raise_exception then if sqlerrm like '%TRUNCATE recusado%' then raise notice 'ok - A-03: TRUNCATE em maestro_ancoras recusado'; else raise; end if; end;
end $$;
select pg_temp.ok((select count(*) = 2 from pts_hml.eventos_maestro) and (select count(*) = 1 from pts_hml.maestro_ancoras), 'A-03: as linhas continuam lá');

-- quem é DONO desliga os gatilhos e apaga a cauda E as âncoras locais: a nota-âncora do PTS ainda acusa
alter table pts_hml.eventos_maestro disable trigger user;
alter table pts_hml.maestro_ancoras disable trigger user;
truncate pts_hml.maestro_ancoras;
delete from pts_hml.eventos_maestro where chave_idempotencia = 'd1-a03-chave-0002';
alter table pts_hml.eventos_maestro enable trigger user;
alter table pts_hml.maestro_ancoras enable trigger user;
select pg_temp.ok((select r->>'integra' = 'false' and r->'ancora' = 'null'::jsonb and r->>'erros' like '%nota-âncora do PTS%não está na cadeia%'
  and r->>'erros' like '%maestro_ancoras perdeu linhas%' from (select pts_hml.maestro_conferir('TSK-20261213-DEV102') r) x),
  'A-03: cauda e âncoras locais apagadas pelo dono → DETECTADO pela nota-âncora do PTS');
select pg_temp.ok(not has_function_privilege('authenticated', 'pts_hml._maestro_sem_truncate()', 'execute'), 'permissões: nada exposto');
\echo FIM_A03_MAESTRO_OK

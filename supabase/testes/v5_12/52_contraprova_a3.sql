-- CONTRAPROVA A3: o critério central de A3 (P0.3 no servidor), só com o caminho de escrita que existe em cada base
-- (v5.13: registrar_maestro; sem ela: registrar_evento, o único caminho). Na base v5.11 SEM a v5.13 tem de FALHAR
-- (o registro aceita a escrita feita com leitura velha); com a v5.13, passar. SQL dinâmico para carregar nas duas bases.
\ir 01_ajudantes.sql
select pg_temp.emitir('ORD-20261216-K0AAAAAA');
create temp table cpw (r jsonb);
do $$
declare s int := (select seq from pts_hml.tarefas where id = 'TSK-20261213-DEV102'); l jsonb; r jsonb; tem boolean;
begin
  tem := to_regprocedure('pts_hml.registrar_maestro(text,text,integer,text,text,text,text,text,jsonb)') is not null;
  if tem then execute 'select pts_hml.maestro_estado($1, $2)' into l using 'ORD-20261216-K0AAAAAA', 'TSK-20261213-DEV102'; end if;   -- a leitura
  perform pts_hml._fase(pg_temp.id('ORD-20261216-K0AAAAAA'), 'dev1-claude', 'aguardando', 'mudança depois da leitura (contraprova)', null, 'central');
  if tem then
    execute 'select pts_hml.registrar_maestro($1,$2,$3,$4,$5,$6,$7,$8,$9)' into r using 'dev1-claude', 'TSK-20261213-DEV102', s + 1, 'dev1-claude',
      'ORD-20261216-K0AAAAAA', l->>'ordem_estado', l->>'estado_sha256', 'contraprova-0001', '{"tipo":"nota","texto":"[D1] contraprova"}'::jsonb;
  else
    r := pts_hml.registrar_evento('dev1-claude', 'TSK-20261213-DEV102', s + 1, 'dev1-claude', now(), '{"tipo":"nota","texto":"[D1] contraprova"}'::jsonb, null);
  end if;
  insert into cpw values (r);
end $$;
select pg_temp.ok((select r->>'status' = '409' from cpw) and not exists (select 1 from pts_hml.eventos where dados->>'texto' = '[D1] contraprova'),
  'CONTRAPROVA A3: escrita com leitura velha (a ordem mudou depois da leitura) → 409 sem escrita');
\echo FIM_CONTRAPROVA_A3_OK

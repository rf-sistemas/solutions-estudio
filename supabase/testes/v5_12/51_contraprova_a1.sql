-- CONTRAPROVA A1: o critério central de A1, escrito só com as portas que existem nas DUAS bases
-- (pts_central/pts_central_v57). Na base v5.11 SEM a v5.12 tem de FALHAR; com ela, passar.
\ir 01_ajudantes.sql
select pg_temp.abrir(4);
select pg_temp.ok(pg_temp.aciona_conclui('ORD-20261216-K0AAAAAA'), 'contraprova: A aciona e conclui');
select pg_temp.barrar('ORD-20261216-K0BBBBBB');
select pg_temp.ok(pg_temp.est('ORD-20261216-K0BBBBBB') = 'pendente', 'CONTRAPROVA A1: ordem barrada só pelo intervalo continua pendente (não vira impedimento)');
\echo FIM_CONTRAPROVA_A1_OK

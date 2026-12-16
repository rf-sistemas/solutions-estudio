-- CONTRAPROVA A-01 (nota 151): um 504 do /fire de um disparo da fila NÃO pode estornar o teto nem devolver a ordem a nova tentativa.
-- Na v5.12 ANTERIOR (ccf8aba1, qualquer 5xx estornava) tem de FALHAR; com a v5.12 corrigida, passar.
\ir 01_ajudantes.sql
select pg_temp.abrir(4);
select pg_temp.ok(pg_temp.aciona_conclui('ORD-20261216-K1AAAAAA'), 'contraprova: A aciona e conclui');
select pg_temp.barrar('ORD-20261216-K1BBBBBB');
select pg_temp.passar(11);
select pg_temp.varrer();
select pg_temp.resultado('ORD-20261216-K1BBBBBB', '{"status_http":504,"resposta":"Gateway Timeout"}');
select pg_temp.ok(pg_temp.consumo() = 2 and pg_temp.est('ORD-20261216-K1BBBBBB') = 'impedida'
  and (select estorno is null from pts_hml.acionamentos_central where id = pg_temp.ultimo_ac('ORD-20261216-K1BBBBBB')),
  'CONTRAPROVA A-01: 504 não estorna o teto e não devolve a ordem a nova tentativa');
\echo FIM_CONTRAPROVA_A01_OK

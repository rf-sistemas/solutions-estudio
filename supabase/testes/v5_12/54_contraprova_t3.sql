-- CONTRAPROVA T3 (proposta v5.14): por fora da fila, um 504 do /fire NÃO pode gerar nova tentativa automática.
-- Na base SEM a v5.14 (v5.11 + v5.12) tem de FALHAR (a v5.11 agenda nova tentativa); com a v5.14, passar.
\ir 01_ajudantes.sql
select pg_temp.abrir(4);
select pg_temp.emitir('ORD-20261216-K3AAAAAA');
select pg_temp.acionar('ORD-20261216-K3AAAAAA');
select public.pts_central('acionamento_resultado', jsonb_build_object('acionamento', pg_temp.ultimo_ac('ORD-20261216-K3AAAAAA'), 'status_http', 504, 'resposta', 'Gateway Timeout'));
select pg_temp.ok(pg_temp.est('ORD-20261216-K3AAAAAA') = 'impedida' and not (select reacionar from pts_hml.ordens where ordem_id = 'ORD-20261216-K3AAAAAA'),
  'CONTRAPROVA T3: 504 por fora da fila não gera nova tentativa automática');
\echo FIM_CONTRAPROVA_T3_OK

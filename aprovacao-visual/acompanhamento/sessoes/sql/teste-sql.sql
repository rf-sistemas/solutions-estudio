-- Contraprovas do SQL proposto (rodadas por ensaiar-sql.sh em Postgres descartável). Cada bloco falha com exceção se a regra quebrar.
\set ON_ERROR_STOP on
do $$ declare r jsonb; n int; begin
  r := pts_hml.registrar_sessao_manual('{"sessao_id":"manual-d6-teste","dev":"D6","tipo":"inicio","em":"2026-12-21T10:00:00Z","texto":"Monitoramento fictício","demanda":"20","proximo_sinal_min":30}');
  assert (r->>'ok')::boolean and not (r->>'repetido')::boolean, 'S01 início: ' || r;
  r := pts_hml.registrar_sessao_manual('{"sessao_id":"manual-d6-teste","dev":"D6","tipo":"inicio","em":"2026-12-21T10:00:00Z","texto":"Monitoramento fictício"}');
  assert (r->>'repetido')::boolean, 'S02 reenvio idêntico é idempotente: ' || r;
  r := pts_hml.registrar_sessao_manual('{"sessao_id":"manual-d6-teste","dev":"D6","tipo":"inicio","em":"2026-12-21T10:05:00Z"}');
  assert not (r->>'ok')::boolean, 'S03 início repetido recusado: ' || r;
  r := pts_hml.registrar_sessao_manual('{"sessao_id":"atual","dev":"6","tipo":"andamento","em":"2026-12-21T10:30:00Z","texto":"núcleo pronto"}');
  assert (r->>'ok')::boolean and r->>'sessao_id' = 'manual-d6-teste', 'S04 "atual" vai para a sessão aberta e "6" vira D6: ' || r;
  r := pts_hml.registrar_sessao_manual('{"sessao_id":"atual","dev":"D6","tipo":"aguardando","em":"2026-12-21T10:40:00Z"}');
  assert not (r->>'ok')::boolean, 'S05 aguardando sem motivo recusado: ' || r;
  r := pts_hml.registrar_sessao_manual('{"sessao_id":"atual","dev":"D6","tipo":"andamento","em":"2026-12-21T10:41:00Z","disponivel":true}');
  assert not (r->>'ok')::boolean, 'S06 disponivel fora da conclusão recusado: ' || r;
  r := pts_hml.registrar_sessao_manual('{"sessao_id":"manual-d6-teste","dev":"D5","tipo":"andamento","em":"2026-12-21T10:42:00Z","texto":"x"}');
  assert not (r->>'ok')::boolean, 'S07 sessão de outro dev recusada: ' || r;
  r := pts_hml.registrar_sessao_manual('{"sessao_id":"manual-d9-x","dev":"D9","tipo":"inicio","em":"2026-12-21T10:00:00Z"}');
  assert not (r->>'ok')::boolean, 'S08 D9 recusado: ' || r;
  r := pts_hml.registrar_sessao_manual('{"sessao_id":"atual","dev":"D6","tipo":"conclusao","em":"2026-12-21T11:00:00Z","entrega":{"repo":"rf/x","ramo":"claude/d6-y","commit":"zz"}}');
  assert not (r->>'ok')::boolean, 'S09 entrega inválida recusada: ' || r;
  r := pts_hml.registrar_sessao_manual('{"sessao_id":"atual","dev":"D6","tipo":"conclusao","em":"2026-12-21T11:00:00Z","texto":"entregue","disponivel":true,"entrega":{"repo":"rf/x","ramo":"claude/d6-y","commit":"abc1234"}}', 'joana');
  assert (r->>'ok')::boolean, 'S10 conclusão com entrega e disponível: ' || r;
  r := pts_hml.registrar_sessao_manual('{"sessao_id":"manual-d6-teste","dev":"D6","tipo":"andamento","em":"2026-12-21T11:10:00Z","texto":"x"}');
  assert not (r->>'ok')::boolean, 'S11 evento depois da conclusão recusado: ' || r;
  r := pts_hml.registrar_sessao_manual('{"sessao_id":"atual","dev":"D6","tipo":"andamento","em":"2026-12-21T11:10:00Z","texto":"x"}');
  assert not (r->>'ok')::boolean and r->>'erro' like 'não há sessão aberta%', 'S12 "atual" sem sessão aberta: ' || r;
  r := pts_hml.registrar_sessao_manual('{"sessao_id":"manual-d6-futuro","dev":"D6","tipo":"inicio","em":"2099-01-01T00:00:00Z"}');
  assert not (r->>'ok')::boolean, 'S13 data no futuro recusada: ' || r;
  select count(*) into n from pts_hml.sessoes_manuais; assert n = 3, 'S14 só 3 eventos gravados: ' || n;
  select count(*) into n from (select hash_anterior, lag(hash) over (order by id) ant from pts_hml.sessoes_manuais) x where x.hash_anterior = x.ant; assert n = 2, 'S15 cadeia de hash';
  select count(*) into n from pts_hml.sessoes_manuais where por = 'joana' and tipo = 'conclusao'; assert n = 1, 'S16 quem registrou fica gravado';
end $$;
do $$ begin
  begin update pts_hml.sessoes_manuais set texto = 'mudado'; raise exception 'S17 update deveria falhar'; exception when raise_exception then if sqlerrm like 'S17%' then raise; end if; end;
  begin delete from pts_hml.sessoes_manuais; raise exception 'S18 delete deveria falhar'; exception when raise_exception then if sqlerrm like 'S18%' then raise; end if; end;
end $$;
do $$ declare j jsonb; begin
  j := pts_hml.sessoes_manuais_recentes(100000);
  assert j->>'formato' = 'SESSAO-MANUAL/1' and jsonb_array_length(j->'eventos') = 3, 'S19 leitura no formato do painel: ' || j;
  assert (j->'eventos'->2->>'disponivel')::boolean and j->'eventos'->2->'entrega'->>'commit' = 'abc1234', 'S20 conclusão lida com entrega';
end $$;
-- S21: sem permissão direta para anon/authenticated (RLS sem política + revoke)
set role anon;
do $$ begin
  begin perform 1 from pts_hml.sessoes_manuais; raise exception 'S21 anon leu a tabela'; exception when insufficient_privilege then null; end;
  begin perform pts_hml.registrar_sessao_manual('{}'); raise exception 'S22 anon chamou a função'; exception when insufficient_privilege then null; end;
end $$;
reset role;
\echo SQL OK 22/22

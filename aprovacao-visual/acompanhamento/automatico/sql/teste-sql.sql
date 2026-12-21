-- Contraprovas (Postgres descartável). t.lote = lote gerado pelo ciclo com a fixture fictícia deslocada para agora.
\set ON_ERROR_STOP on
do $$ declare r jsonb; n int; begin
  r := pts_hml.acompanhamento_registrar(current_setting('t.lote')::jsonb);
  assert (r->>'ok')::boolean and (r->>'gravados')::int = 2 and (r->>'repetidos')::int = 0, 'A01 lote real grava 2: ' || r;
  r := pts_hml.acompanhamento_registrar(current_setting('t.lote')::jsonb);
  assert (r->>'gravados')::int = 0 and (r->>'repetidos')::int = 2, 'A02 reprocessar o mesmo lote não duplica: ' || r;
  r := pts_hml.acompanhamento_registrar(jsonb_set(current_setting('t.lote')::jsonb, '{lido_em}', to_jsonb((now() - interval '11 minutes')::text)));
  assert not (r->>'ok')::boolean and (r->>'gravados')::int = 0, 'A03 leitura de 11 min não grava: ' || r;
  r := pts_hml.acompanhamento_registrar(jsonb_build_object('lido_em', now(), 'eventos', jsonb_build_array(jsonb_build_object(
    'chave', 'acomp:D2:conclusao:central:ORD-X:' || to_char((now() - interval '3 hours') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'tipo', 'dev_concluiu', 'em', now() - interval '3 hours'))));
  assert (r->>'gravados')::int = 0 and r->'recusados'->0->>'motivo' = 'evidência fora da janela', 'A04 evidência de 3 h recusada: ' || r;
  r := pts_hml.acompanhamento_registrar(jsonb_build_object('lido_em', now(), 'eventos', jsonb_build_array(
    jsonb_build_object('chave', 'qualquer', 'tipo', 'dev_concluiu', 'em', now()),
    jsonb_build_object('chave', 'acomp:D2:conclusao:central:ORD-X:2026-12-21T10:00:00.000Z', 'tipo', 'dev_impedido', 'em', now()),
    jsonb_build_object('chave', 'acomp:D2:conclusao:central:ORD-X:2026-12-21T10:00:00.000Z', 'tipo', 'ordem_emitida', 'em', now()))));
  assert (r->>'gravados')::int = 0 and jsonb_array_length(r->'recusados') = 3, 'A05 chave/tipo fora do formato ou incoerentes recusados: ' || r;
  r := pts_hml.acompanhamento_registrar(jsonb_build_object('lido_em', now(), 'eventos', jsonb_build_array(jsonb_build_object(
    'chave', 'acomp:D1:conclusao:central:ORD-20261221-AAAAAAAA:' || to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'tipo', 'dev_concluiu', 'em', now(),
    'ordem_codigo', 'ORD-20261221-AAAAAAAA', 'detalhe', '{"formato":"ACOMPANHAMENTO-EVENTO/1","dev":"D1","tipo":"conclusao","ordem":"ORD-20261221-AAAAAAAA","entrega":{"commit":"abcdef1234"},"resumo":"TEXTO LIVRE QUE NÃO PODE SAIR"}'))));
  assert (r->>'gravados')::int = 1, 'A06 conclusão do D1 ligada à ordem: ' || r;
  select count(*) into n from pts_hml.alertas where tipo = 'dev_concluiu' and agente = 'dev1-claude' and ordem = 1; assert n = 1, 'A07 agente e ordem resolvidos';
  select count(*) into n from pts_hml.alertas where agente is not null and chave like 'acomp:D6:%'; assert n = 0, 'A08 D4–D8 sem agente na Central: agente nulo';
  select count(*) into n from pts_hml.ordens; assert n = 1, 'A09 nenhuma ordem criada';
end $$;
do $$ declare j jsonb; a jsonb; begin
  j := public.pts_central_avisos('{}');
  assert (j->'por_tipo'->>'dev_concluiu')::int = 2 and (j->'por_tipo'->>'dev_disponivel')::int = 1, 'A10 avisos contam os tipos novos: ' || (j->'por_tipo');
  select x into a from jsonb_array_elements(j->'avisos') x where x->>'tipo' = 'dev_concluiu' and x->'acompanhamento'->>'dev' = 'D1';
  assert a->>'resumo' = 'um desenvolvedor concluiu uma atividade' and a->>'agente' = 'dev1-claude', 'A11 resumo fixo: ' || a;
  assert a->'acompanhamento'->>'ordem' = 'ORD-20261221-AAAAAAAA' and a->'acompanhamento'->>'commit' = 'abcdef1234' and (a->'acompanhamento'->>'gera_ordem')::boolean = false, 'A12 campos validados: ' || a;
  assert position('TEXTO LIVRE' in j::text) = 0, 'A13 texto livre do detalhe nunca sai';
  select x into a from jsonb_array_elements(j->'avisos') x where x->>'tipo' = 'dev_disponivel';
  assert a->'acompanhamento'->>'dev' = 'D6' and a->'acompanhamento'->>'valido_ate' is not null, 'A14 disponível com validade: ' || a;
  select x into a from jsonb_array_elements(j->'avisos') x where x->>'tipo' = 'ordem_impedida';
  assert a->>'resumo' = 'ordem impedida: ver a ordem na central_atividade' and a->'acompanhamento' = 'null'::jsonb, 'A15 tipos antigos do D1 iguais: ' || a;
end $$;
set role anon;
do $$ begin
  begin perform pts_hml.acompanhamento_registrar('{}'); raise exception 'A16 anon gravou'; exception when insufficient_privilege then null; end;
end $$;
reset role;
\echo SQL OK 16/16

-- D4 · cenário da fila (só no Postgres descartável). Usa as operações REAIS de pts_central (emitir, fase, acionar_checar) e
-- pts_central_janela; nenhuma linha é escrita "por fora", exceto a 2ª tarefa semeada como nas fixtures do D1.
set session_replication_role = replica;
insert into pts_hml.tarefas (id, projeto, ambiente, emissor, corpo_sha256, envelope, estado, seq, executor, revisor, camada, processamento, peso)
  values ('TSK-20261220-D4FILA', 'teste', 'homologacao', 'solutions-estudio', repeat('0', 64), '{}'::jsonb, 'criada', 0, 'dev1-claude', 'desenvolvedor-3', 'x', 'x', 1)
  on conflict (id) do nothing;
set session_replication_role = origin;

-- emite como a função faz depois de conferir a assinatura (conferida=true); validade relativa a agora
create or replace function pg_temp.emitir(p_cod text, p_para text, p_tarefa text, p_tipo text, p_texto text, p_validade interval) returns bigint language plpgsql as $$
declare r jsonb;
begin
  r := public.pts_central('emitir', jsonb_build_object('conferida', true, 'origem', 'joana_mcp', 'humano', 'joana', 'assinatura', '{"teste":true}'::jsonb,
    'ord', jsonb_build_object('versao','ORD/1','ordem_id',p_cod,'emissor','joana','chave_id','j1','classe','hml_baixo_risco','para',p_para,'tipo',p_tipo,
      'tarefa',p_tarefa,'texto',p_texto,'emitida_em',now(),'expira_em',now() + p_validade)));
  if (r->>'status')::int <> 201 then raise exception 'emitir %: %', p_cod, r; end if;
  return (r->>'id')::bigint;
end $$;
create or replace function pg_temp.fase(p_cod text, p_emissor text, p_fase text, p_det text) returns void language plpgsql as $$
declare r jsonb;
begin
  r := public.pts_central('fase', jsonb_build_object('codigo', p_cod, 'emissor', p_emissor, 'fase', p_fase, 'detalhe', p_det, 'sessao', 'sessao-teste'));
  if (r->>'status')::int <> 201 then raise exception 'fase % %: %', p_cod, p_fase, r; end if;
end $$;

-- V1 vencida: emitida sem janela (JANELA/2 não reenfileira), validade já passou → o banco segue mostrando "pendente"
select pg_temp.emitir('ORD-20261220-VENCIDA1', 'dev1-claude', 'TSK-20261213-DEV102', 'executar', 'tarefa antiga', interval '-1 hour');
-- V2 a mesma situação, mas a função TENTOU acionar sem janela: avaliar responde "sem janela" e NÃO registra nada (espera a janela)
select pg_temp.emitir('ORD-20261220-VENCIDA2', 'dev1-claude', 'TSK-20261213-DEV102', 'revisar', 'revisar algo', interval '-5 minutes');
select public.pts_central_janela('avaliar', jsonb_build_object('id', (select id from pts_hml.ordens where ordem_id = 'ORD-20261220-VENCIDA2')));
-- P1 pendente válida
select pg_temp.emitir('ORD-20261220-VALIDA01', 'dev1-claude', 'TSK-20261220-D4FILA', 'executar', 'fazer X', interval '6 hours');
-- D1/D2 duplicadas: mesma chave (dev1-claude | TSK-20261220-D4FILA | executar) que a P1, emitidas depois (a mais nova vira principal)
select pg_temp.emitir('ORD-20261220-DUPLIC01', 'dev1-claude', 'TSK-20261220-D4FILA', 'executar', 'fazer X de novo', interval '6 hours');
-- F1 finalidade explícita: mesma tarefa e tipo, mas finalidade diferente → NÃO é duplicada
select pg_temp.emitir('ORD-20261220-FINALID1', 'dev1-claude', 'TSK-20261220-D4FILA', 'executar', '[finalidade: correcao-1] corrigir achados', interval '6 hours');
-- S1 superada: pendente antiga + ordem posterior da mesma chave concluída
select pg_temp.emitir('ORD-20261220-SUPERAD1', 'desenvolvedor-3', 'TSK-20261220-D4FILA', 'auditar', 'auditar v1', interval '6 hours');
select pg_temp.emitir('ORD-20261220-SUPERAD2', 'desenvolvedor-3', 'TSK-20261220-D4FILA', 'auditar', 'auditar v2', interval '6 hours');
select pg_temp.fase('ORD-20261220-SUPERAD2', 'd3-hml', 'recebida', null);
select pg_temp.fase('ORD-20261220-SUPERAD2', 'd3-hml', 'conclusao', 'PARECER: APROVADO');
-- I1 impedida pelo agente
select pg_temp.emitir('ORD-20261220-IMPEDID1', 'dev1-claude', 'TSK-20261213-DEV102', 'informar', 'leia', interval '6 hours');
select pg_temp.fase('ORD-20261220-IMPEDID1', 'dev1-claude', 'impedimento', 'falta acesso ao repositório X (Renato)');
-- A1 em andamento (recebida) com validade já passada: segue em andamento
select pg_temp.emitir('ORD-20261220-ANDAMEN1', 'dev1-claude', 'TSK-20261213-DEV102', 'auditar', 'auditar', interval '-1 minute');
select pg_temp.fase('ORD-20261220-ANDAMEN1', 'dev1-claude', 'recebida', null);
-- E1 encerrada
select pg_temp.emitir('ORD-20261220-ENCERRA1', 'dev1-claude', 'TSK-20261213-DEV102', 'parar', 'pare', interval '6 hours');
select pg_temp.fase('ORD-20261220-ENCERRA1', 'dev1-claude', 'conclusao', 'parado');

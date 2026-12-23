-- Dados FICTÍCIOS (só banco descartável). Um caso por tarefa: TSK-20260101-<caso>; ordem ORD-X-<caso>[-B]. Horas contadas de agora para trás.
create schema lab;
create function lab.tarefa(c text, est text) returns void language sql as $$
  insert into pts_hml.tarefas (id, projeto, ambiente, emissor, corpo_sha256, envelope, estado, seq, executor, revisor, camada, processamento, peso)
  values ('TSK-20260101-' || c, 'teste', 'homologacao', 'solutions-estudio', repeat('0', 64), '{"segredo":"ENVELOPE-SIGILOSO"}', est, 0, 'dev1-claude', 'desenvolvedor-3', 'x', 'x', 1) $$;
create function lab.ordem(c text, h numeric, est text, tp text default 'executar', sufixo text default '', vence_h numeric default 5) returns void language sql as $$
  insert into pts_hml.ordens (ordem_id, codigo, para, tarefa, tipo, texto, origem, humano, selo, estado, criada_em, atualizada_em, expira_em, classe)
  select 'ORD-X-' || c || sufixo, 'ORD-X-' || c || sufixo, 'dev1-claude', t.id, tp, 'TEXTO-SIGILOSO', 'painel', 'teste', '-', est,
         now() - h * interval '1 hour', now(), now() + vence_h * interval '1 hour', 'hml_baixo_risco'
    from (select 1) u left join pts_hml.tarefas t on t.id = 'TSK-20260101-' || c $$;
create function lab.fase(c text, f text, h numeric, d text default 'DETALHE-SIGILOSO') returns void language sql as $$
  insert into pts_hml.ordem_atividade (ordem, agente, fase, detalhe, por, em) select id, para, f, d, para, now() - h * interval '1 hour' from pts_hml.ordens where ordem_id = 'ORD-X-' || c $$;
create function lab.entrega(sha text) returns text language sql as $$ select 'feito' || chr(10) || 'ENTREGA: repo=rf-sistemas/solutions-estudio ramo=entrega/x commit=' || repeat(sha, 40) $$;
create function lab.ev(c text, h numeric, tp text, d jsonb) returns void language plpgsql as $$ declare s int; begin
  update pts_hml.tarefas set seq = seq + 1 where id = 'TSK-20260101-' || c returning seq into s;
  insert into pts_hml.eventos (tarefa, seq, tipo, dados, por, emissor, gravado_em, sha256) values ('TSK-20260101-' || c, s, tp, d, 'dev1-claude', 'dev1-claude', now() - h * interval '1 hour', 'h' || s); end $$;
create function lab.nota(c text, h numeric, ord text default null) returns void language sql as $$ select lab.ev(c, h, 'nota', jsonb_build_object('texto', 'NOTA-SIGILOSA ORD-X-' || coalesce(ord, c) || ': feito')) $$;
create function lab.est(c text, h numeric, e text) returns void language sql as $$ select lab.ev(c, h, 'estado', jsonb_build_object('estado', e)) $$;

alter table pts_hml.ordem_atividade enable always trigger ordem_atividade_hash;   -- a cadeia de hash das fases continua valendo na semeadura
set session_replication_role = replica;   -- só para semear tarefas e eventos com hora antiga, fora da cadeia real
do $$ begin
  -- coerentes
  perform lab.tarefa('COER01','executada'); perform lab.ordem('COER01', 9, 'concluida'); perform lab.fase('COER01','recebida', 8); perform lab.est('COER01', 7, 'em_execucao');
  perform lab.fase('COER01','conclusao', 6, lab.entrega('a')); perform lab.est('COER01', 5, 'executada'); perform lab.nota('COER01', 5);
  perform lab.tarefa('COER02','atribuida'); perform lab.ordem('COER02', 9, 'concluida', 'informar'); perform lab.fase('COER02','conclusao', 6); perform lab.nota('COER02', 5);
  perform lab.tarefa('COER03','atribuida'); perform lab.ordem('COER03', 9, 'impedida'); perform lab.fase('COER03','impedimento', 6); perform lab.nota('COER03', 5);
  perform lab.tarefa('COER04','em_execucao'); perform lab.ordem('COER04', 9, 'em_execucao'); perform lab.fase('COER04','execucao', 6);
  -- conclusão sem transição (o caso real da PIL-01)
  perform lab.tarefa('SEMTRA','atribuida'); perform lab.est('SEMTRA', 10, 'atribuida'); perform lab.ordem('SEMTRA', 9, 'concluida'); perform lab.fase('SEMTRA','conclusao', 6, lab.entrega('b')); perform lab.nota('SEMTRA', 5);
  -- repetição: mesma conclusão duas vezes; e duas conclusões com commits diferentes
  perform lab.tarefa('REPET1','atribuida'); perform lab.ordem('REPET1', 9, 'concluida'); perform lab.fase('REPET1','conclusao', 7, lab.entrega('c')); perform lab.fase('REPET1','conclusao', 6, lab.entrega('c'));
  perform lab.nota('REPET1', 5); perform lab.nota('REPET1', 4);
  perform lab.tarefa('REPDIF','executada'); perform lab.ordem('REPDIF', 9, 'concluida'); perform lab.fase('REPDIF','conclusao', 7, lab.entrega('d')); perform lab.fase('REPDIF','conclusao', 6, lab.entrega('e'));
  perform lab.est('REPDIF', 5, 'executada'); perform lab.nota('REPDIF', 5);
  -- ausência de evidência: sem linha ENTREGA; duas linhas; linha fora do padrão
  perform lab.tarefa('SEMEVI','atribuida'); perform lab.ordem('SEMEVI', 9, 'concluida'); perform lab.fase('SEMEVI','conclusao', 6); perform lab.nota('SEMEVI', 5);
  perform lab.tarefa('DUASLN','atribuida'); perform lab.ordem('DUASLN', 9, 'concluida'); perform lab.fase('DUASLN','conclusao', 6, lab.entrega('a') || chr(10) || lab.entrega('a')); perform lab.nota('DUASLN', 5);
  perform lab.tarefa('CURTO1','atribuida'); perform lab.ordem('CURTO1', 9, 'concluida'); perform lab.fase('CURTO1','conclusao', 6, left(lab.entrega('a'), -1)); perform lab.nota('CURTO1', 5);
  -- nota: só citação ANTERIOR à conclusão não conta
  perform lab.tarefa('SEMNOT','atribuida'); perform lab.ordem('SEMNOT', 9, 'concluida', 'informar'); perform lab.nota('SEMNOT', 8); perform lab.fase('SEMNOT','conclusao', 6);
  -- impedimento
  perform lab.tarefa('IMPSEM','atribuida'); perform lab.ordem('IMPSEM', 9, 'impedida'); perform lab.fase('IMPSEM','impedimento', 6);
  perform lab.tarefa('IMPADI','executada'); perform lab.ordem('IMPADI', 9, 'impedida'); perform lab.fase('IMPADI','impedimento', 6); perform lab.nota('IMPADI', 5); perform lab.est('IMPADI', 4, 'executada');
  -- múltiplas ordens: mais nova valendo / mais nova vencida / mais nova cancelada
  perform lab.tarefa('MULTI1','em_execucao'); perform lab.ordem('MULTI1', 9, 'concluida'); perform lab.fase('MULTI1','conclusao', 6, lab.entrega('1')); perform lab.nota('MULTI1', 5); perform lab.ordem('MULTI1', 3, 'em_execucao', 'executar', '-B'); perform lab.fase('MULTI1-B','execucao', 2);
  perform lab.tarefa('MULTI2','atribuida'); perform lab.ordem('MULTI2', 9, 'concluida'); perform lab.fase('MULTI2','conclusao', 6, lab.entrega('2')); perform lab.nota('MULTI2', 5); perform lab.ordem('MULTI2', 3, 'pendente', 'executar', '-B', -1);
  perform lab.tarefa('MULTI3','atribuida'); perform lab.ordem('MULTI3', 9, 'concluida'); perform lab.fase('MULTI3','conclusao', 6, lab.entrega('3')); perform lab.nota('MULTI3', 5); perform lab.ordem('MULTI3', 3, 'cancelada', 'executar', '-B'); perform lab.fase('MULTI3-B','cancelada', 2);
  -- devolvida depois da conclusão
  perform lab.tarefa('DEVOLV','atribuida'); perform lab.est('DEVOLV', 9.5, 'atribuida'); perform lab.ordem('DEVOLV', 9, 'concluida'); perform lab.fase('DEVOLV','conclusao', 6, lab.entrega('4')); perform lab.nota('DEVOLV', 5);
  perform lab.est('DEVOLV', 5, 'executada'); perform lab.est('DEVOLV', 4, 'erro'); perform lab.est('DEVOLV', 4, 'atribuida');
  -- PTS adiante; e ordem de correção aberta DEPOIS da entrega (coerente)
  perform lab.tarefa('PTSADI','executada'); perform lab.ordem('PTSADI', 9, 'recebida'); perform lab.fase('PTSADI','recebida', 8); perform lab.est('PTSADI', 5, 'executada');
  perform lab.tarefa('CORREC','executada'); perform lab.est('CORREC', 9, 'executada'); perform lab.ordem('CORREC', 5, 'pendente');
  perform lab.tarefa('ENCERR','cancelada'); perform lab.ordem('ENCERR', 9, 'pendente'); perform lab.est('ENCERR', 5, 'cancelada');
  perform lab.tarefa('REAL01','criada'); perform lab.est('REAL01', 9, 'criada');   -- ponto de partida do fluxo real (sem ordem semeada)
  -- sem tarefa; ordem de controle; antiga (60 dias); registro × fases (assunto do resumo_noite, não deste)
  perform lab.ordem('SEMTAR', 9, 'concluida', 'informar'); perform lab.fase('SEMTAR','conclusao', 6);
  perform lab.tarefa('CTRL01','atribuida'); perform lab.ordem('CTRL01', 9, 'concluida', 'controle');
  perform lab.tarefa('ANTIGA','atribuida'); perform lab.ordem('ANTIGA', 1440, 'concluida'); perform lab.fase('ANTIGA','conclusao', 1439, lab.entrega('5'));
  perform lab.tarefa('DIVREG','atribuida'); perform lab.ordem('DIVREG', 9, 'concluida', 'informar');
end $$;
set session_replication_role = origin;

-- Dados FICTÍCIOS (só banco descartável). Noite de referência: 10/12 18:00 → 11/12 06:00 de Bahia (21:00Z → 09:00Z).
create schema lab;
create function lab.ordem(c text, em timestamptz, vence timestamptz, est text default 'pendente', tp text default 'executar') returns void language sql as $$
  insert into pts_hml.ordens (ordem_id, codigo, para, tarefa, tipo, texto, origem, humano, selo, estado, criada_em, atualizada_em, expira_em, classe, referencia)
  values (c, c, 'dev1-claude', 'TSK-20261213-DEV102', tp, 'TEXTO-SIGILOSO-FICTICIO', 'painel', 'teste', '-', est, em, em, vence,
          case tp when 'controle' then 'reabrir' else 'hml_baixo_risco' end, case tp when 'controle' then 'ORD-X-IMPED' end) $$;
create function lab.fase(c text, f text, em timestamptz, por text default 'dev1-claude') returns void language sql as $$
  insert into pts_hml.ordem_atividade (ordem, agente, fase, detalhe, por, em) select id, para, f, 'detalhe ' || f, por, em from pts_hml.ordens where ordem_id = c $$;
do $$ begin
  -- CONCL: ciclo inteiro dentro da noite
  perform lab.ordem('ORD-X-CONCL', '2026-12-10 21:00Z', '2026-12-11 21:00Z', 'concluida');
  perform lab.fase('ORD-X-CONCL','emitida','2026-12-10 21:00Z','joana');            -- exatamente no início: ENTRA
  perform lab.fase('ORD-X-CONCL','acionamento','2026-12-10 21:01Z','central');
  perform lab.fase('ORD-X-CONCL','recebida','2026-12-10 21:05Z');
  perform lab.fase('ORD-X-CONCL','sessao_iniciada','2026-12-10 21:06Z');
  perform lab.fase('ORD-X-CONCL','execucao','2026-12-10 21:07Z');
  perform lab.fase('ORD-X-CONCL','conclusao','2026-12-11 02:30Z');                  -- 23:30 de Bahia do dia 10
  -- IMPED: impedida duas vezes, reaberta entre elas
  perform lab.ordem('ORD-X-IMPED', '2026-12-10 22:00Z', '2026-12-12 00:00Z', 'impedida');
  perform lab.fase('ORD-X-IMPED','emitida','2026-12-10 22:00Z','joana');
  perform lab.fase('ORD-X-IMPED','recebida','2026-12-10 22:10Z');
  perform lab.fase('ORD-X-IMPED','impedimento','2026-12-10 22:20Z');
  perform lab.fase('ORD-X-IMPED','retomada','2026-12-10 23:00Z','renato.couto');
  perform lab.fase('ORD-X-IMPED','impedimento','2026-12-10 23:30Z','central');
  perform lab.ordem('ORD-X-CTRL', '2026-12-10 23:00Z', '2026-12-11 23:00Z', 'concluida', 'controle');
  -- VENC: emitida antes, vencida, segue pendente · PEND: pendente e válida
  perform lab.ordem('ORD-X-VENC', '2026-12-09 12:00Z', '2026-12-10 12:00Z'); perform lab.fase('ORD-X-VENC','emitida','2026-12-09 12:00Z','joana');
  perform lab.ordem('ORD-X-PEND', '2026-12-11 03:00Z', '2026-12-13 12:00Z'); perform lab.fase('ORD-X-PEND','emitida','2026-12-11 03:00Z','joana');
  -- EXEC: em execução no corte; só conclui às 06:00 em ponto (09:00Z): a conclusão NÃO entra na noite
  perform lab.ordem('ORD-X-EXEC', '2026-12-10 20:59:59Z', '2026-12-12 12:00Z', 'concluida');
  perform lab.fase('ORD-X-EXEC','emitida','2026-12-10 20:59:59Z','joana');          -- 1 s antes do início: NÃO entra
  perform lab.fase('ORD-X-EXEC','recebida','2026-12-11 08:00Z');
  perform lab.fase('ORD-X-EXEC','execucao','2026-12-11 08:59:59Z');
  perform lab.fase('ORD-X-EXEC','conclusao','2026-12-11 09:00Z');
  -- CANC: cancelada; fase tardia não a ressuscita (mesma regra de pts_hml._fase)
  perform lab.ordem('ORD-X-CANC', '2026-12-10 22:00Z', '2026-12-12 12:00Z', 'cancelada');
  perform lab.fase('ORD-X-CANC','emitida','2026-12-10 22:00Z','joana');
  perform lab.fase('ORD-X-CANC','cancelada','2026-12-10 22:05Z','joana');
  perform lab.fase('ORD-X-CANC','execucao','2026-12-10 22:06Z');
  -- DIVERG: o registro diz "concluida", mas nenhuma fase diz isso
  perform lab.ordem('ORD-X-DIVERG', '2026-12-11 04:00Z', '2026-12-13 12:00Z', 'concluida'); perform lab.fase('ORD-X-DIVERG','emitida','2026-12-11 04:00Z','joana');
  -- DEPOIS: emitida depois da noite
  perform lab.ordem('ORD-X-DEPOIS', '2026-12-11 10:00Z', '2026-12-13 12:00Z'); perform lab.fase('ORD-X-DEPOIS','emitida','2026-12-11 10:00Z','joana');
end $$;
set session_replication_role = replica;   -- só para semear eventos com hora antiga, fora da cadeia real
insert into pts_hml.eventos (tarefa, seq, tipo, dados, por, emissor, gravado_em, sha256) values
  ('TSK-20261213-DEV102', 101, 'nota', '{}', 'dev1-claude', 'dev1-claude', '2026-12-10 20:00Z', 'h101'),
  ('TSK-20261213-DEV102', 102, 'nota', '{}', 'dev1-claude', 'dev1-claude', '2026-12-10 22:00Z', 'h102'),
  ('TSK-20261213-DEV102', 103, 'estado', '{}', 'dev1-claude', 'dev1-claude', '2026-12-10 23:00Z', 'h103');
set session_replication_role = origin;

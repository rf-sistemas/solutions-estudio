-- Ciclos nativos FICTÍCIOS. Ordens, fases, notas e estados passam pelas funções REAIS da Central e do PTS (ajudantes de ../testes/10_laboratorio.sql).
set check_function_bodies = off;   -- c8_parecer ainda não existe quando os ajudantes nascem
create function lab.fid(c text, s text) returns bigint language sql stable as $$ select max(a.id) from pts_hml.ordem_atividade a join pts_hml.ordens o on o.id = a.ordem where o.ordem_id = lab.cod(c, s) and a.fase = 'conclusao' $$;
-- a trilha que o retorno nativo deixa: D1 concluiu → auditoria emitida → parecer → fim
create function lab.trilha(c text, x text, cod text default 'apto', decis text default 'concluir') returns void language plpgsql as $$ declare i bigint; begin
  insert into estudio_joana.pedidos values ('P-' || c); insert into estudio_joana.eventos values ('P-' || c, 1, 'solicitante', 'pedido', 'Encaminhe ao D1: prévia do semáforo');
  insert into joana_memoria.intencao_leituras values ('P-' || c, 1, 'nenhum');
  insert into joana_memoria.intencoes (protocolo, seq, finalidade, solicitante, projeto, titulo, objetivo, texto_sha256, estado, tarefa, ordem_id, autorizada_seq, autorizada_sha256, autorizada_por)
    values ('P-' || c, 1, 'desenvolvimento', gen_random_uuid(), 'teste', 'Prévia do semáforo', 'prévia em laboratório', repeat('1', 64), 'acionada', lab.tk(c), lab.cod(c, 'AX'), 1, repeat('1', 64), 'comando') returning id into i;
  insert into joana_memoria.retornos (atividade, intencao, protocolo, tarefa, ordem_codigo, agente, fase, em, origem, estado, decisao) values (lab.fid(c, 'AX'), i, 'P-' || c, lab.tk(c), lab.cod(c, 'AX'), 'dev1-claude', 'conclusao', now(), 'gatilho', 'feito', 'auditar');
  insert into joana_memoria.retorno_ordens values (lab.cod(c, 'BX'), lab.fid(c, 'AX'), i, 'desenvolvedor-3', 'auditar', 'auditoria-1', repeat(x, 40), 'x');
  insert into joana_memoria.retornos (atividade, intencao, protocolo, tarefa, ordem_codigo, agente, fase, em, origem, estado, decisao, codigo) values (lab.fid(c, 'BX'), i, 'P-' || c, lab.tk(c), lab.cod(c, 'BX'), 'desenvolvedor-3', 'conclusao', now(), 'gatilho', 'encerrado', decis, cod);
  insert into lab.assinado values (lab.cod(c, 'BX')); end $$;
create procedure lab.ciclo(c text, x text, res text default 'APROVADO', xp text default null, cod text default 'apto', decis text default 'concluir') language plpgsql as $$ begin
  perform lab.tarefa(c); commit; call lab.feita(c, 'AX', x); call lab.outra(c, 'BX', 'auditar', 'desenvolvedor-3', 'd3-hml', lab.parecer(c, 'BX', res, coalesce(xp, x))); perform lab.trilha(c, x, cod, decis); commit; end $$;
create function lab.f(c text, x text, mais jsonb default '{}') returns jsonb language sql stable as $$ select jsonb_build_object('ordem', lab.cod(c, 'AX'), 'repo', 'rf-sistemas/solutions-estudio', 'commit', repeat(x, 40), 'auditoria', lab.cod(c, 'BX'),
  'ate', to_char((now() + interval '1 hour') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) || mais $$;
create function lab.focar(c text, x text, mais jsonb default '{}') returns void language sql as $$ insert into pts_hml.config values ('c8_focal', jsonb_build_object(lab.tk(c), lab.f(c, x, mais))) on conflict (chave) do update set valor = pts_hml.config.valor || excluded.valor $$;
create function lab.prova(c text, x text, mais jsonb default '{}') returns text language sql volatile as $$ select coalesce(r->>'erro', r#>>'{parecer,resultado}') from pts_hml.c8_parecer(lab.tk(c), lab.f(c, x, mais)) r $$;
-- NATIVO: molde do caso real (TSK-20261226-WW8YZH): conclusão, APROVADO, retorno encerrado/apto, uma nota do D1 e uma do D3, tarefa atribuída no seq 4
call lab.ciclo('NATIVO', 'a');
select lab.ev('NATIVO', 'dev1-claude', 'dev1-claude', '{"tipo":"nota","texto":"[D1 rotina] ORD-20260101-NATIVOAX: concluída"}'), lab.ev('NATIVO', 'd3-hml', 'desenvolvedor-3', '{"tipo":"nota","texto":"[D3] ORD-20260101-NATIVOBX: APROVADO"}') \g /dev/null
call lab.ciclo('SIMULT', 'a'); call lab.ciclo('REVISO', 'a'); call lab.ciclo('FALHAM', 'a'); call lab.ciclo('GERALX', 'a');
call lab.ciclo('NEGADO', 'b', 'CORRIGIR', null, 'correcao', 'corrigir'); call lab.ciclo('NEGAPT', 'b', 'CORRIGIR'); call lab.ciclo('OUTROC', 'c', 'APROVADO', 'd');
-- sem ciclo nativo: conclusão sem auditoria nenhuma, e conclusão com parecer mas fora da nativa
select lab.tarefa('SEMAUD'), lab.tarefa('FORANT') \g /dev/null
call lab.feita('SEMAUD', 'AX', 'e'); call lab.feita('FORANT', 'AX', 'e'); call lab.outra('FORANT', 'BX', 'auditar', 'desenvolvedor-3', 'd3-hml', lab.parecer('FORANT', 'BX', 'APROVADO', 'e')); insert into lab.assinado values (lab.cod('FORANT', 'BX'));
-- autorização com defeito: tem de ficar desligada sem e com a chave geral. Limpa as chaves no fim
create function lab.defeito(c text, m jsonb) returns boolean language plpgsql as $$ declare a text; b text; e text; begin
  perform lab.focar(c, 'a', m); a := lab.gr(c)->>'status'; perform lab.ligar(); b := lab.gr(c)->>'status'; e := lab.est(c);
  delete from pts_hml.config where chave like 'c8%'; return a = '409' and b = '409' and e ~ '^atribuida'; end $$;

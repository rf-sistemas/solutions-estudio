-- Rodadas DEPOIS de executada, sobre os ciclos já existentes. Ordens e fases passam pelas funções REAIS da Central; assinatura e trilha nativa são as simuladas.
set check_function_bodies = off;
create function lab.sit(c text) returns text language sql volatile as $$ select concat_ws(':', g->>'situacao', left(g->>'commit', 1)) || case when (g->>'dispensa')::boolean <> pts_hml.c8_dispensa(lab.tk(c)) then ' DIVERGE' else '' end from pts_hml.c8_vigente(lab.tk(c)) g $$;
create function lab.prazo(n text) returns void language sql as $$ insert into pts_hml.config values ('c8_curso_min', n::jsonb) on conflict (chave) do update set valor = excluded.valor $$;
create function lab.vence(c text, s text) returns void language plpgsql as $$ begin set local session_replication_role = replica; update pts_hml.ordens set expira_em = now() - interval '1 minute' where ordem_id = lab.cod(c, s); set local session_replication_role = origin; end $$;
-- a rodada como a D3 pediu: correção pedida, entrega nova, aprovação. Entre os passos, o motor e o vigia passam
create function lab.corrige(c text, s text, x text) returns void language sql as $$ select lab.concluiu(c, s, 'auditar', lab.parecer(c, s, 'CORRIGIR', x)) $$;
create function lab.nova(c text, s text, x text) returns void language sql as $$ select lab.concluiu(c, s, 'executar', lab.entrega(x)) $$;
create function lab.aprova(c text, s text, x text) returns void language sql as $$ select lab.concluiu(c, s, 'auditar', lab.parecer(c, s, 'APROVADO', x)) $$;
create function lab.nativos(d text default '2020-01-01T00:00:00Z', r text default 'rf-sistemas/solutions-estudio', l jsonb default 'true') returns void language sql as $$ insert into pts_hml.config values ('c8_nativos', jsonb_build_object('ligado', l, 'repos', jsonb_build_array(r), 'desde', d)) on conflict (chave) do update set valor = excluded.valor $$;
-- n passos do caminho geral, um por minuto: a vez roda com o relógio, então a bancada percorre todas as posições chamando o conciliador do candidato
create function lab.estados() returns text language sql volatile as $$ select string_agg(id || '=' || estado || ':' || seq, ' ' order by id) from pts_hml.tarefas $$;
-- CORREC: o ciclo nativo inteiro ANTES de gravar: entrega a → CORRIGIR → correção nativa, entrega b → APROVADO/apto
call lab.ciclo('CORREC', 'a', 'CORRIGIR', null, 'corrigir', 'corrigir'); call lab.feita('CORREC', 'CX', 'b');
call lab.outra('CORREC', 'DX', 'auditar', 'desenvolvedor-3', 'd3-hml', lab.parecer('CORREC', 'DX', 'APROVADO', 'b')); insert into lab.assinado values (lab.cod('CORREC', 'DX'));
insert into joana_memoria.retorno_ordens select lab.cod('CORREC', 'CX'), lab.fid('CORREC', 'BX'), intencao, 'dev1-claude', 'executar', 'correcao-1', repeat('a', 40), 'x' from joana_memoria.retorno_ordens where ordem_id = lab.cod('CORREC', 'BX');
insert into joana_memoria.retornos (atividade, intencao, protocolo, tarefa, ordem_codigo, agente, fase, em, origem, estado, decisao, codigo) select lab.fid('CORREC', z.s), r.intencao, r.protocolo, r.tarefa, lab.cod('CORREC', z.s), z.a, 'conclusao', now(), 'gatilho', z.e, z.d, z.c
  from joana_memoria.retornos r, (values ('CX', 'dev1-claude', 'feito', 'auditar', 'acionada'), ('DX', 'desenvolvedor-3', 'encerrado', 'concluir', 'apto')) z(s, a, e, d, c) where r.ordem_codigo = lab.cod('CORREC', 'AX');
insert into joana_memoria.retorno_ordens select lab.cod('CORREC', 'DX'), lab.fid('CORREC', 'CX'), intencao, 'desenvolvedor-3', 'auditar', 'auditoria-2', repeat('b', 40), 'x' from joana_memoria.retorno_ordens where ordem_id = lab.cod('CORREC', 'BX');

-- Ajudantes deste delta, sobre os casos de ../../rodada-nova/testes/10_casos.sql. A tabela fictícia de eventos ganha as duas horas que a real tem (d4_joana_estudio.sql, 919bde4).
set check_function_bodies = off;
alter table estudio_joana.eventos add column origem_em timestamptz not null default clock_timestamp(), add column em timestamptz not null default clock_timestamp();
-- mensagem do titular: escrita numa hora, lida pela Joana em outra
create function lab.msg(c text, n int, txt text, efeito text, escrita timestamptz, lida timestamptz, chegou timestamptz default null) returns void language sql as $$
  insert into estudio_joana.eventos values ('P-' || c, n, 'solicitante', 'mensagem_solicitante', txt, escrita, coalesce(chegou, escrita)); insert into joana_memoria.intencao_leituras values ('P-' || c, n, efeito, lida) $$;
-- só estas tarefas em cena: as outras saem da fila (dentro de transação desfeita)
create function lab.so(variadic cs text[]) returns void language plpgsql as $$ begin set local session_replication_role = replica; update pts_hml.tarefas set estado = 'cancelada' where id <> all (select lab.tk(c) from unnest(cs) c); set local session_replication_role = origin; end $$;
-- defeito plantado, só para as tarefas ou ordens citadas: 'foco' (avaliar tarefa a gravar), 'rodada' (avaliar rodada nova), 'parecer' (simular a da vez)
create function lab.quebra(onde text, variadic cs text[]) returns void language plpgsql as $$ declare f text; p text := case onde when 'foco' then 'c8_foco(text)' when 'rodada' then 'c8_rodada(text,boolean)' else 'c8_parecer(text,jsonb)' end; begin
  f := pg_get_functiondef(('pts_hml.' || p)::regprocedure);
  execute regexp_replace(f, E'\nbegin\n', format(E'\nbegin\n  if p_tarefa = any (%L::text[]) then raise exception ''defeito plantado''; end if;\n', (select array_agg(lab.tk(c)) from unnest(cs) c))); end $$;
create function lab.vez(c text) returns text language sql volatile as $$ select coalesce(v->>'vez', case when v ? 'erro' then 'erro' end, 'fora') from (select pts_hml.c8_nativos_vez(lab.tk(c)) as v) z $$;

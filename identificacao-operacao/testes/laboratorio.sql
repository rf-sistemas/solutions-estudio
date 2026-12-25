-- SÓ LABORATÓRIO: efeitos falsos no lugar de pts_hml.eventos, pts_hml.ordens e public.pts_hml_joana
create table joana_op.nota (id bigserial primary key, operacao bigint, alvo text not null, texto text not null, em timestamptz);
create table joana_op.ordem (id bigserial primary key, ordem_id text unique, operacao bigint, alvo text not null, texto text not null, em timestamptz);
create function joana_op.gravar_nota(o bigint, p_texto text, so_passo boolean default false, t timestamptz default clock_timestamp()) returns jsonb language plpgsql as $$ declare x joana_op.operacao; k bigint; begin
  x := joana_op.exigir(o); if x.passos ? 'nota' then k := (x.passos->>'nota')::bigint; else insert into joana_op.nota (operacao, alvo, texto, em) values (o, x.alvos[1], p_texto, t) returning id into k; end if;
  if so_passo then update joana_op.operacao set passos = passos || jsonb_build_object('nota', k) where id = o; return jsonb_build_object('nota', k); end if;
  return joana_op.concluir(o, jsonb_build_object('nota', k), t); end $$;
create function joana_op.emitir_ordem(o bigint, p_texto text, t timestamptz default clock_timestamp()) returns text language plpgsql as $$ declare x joana_op.operacao; begin
  x := joana_op.exigir(o); insert into joana_op.ordem (ordem_id, operacao, alvo, texto, em) values (x.reserva, o, x.alvos[1], p_texto, t) on conflict (ordem_id) do nothing; return x.reserva; end $$;
create or replace function joana_op.ordem_existe(p_id text) returns boolean language sql stable as $$ select exists (select 1 from joana_op.ordem where ordem_id = p_id) $$;
-- faz o papel do PTS: recusa como o real (devolve {erro}) e grava uma linha por chamada
create function public.pts_hml_joana(p_acao text, p jsonb default '{}') returns jsonb language plpgsql as $$ declare k bigint; begin
  if p->>'texto' = 'recuse' then return jsonb_build_object('erro','recusado pelo PTS'); end if;
  insert into joana_op.nota (alvo, texto, em) values (coalesce(p->>'tarefa', 'criar'), coalesce(p->>'texto', p->>'titulo', p->>'motivo'), clock_timestamp()) returning id into k; return jsonb_build_object('nota', k); end $$;

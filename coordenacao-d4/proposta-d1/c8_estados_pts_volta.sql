-- Volta de c8_estados_pts.sql: devolve o texto exato de registrar_evento e tira só o que ela criou. Rodar antes de d4_coordenacao_volta.sql.
begin;
do $$ declare d text := pg_get_functiondef('pts_hml.registrar_evento(text,text,integer,text,timestamp with time zone,jsonb,text)'::regprocedure);
  b text := $b$    if pts_hml.d4_c8_motivo(p_tarefa, para) is not null then return jsonb_build_object('status',409,'erro',pts_hml.d4_c8_motivo(p_tarefa, para)); end if;
$b$;
begin if position(b in d) > 0 then execute replace(d, b, ''); end if; end $$;
drop trigger if exists d4_c8_trava on pts_hml.eventos;
drop function if exists pts_hml.d4_c8_registrar(text), pts_hml.d4_c8_trava(), pts_hml.d4_c8_motivo(text, text), pts_hml.d4_c8_fatos(text);
commit;

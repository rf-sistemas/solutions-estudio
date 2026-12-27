-- Volta de c8_revisor.sql: devolve letra por letra c8_conciliar, motor_ciclo e vigia_sem_resposta e tira c8_dispensa.
-- Rodar ANTES de c8_fechamento_volta.sql. Estados já gravados ficam: são eventos da cadeia. Gerado por montar.py: não editar à mão.
-- CUIDADO: tarefa já dispensada volta a ser cobrada, e o vigia aciona o revisor em até 5 min. Por isso a volta recusa se houver alguma.
-- Para voltar assim mesmo, na mesma sessão, antes deste arquivo:  set c8.aceita_acordar = 'sim';
begin;
do $c8$ declare d text; q text; r record; begin
  select string_agg(f.nome || ' (lido: ' || coalesce(md5(p.prosrc), 'ausente') || ')', '; ') into q from (values
    ('pts_hml.c8_conciliar(text,boolean,boolean)', array['0ea2ed707c41b45f7820eed1274b33ab'], 'plpgsql v invoker search_path=pts_hml, extensions, pg_temp'),
    ('pts_hml.motor_ciclo()', array['b9cc11492cfa70ece9462b69ff51b148', '2501373d63decd32b752cf719332655c'], 'plpgsql v definer search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml.vigia_sem_resposta()', array['42b89d67ae2be313435dc3beceb11279'], 'plpgsql v definer search_path=pts_hml, pg_temp')) f(nome, m, a)
    left join pg_proc p on p.oid = to_regprocedure(f.nome) left join pg_language l on l.oid = p.prolang
   where (md5(p.prosrc) = any (f.m) and concat_ws(' ', l.lanname, p.provolatile::text, case when p.prosecdef then 'definer' else 'invoker' end, array_to_string(p.proconfig, ';')) = f.a
     and pg_get_userbyid(p.proowner) = current_user) is not true;
  if q is not null then raise exception 'C-8 revisor: o que está instalado não é este delta: %. Nada mudou', q; end if;
  select string_agg(id, ', ' order by id) into q from pts_hml.tarefas where estado = 'executada' and pts_hml.c8_dispensa(id);
  if q is not null and current_setting('c8.aceita_acordar', true) is distinct from 'sim' then raise exception 'C-8 revisor: a volta faria o vigia acionar o revisor de %. Nada mudou', q; end if;
  for r in select * from (values
    (1, 'pts_hml.c8_conciliar(text,boolean,boolean)', $t$when acorda is not null and p_acorda_revisor is not true and foco is null then$t$, $t$when acorda is not null and p_acorda_revisor is not true then$t$),
    (2, 'pts_hml.c8_conciliar(text,boolean,boolean)', $t$encerrado = 'C-8: retido, ' || coalesce('parecer nativo ' || (pa#>>'{parecer,ordem}') || ' fase ' || (pa#>>'{parecer,fase}') || ' sha256 ' || (pa#>>'{parecer,fase_sha256}') || ' da entrega ' || o.ordem_id, 'conciliado sem aceite para acionar ' || c.agente)
$t$, $t$encerrado = 'C-8: retido, conciliado sem aceite para acionar ' || c.agente
$t$),
    (3, 'pts_hml.c8_conciliar(text,boolean,boolean)', $t$  if foco is not null and p_acorda_revisor is not true and t.revisor is not null and not pts_hml.c8_dispensa(p_tarefa) then
    raise exception 'C-8: a dispensa do revisor não se confirmou. Nada foi gravado' using errcode = 'C8F01'; end if;
  -- o passo seguinte é só informado,$t$, $t$  -- o passo seguinte é só informado,$t$),
    (4, 'pts_hml.motor_ciclo()', $t$motivo = 'agente_parado' and decidido_em is null) and not pts_hml.c8_dispensa(r.tarefa) then$t$, $t$motivo = 'agente_parado' and decidido_em is null) then$t$),
    (5, 'pts_hml.vigia_sem_resposta()', $t$    continue when r.recebido_em > now() - make_interval(mins => espera);
    continue when pts_hml.c8_dispensa(r.tarefa);
$t$, $t$    continue when r.recebido_em > now() - make_interval(mins => espera);
$t$)) z(n, f, de, para) order by n loop
    d := pg_get_functiondef(r.f::regprocedure);
    if length(d) - length(replace(d, r.de, '')) <> length(r.de) then raise exception 'C-8 revisor: trecho % não está uma única vez em %. Nada mudou', r.n, r.f; end if;
    execute replace(d, r.de, r.para);
  end loop;
  select string_agg(f.nome || ' (lido: ' || coalesce(md5(p.prosrc), 'ausente') || ')', '; ') into q from (values
    ('pts_hml.c8_conciliar(text,boolean,boolean)', array['283041e7607d06bba0bec666877457c7'], 'plpgsql v invoker search_path=pts_hml, extensions, pg_temp'),
    ('pts_hml.motor_ciclo()', array['3a960ad7eb472a352aa37f1c018f349a', '2178306662b498e8b29cf3cd003dbb7a'], 'plpgsql v definer search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml.vigia_sem_resposta()', array['04bc21d20f93f7475f3eeb92b238eae0'], 'plpgsql v definer search_path=pts_hml, pg_temp')) f(nome, m, a)
    left join pg_proc p on p.oid = to_regprocedure(f.nome) left join pg_language l on l.oid = p.prolang
   where (md5(p.prosrc) = any (f.m) and concat_ws(' ', l.lanname, p.provolatile::text, case when p.prosecdef then 'definer' else 'invoker' end, array_to_string(p.proconfig, ';')) = f.a
     and pg_get_userbyid(p.proowner) = current_user) is not true;
  if q is not null then raise exception 'C-8 revisor: a volta não devolveu o corpo de antes: %. Nada mudou', q; end if;
end $c8$;
drop function pts_hml.c8_dispensa(text);
commit;

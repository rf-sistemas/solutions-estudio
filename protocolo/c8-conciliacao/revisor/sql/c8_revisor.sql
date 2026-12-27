-- C-8 · revisor legado: a entrega aprovada pela auditoria nativa não aciona, não reabre e não cobra o revisor da tarefa
-- ORD-20261227-WRCSGYQ8 · TSK-20261223-PJCHZD. PROPOSTA, NÃO APLICADA. Exige o C-8 focal de 8f54d986. Gerado por montar.py: não editar à mão.
-- INERTE ao instalar: sem tarefa gravada pela autorização focal, motor e vigia fazem o mesmo de antes. Não cria chave, permissão, tabela nem gatilho.
begin;
do $c8$ declare q text; begin
  if to_regprocedure('pts_hml.c8_dispensa(text)') is not null then raise exception 'C-8 revisor: já instalado. Nada foi aplicado'; end if;
  if exists (select 1 from pts_hml.config where chave = 'c8_focal') then raise exception 'C-8 revisor: há autorização focal gravada (c8_focal). Nada foi aplicado: a instalação tem de nascer desligada'; end if;
  select string_agg(f.nome || ' (lido: ' || coalesce(md5(p.prosrc), 'ausente') || ')', '; ') into q from (values
    ('pts_hml.c8_conciliar(text,boolean,boolean)', array['283041e7607d06bba0bec666877457c7'], 'plpgsql v invoker search_path=pts_hml, extensions, pg_temp'),
    ('pts_hml.motor_ciclo()', array['3a960ad7eb472a352aa37f1c018f349a', '2178306662b498e8b29cf3cd003dbb7a'], 'plpgsql v definer search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml.vigia_sem_resposta()', array['04bc21d20f93f7475f3eeb92b238eae0'], 'plpgsql v definer search_path=pts_hml, pg_temp')) f(nome, m, a)
    left join pg_proc p on p.oid = to_regprocedure(f.nome) left join pg_language l on l.oid = p.prolang
   where (md5(p.prosrc) = any (f.m) and concat_ws(' ', l.lanname, p.provolatile::text, case when p.prosecdef then 'definer' else 'invoker' end, array_to_string(p.proconfig, ';')) = f.a
     and pg_get_userbyid(p.proowner) = current_user) is not true;
  if q is not null then raise exception 'C-8 revisor: corpo, atributo ou dono não é o conferido: %. Nada foi aplicado', q; end if;
end $c8$;

-- ---------- NOVO · c8_dispensa: esta entrega já foi conferida pela auditoria nativa? ----------
-- Só leitura. O motor (aviso de agente parado) e o vigia (reabertura do item) perguntam aqui antes de cobrar o revisor da tarefa.
-- Verdadeira só com TUDO isto: tarefa em "executada"; o item mais novo do revisor é o que c8_conciliar reteve citando ESTE parecer (o item
-- recebido é imutável e a etiqueta só nasce lá: o executor não consegue forjar); o evento da cadeia cita as mesmas duas fases; e a Central
-- ainda confirma as duas: últimas conclusões das ordens, hash conferido, APROVADO, sem ordem de execução ou auditoria mais nova.
-- Não depende de c8_focal, que vence e é retirada, nem da nativa. Qualquer dúvida ou erro = falsa = a cobrança de antes. Nunca derruba o motor.
create function pts_hml.c8_dispensa(p_tarefa text) returns boolean language plpgsql stable security invoker set search_path = pts_hml, extensions, pg_temp as $$
declare t pts_hml.tarefas; m text[]; obs text; a pts_hml.ordens; x pts_hml.ordens; fa pts_hml.ordem_atividade; fx pts_hml.ordem_atividade;
begin
  select * into t from pts_hml.tarefas where id = p_tarefa;
  if t.estado is distinct from 'executada' or t.revisor is null then return false; end if;
  select regexp_match(c.encerrado, '^C-8: retido, parecer nativo (ORD-[0-9]{8}-[0-9A-Z]{8}) fase ([0-9]{1,18}) sha256 ([0-9a-f]{64}) da entrega (ORD-[0-9]{8}-[0-9A-Z]{8})$') into m
    from pts_hml.caixa c where c.tarefa = p_tarefa and c.agente = t.revisor and c.motivo <> 'informar' order by c.id desc limit 1;
  if m is null then return false; end if;
  select * into a from pts_hml.ordens where ordem_id = m[1] and tarefa = p_tarefa and tipo = 'auditar' and estado = 'concluida';
  select * into x from pts_hml.ordens where ordem_id = m[4] and tarefa = p_tarefa and tipo = 'executar' and estado = 'concluida';
  select * into fa from pts_hml.ordem_atividade where ordem = a.id and fase = 'conclusao' order by id desc limit 1;
  select * into fx from pts_hml.ordem_atividade where ordem = x.id and fase = 'conclusao' order by id desc limit 1;
  if fa.id is null or fx.id is null or (fa.id::text, fa.hash) is distinct from (m[2], m[3]) or fa.id < fx.id or fa.detalhe !~ '^\s*PARECER:[ \t]*APROVADO[ \t]' then return false; end if;
  if exists (select 1 from pts_hml.ordem_atividade f where f.id in (fa.id, fx.id) and f.hash is distinct from encode(extensions.digest(coalesce(f.hash_anterior, 'PTS-FASE/1') || '|' || f.ordem || '|' || f.agente || '|' || f.fase
       || '|' || coalesce(f.detalhe, '') || '|' || coalesce(f.sessao, '') || '|' || f.por || '|' || to_char(f.em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'sha256'), 'hex')) then return false; end if;
  if exists (select 1 from pts_hml.ordens o where o.tarefa = p_tarefa and o.tipo in ('executar', 'auditar') and o.id > x.id and o.id <> a.id and o.estado not in ('cancelada', 'recusada')) then return false; end if;
  select v.dados->>'obs' into obs from pts_hml.eventos v where v.tarefa = p_tarefa and v.tipo = 'estado' order by v.seq desc limit 1;
  return coalesce(strpos(obs, 'fase ' || fx.id || ' sha256 ' || fx.hash || ';') > 0 and strpos(obs, 'na ordem ' || a.ordem_id || ', fase ' || fa.id || ' sha256 ' || fa.hash || ',') > 0, false);
exception when others then return false;   -- o motor atende todas as tarefas: um defeito aqui não pode pará-lo
end $$;
revoke all on function pts_hml.c8_dispensa(text) from public, anon, authenticated, service_role;

-- ---------- cinco trechos em três funções; o resto de cada corpo, o dono e as permissões ficam como estão ----------
do $c8$ declare d text; q text; r record; begin
  for r in select * from (values
    (1, 'pts_hml.c8_conciliar(text,boolean,boolean)', $t$when acorda is not null and p_acorda_revisor is not true then$t$, $t$when acorda is not null and p_acorda_revisor is not true and foco is null then$t$),
    (2, 'pts_hml.c8_conciliar(text,boolean,boolean)', $t$encerrado = 'C-8: retido, conciliado sem aceite para acionar ' || c.agente
$t$, $t$encerrado = 'C-8: retido, ' || coalesce('parecer nativo ' || (pa#>>'{parecer,ordem}') || ' fase ' || (pa#>>'{parecer,fase}') || ' sha256 ' || (pa#>>'{parecer,fase_sha256}') || ' da entrega ' || o.ordem_id, 'conciliado sem aceite para acionar ' || c.agente)
$t$),
    (3, 'pts_hml.c8_conciliar(text,boolean,boolean)', $t$  -- o passo seguinte é só informado,$t$, $t$  if foco is not null and p_acorda_revisor is not true and t.revisor is not null and not pts_hml.c8_dispensa(p_tarefa) then
    raise exception 'C-8: a dispensa do revisor não se confirmou. Nada foi gravado' using errcode = 'C8F01'; end if;
  -- o passo seguinte é só informado,$t$),
    (4, 'pts_hml.motor_ciclo()', $t$motivo = 'agente_parado' and decidido_em is null) then$t$, $t$motivo = 'agente_parado' and decidido_em is null) and not pts_hml.c8_dispensa(r.tarefa) then$t$),
    (5, 'pts_hml.vigia_sem_resposta()', $t$    continue when r.recebido_em > now() - make_interval(mins => espera);
$t$, $t$    continue when r.recebido_em > now() - make_interval(mins => espera);
    continue when pts_hml.c8_dispensa(r.tarefa);
$t$)) z(n, f, de, para) order by n loop
    d := pg_get_functiondef(r.f::regprocedure);
    if length(d) - length(replace(d, r.de, '')) <> length(r.de) then raise exception 'C-8 revisor: trecho % não está uma única vez em %. Nada mudou', r.n, r.f; end if;
    execute replace(d, r.de, r.para);
  end loop;
  select string_agg(f.nome || ' (lido: ' || coalesce(md5(p.prosrc), 'ausente') || ')', '; ') into q from (values
    ('pts_hml.c8_conciliar(text,boolean,boolean)', array['0ea2ed707c41b45f7820eed1274b33ab'], 'plpgsql v invoker search_path=pts_hml, extensions, pg_temp'),
    ('pts_hml.motor_ciclo()', array['b9cc11492cfa70ece9462b69ff51b148', '2501373d63decd32b752cf719332655c'], 'plpgsql v definer search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml.vigia_sem_resposta()', array['42b89d67ae2be313435dc3beceb11279'], 'plpgsql v definer search_path=pts_hml, pg_temp')) f(nome, m, a)
    left join pg_proc p on p.oid = to_regprocedure(f.nome) left join pg_language l on l.oid = p.prolang
   where (md5(p.prosrc) = any (f.m) and concat_ws(' ', l.lanname, p.provolatile::text, case when p.prosecdef then 'definer' else 'invoker' end, array_to_string(p.proconfig, ';')) = f.a
     and pg_get_userbyid(p.proowner) = current_user) is not true;
  if q is not null then raise exception 'C-8 revisor: o resultado não é o esperado: %. Nada foi aplicado', q; end if;
end $c8$;
commit;

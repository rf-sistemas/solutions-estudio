-- Volta de c8_rodada_nova.sql: devolve letra por letra c8_dispensa (58fa2e0) e c8_foco (8f54d986) e retira as 3 funções novas. Rodar ANTES das outras voltas do C-8. Gerado por montar.py: não editar à mão.
-- Se houver agenda chamando c8_nativos_passo, retirar antes. Notas de rodada já gravadas ficam na cadeia.
-- Se alguma tarefa perder a dispensa com o corpo antigo, recusa e diz qual: o vigia acionaria o revisor em até 5 min.
-- Para voltar assim mesmo, na mesma sessão, antes deste arquivo:  set c8.aceita_acordar = 'sim';
begin;
do $c8$ declare q text; begin
  if exists (select 1 from pts_hml.config where chave in ('c8_focal', 'c8_estados_central', 'c8_nativos')) then raise exception 'C-8 rodada nova: há chave do C-8 ligada. Nada mudou: rodar com as chaves ausentes'; end if;
  select string_agg(f.nome || ' (lido: ' || concat_ws(' ', coalesce(md5(p.prosrc), 'ausente'), 'dono=' || pg_get_userbyid(p.proowner), 'acl=' || coalesce(p.proacl::text, 'padrão')) || ')', '; ') into q from (values
    ('pts_hml.c8_dispensa(text)', array['9e9d137f6b28aeb83f0025931e83e040'], 'plpgsql s invoker search_path=pts_hml, extensions, pg_temp', 'boolean', true),
    ('pts_hml.c8_foco(text)', array['155e8695c9c054adca150446091b7788'], 'plpgsql s invoker search_path=pg_catalog, pg_temp', 'jsonb', true),
    ('pts_hml.c8_vigente(text)', array['a83d3826c3b3a07139237d59a6fed319'], 'plpgsql s invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.c8_rodada(text,boolean)', array['138e1a67f37e7ae238957f5b0d1aec01'], 'plpgsql v invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.c8_nativos_passo()', array['3313d3e23c0bcb759b450b0140c4d2ea'], 'plpgsql v invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.c8_conciliar(text,boolean,boolean)', array['0ea2ed707c41b45f7820eed1274b33ab'], 'plpgsql v invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.c8_parecer(text,jsonb)', array['9352b4334cba5a56d8c75e1552236a2b'], 'plpgsql s invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.motor_ciclo()', array['2501373d63decd32b752cf719332655c', 'b9cc11492cfa70ece9462b69ff51b148'], 'plpgsql v definer search_path=pts_hml, extensions, pg_catalog', 'jsonb', false),
    ('pts_hml.vigia_sem_resposta()', array['42b89d67ae2be313435dc3beceb11279'], 'plpgsql v definer search_path=pts_hml, pg_temp', 'jsonb', false)) f(nome, m, a, ret, fechada)
    left join pg_proc p on p.oid = to_regprocedure(f.nome) left join pg_language l on l.oid = p.prolang
   where (md5(p.prosrc) = any (f.m) and p.proowner = (select oid from pg_roles where rolname = current_user) and not p.proisstrict and not p.proleakproof and p.proparallel = 'u' and p.prokind = 'f' and not p.proretset
     and p.prorettype = f.ret::regtype and concat_ws(' ', l.lanname, p.provolatile::text, case when p.prosecdef then 'definer' else 'invoker' end, array_to_string(p.proconfig, ';')) = f.a
     and not exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) g where g.grantee <> p.proowner and (f.fechada or g.grantee = 0 or g.grantee::regrole::text in ('anon', 'authenticated')))) is not true;
  if q is not null then raise exception 'C-8 rodada nova: o que está instalado não é este delta: %. Nada mudou', q; end if;
  perform set_config('c8.dispensadas', coalesce((select string_agg(id, ', ' order by id) from pts_hml.tarefas where estado = 'executada' and pts_hml.c8_dispensa(id)), ''), true);
end $c8$;
create or replace function pts_hml.c8_dispensa(p_tarefa text) returns boolean language plpgsql stable security invoker set search_path = pts_hml, extensions, pg_temp as $$
declare t pts_hml.tarefas; m text[]; obs text; a pts_hml.ordens; x pts_hml.ordens; fa pts_hml.ordem_atividade; fx pts_hml.ordem_atividade; r record;
  entrega constant text := '^[ \t]*ENTREGA:[ \t]*repo=([\w.-]+/[\w.-]+)[ \t]+ramo=(\S+)[ \t]+commit=([0-9a-f]{40})[ \t\r]*$';
begin
  select * into t from pts_hml.tarefas where id = p_tarefa;
  if t.estado is distinct from 'executada' or t.revisor is null then return false; end if;
  select regexp_match(c.encerrado, '^C-8: retido, parecer nativo (ORD-[0-9]{8}-[0-9A-Z]{8}) fase ([0-9]{1,18}) sha256 ([0-9a-f]{64}) da entrega (ORD-[0-9]{8}-[0-9A-Z]{8})$') into m
    from pts_hml.caixa c where c.tarefa = p_tarefa and c.agente = t.revisor and c.motivo <> 'informar' order by c.id desc limit 1;
  if m is null then return false; end if;
  select * into a from pts_hml.ordens where ordem_id = m[1] and tarefa = p_tarefa and tipo = 'auditar' and estado = 'concluida';
  select * into x from pts_hml.ordens where ordem_id = m[4] and tarefa = p_tarefa and tipo = 'executar' and estado = 'concluida';
  select * into fa from pts_hml.ordem_atividade where ordem = a.id and fase = 'conclusao' and id = m[2]::bigint;   -- a fase citada; parecer refeito depois é fato novo
  select * into fx from pts_hml.ordem_atividade where ordem = x.id and fase = 'conclusao' order by id desc limit 1;
  if fa.id is null or fx.id is null or fa.hash is distinct from m[3] or fa.id < fx.id or fa.detalhe !~ '^\s*PARECER:[ \t]*APROVADO[ \t]' then return false; end if;
  if exists (select 1 from pts_hml.ordem_atividade f where f.id in (fa.id, fx.id) and f.hash is distinct from encode(extensions.digest(coalesce(f.hash_anterior, 'PTS-FASE/1') || '|' || f.ordem || '|' || f.agente || '|' || f.fase
       || '|' || coalesce(f.detalhe, '') || '|' || coalesce(f.sessao, '') || '|' || f.por || '|' || to_char(f.em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'sha256'), 'hex')) then return false; end if;
  select v.dados->>'obs' into obs from pts_hml.eventos v where v.tarefa = p_tarefa and v.tipo = 'estado' order by v.seq desc limit 1;
  if (strpos(obs, 'fase ' || fx.id || ' sha256 ' || fx.hash || ';') > 0 and strpos(obs, 'na ordem ' || a.ordem_id || ', fase ' || fa.id || ' sha256 ' || fa.hash || ',') > 0) is not true then return false; end if;
  -- fatos posteriores, do mais novo ao mais velho: conclusão com hash e selo conferidos, gravada pelo próprio agente da ordem
  for r in select o.ordem_id, o.tipo, f.detalhe from pts_hml.ordens o join pts_hml.ordem_atividade f on f.ordem = o.id and f.fase = 'conclusao' and f.agente = o.para
      where o.tarefa = p_tarefa and o.id > x.id and o.estado not in ('cancelada', 'recusada')
        and (o.tipo = 'executar' or (o.tipo = 'auditar' and f.id > fa.id and o.para in (a.para, pts_hml.cfg('agente_auditoria') #>> '{}')))
        and exists (select 1 from pts_hml.emissores s where s.id = f.por and o.para = any (s.agentes) and (o.tipo = 'executar' or not x.para = any (s.agentes)))
        and o.selo = pts_hml._selo_ordem(o)
        and f.hash = encode(extensions.digest(coalesce(f.hash_anterior, 'PTS-FASE/1') || '|' || f.ordem || '|' || f.agente || '|' || f.fase
          || '|' || coalesce(f.detalhe, '') || '|' || coalesce(f.sessao, '') || '|' || f.por || '|' || to_char(f.em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'sha256'), 'hex')
      order by o.tipo = 'executar' desc, f.id desc loop
    if r.tipo = 'executar' then   -- entrega nova: a aprovada deixou de ser a que vale. Sem uma única linha ENTREGA, não é entrega
      if (select count(*) from regexp_matches(r.detalhe, entrega, 'gn')) = 1 then return false; end if;
      continue;
    end if;
    -- parecer posterior: cabeçalho único, desta ordem e do commit desta entrega; o mais novo que for autêntico decide
    m := regexp_match(r.detalhe, '^\s*PARECER:[ \t]*(APROVADO|CORRIGIR)[ \t]+ordem=(\S+)[ \t]+commit=([0-9a-f]{40})[ \t]+parecer=([\w.-]+/[\w.-]+@[0-9a-f]{40}/\S+)[ \t]+sha256=([0-9a-f]{64})(?:\s|$)');
    continue when m is null or array_length(string_to_array(r.detalhe, 'PARECER:'), 1) <> 2 or m[2] <> r.ordem_id or m[3] is distinct from (regexp_match(fx.detalhe, entrega, 'n'))[3];
    -- só o "não" explícito da Central descarta o parecer; sem resposta sobre a assinatura, um CORRIGIR conta
    continue when (public.pts_central_d4('parecer_autenticado', jsonb_build_object('codigo', r.ordem_id))->>'autenticado')::boolean is false;
    return m[1] = 'APROVADO';
  end loop;
  return true;
exception when others then return false;   -- o motor atende todas as tarefas: um defeito aqui não pode pará-lo
end $$;
create or replace function pts_hml.c8_foco(p_tarefa text) returns jsonb language sql stable security invoker set search_path = pg_catalog, pg_temp as $$
  -- c8_conciliar depende desta função: por este comentário, c8_conciliacao_volta.sql a acha "em uso" e recusa enquanto este delta não voltar
  select v from (select c.valor -> p_tarefa as v from pts_hml.config c where c.chave = 'c8_focal') x
   where jsonb_typeof(v) = 'object' and v->>'ordem' ~ '^ORD-[0-9]{8}-[0-9A-Z]{8}$' and v->>'auditoria' ~ '^ORD-[0-9]{8}-[0-9A-Z]{8}$'
     and v->>'repo' ~ '^[\w.-]+/[\w.-]+$' and v->>'commit' ~ '^[0-9a-f]{40}$'
     and case when v->>'ate' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$' then (v->>'ate')::timestamptz > now() and (v->>'ate')::timestamptz <= now() + interval '24 hours' else false end $$;
drop function pts_hml.c8_nativos_passo(); drop function pts_hml.c8_rodada(text, boolean); drop function pts_hml.c8_vigente(text);
do $c8$ declare q text; begin
  select string_agg(f.nome || ' (lido: ' || concat_ws(' ', coalesce(md5(p.prosrc), 'ausente'), 'dono=' || pg_get_userbyid(p.proowner), 'acl=' || coalesce(p.proacl::text, 'padrão')) || ')', '; ') into q from (values
    ('pts_hml.c8_dispensa(text)', array['b6817eb253d0623a64fb93132049c024'], 'plpgsql s invoker search_path=pts_hml, extensions, pg_temp', 'boolean', true),
    ('pts_hml.c8_foco(text)', array['166397a46b8da13925681726c5e1ffa4'], 'sql s invoker search_path=pg_catalog, pg_temp', 'jsonb', true),
    ('pts_hml.c8_conciliar(text,boolean,boolean)', array['0ea2ed707c41b45f7820eed1274b33ab'], 'plpgsql v invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.c8_parecer(text,jsonb)', array['9352b4334cba5a56d8c75e1552236a2b'], 'plpgsql s invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.motor_ciclo()', array['2501373d63decd32b752cf719332655c', 'b9cc11492cfa70ece9462b69ff51b148'], 'plpgsql v definer search_path=pts_hml, extensions, pg_catalog', 'jsonb', false),
    ('pts_hml.vigia_sem_resposta()', array['42b89d67ae2be313435dc3beceb11279'], 'plpgsql v definer search_path=pts_hml, pg_temp', 'jsonb', false)) f(nome, m, a, ret, fechada)
    left join pg_proc p on p.oid = to_regprocedure(f.nome) left join pg_language l on l.oid = p.prolang
   where (md5(p.prosrc) = any (f.m) and p.proowner = (select oid from pg_roles where rolname = current_user) and not p.proisstrict and not p.proleakproof and p.proparallel = 'u' and p.prokind = 'f' and not p.proretset
     and p.prorettype = f.ret::regtype and concat_ws(' ', l.lanname, p.provolatile::text, case when p.prosecdef then 'definer' else 'invoker' end, array_to_string(p.proconfig, ';')) = f.a
     and not exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) g where g.grantee <> p.proowner and (f.fechada or g.grantee = 0 or g.grantee::regrole::text in ('anon', 'authenticated')))) is not true;
  if q is not null then raise exception 'C-8 rodada nova: a volta não devolveu o de antes: %. Nada mudou', q; end if;
  select string_agg(i, ', ') into q from unnest(string_to_array(current_setting('c8.dispensadas'), ', ')) i where not pts_hml.c8_dispensa(i);
  if q is not null and current_setting('c8.aceita_acordar', true) is distinct from 'sim' then raise exception 'C-8 rodada nova: a volta faria o vigia acionar o revisor de %. Nada mudou', q; end if;
end $c8$;
commit;

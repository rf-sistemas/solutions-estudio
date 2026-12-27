-- Conferência SÓ LEITURA. Gerado por montar.py: não editar à mão. Rodar com o mesmo usuário que vai instalar.
-- ANTES de instalar: linhas "antes:", "ausente:", "chave:", "agenda:" e "eventos:" todas true. DEPOIS: "depois:", "chave:", "agenda:" e "eventos:" todas true. Qualquer outra coisa: parar e trazer a coluna lido.
-- As linhas "dispensada:" só informam as tarefas dispensadas hoje: têm de ser as mesmas antes e depois.
select 'antes: ' || f.nome as item, (md5(p.prosrc) = any (f.m) and p.proowner = (select oid from pg_roles where rolname = current_user) and not p.proisstrict and not p.proleakproof and p.proparallel = 'u' and p.prokind = 'f' and not p.proretset
     and p.prorettype = f.ret::regtype and concat_ws(' ', l.lanname, p.provolatile::text, case when p.prosecdef then 'definer' else 'invoker' end, array_to_string(p.proconfig, ';')) = f.a
     and not exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) g where g.grantee <> p.proowner and (f.fechada or g.grantee = 0 or g.grantee::regrole::text in ('anon', 'authenticated')))) is true as ok, concat_ws(' ', coalesce(md5(p.prosrc), 'ausente'), 'dono=' || pg_get_userbyid(p.proowner), 'acl=' || coalesce(p.proacl::text, 'padrão')) as lido
  from (values
    ('pts_hml.c8_vigente(text)', array['a83d3826c3b3a07139237d59a6fed319'], 'plpgsql s invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.c8_rodada(text,boolean)', array['138e1a67f37e7ae238957f5b0d1aec01'], 'plpgsql v invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.c8_nativos_passo()', array['3313d3e23c0bcb759b450b0140c4d2ea'], 'plpgsql v invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.c8_dispensa(text)', array['9e9d137f6b28aeb83f0025931e83e040'], 'plpgsql s invoker search_path=pts_hml, extensions, pg_temp', 'boolean', true),
    ('pts_hml.c8_foco(text)', array['155e8695c9c054adca150446091b7788'], 'plpgsql s invoker search_path=pg_catalog, pg_temp', 'jsonb', true),
    ('pts_hml.c8_conciliar(text,boolean,boolean)', array['0ea2ed707c41b45f7820eed1274b33ab'], 'plpgsql v invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.c8_parecer(text,jsonb)', array['9352b4334cba5a56d8c75e1552236a2b'], 'plpgsql s invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.motor_ciclo()', array['2501373d63decd32b752cf719332655c', 'b9cc11492cfa70ece9462b69ff51b148'], 'plpgsql v definer search_path=pts_hml, extensions, pg_catalog', 'jsonb', false),
    ('pts_hml.vigia_sem_resposta()', array['42b89d67ae2be313435dc3beceb11279'], 'plpgsql v definer search_path=pts_hml, pg_temp', 'jsonb', false)) f(nome, m, a, ret, fechada)
    left join pg_proc p on p.oid = to_regprocedure(f.nome) left join pg_language l on l.oid = p.prolang union all
select 'depois: ' || f.nome as item, (md5(p.prosrc) = any (f.m) and p.proowner = (select oid from pg_roles where rolname = current_user) and not p.proisstrict and not p.proleakproof and p.proparallel = 'u' and p.prokind = 'f' and not p.proretset
     and p.prorettype = f.ret::regtype and concat_ws(' ', l.lanname, p.provolatile::text, case when p.prosecdef then 'definer' else 'invoker' end, array_to_string(p.proconfig, ';')) = f.a
     and not exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) g where g.grantee <> p.proowner and (f.fechada or g.grantee = 0 or g.grantee::regrole::text in ('anon', 'authenticated')))) is true as ok, concat_ws(' ', coalesce(md5(p.prosrc), 'ausente'), 'dono=' || pg_get_userbyid(p.proowner), 'acl=' || coalesce(p.proacl::text, 'padrão')) as lido
  from (values
    ('pts_hml.c8_vigente(text)', array['cce0960bd0030b6fd6d44a8903c538f5'], 'plpgsql s invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.c8_rodada(text,boolean)', array['333d080edcbf8b3bec7ab13cb03ff78c'], 'plpgsql v invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.c8_nativos_passo()', array['9945340288a23bbcec34db7ae8ff1405'], 'plpgsql v invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.c8_nativos_vez(text)', array['0495044d02777d9b09c1a374395428e0'], 'plpgsql s invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.c8_dispensa(text)', array['9e9d137f6b28aeb83f0025931e83e040'], 'plpgsql s invoker search_path=pts_hml, extensions, pg_temp', 'boolean', true),
    ('pts_hml.c8_foco(text)', array['155e8695c9c054adca150446091b7788'], 'plpgsql s invoker search_path=pg_catalog, pg_temp', 'jsonb', true),
    ('pts_hml.c8_conciliar(text,boolean,boolean)', array['0ea2ed707c41b45f7820eed1274b33ab'], 'plpgsql v invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.c8_parecer(text,jsonb)', array['9352b4334cba5a56d8c75e1552236a2b'], 'plpgsql s invoker search_path=pts_hml, extensions, pg_temp', 'jsonb', true),
    ('pts_hml.motor_ciclo()', array['2501373d63decd32b752cf719332655c', 'b9cc11492cfa70ece9462b69ff51b148'], 'plpgsql v definer search_path=pts_hml, extensions, pg_catalog', 'jsonb', false),
    ('pts_hml.vigia_sem_resposta()', array['42b89d67ae2be313435dc3beceb11279'], 'plpgsql v definer search_path=pts_hml, pg_temp', 'jsonb', false)) f(nome, m, a, ret, fechada)
    left join pg_proc p on p.oid = to_regprocedure(f.nome) left join pg_language l on l.oid = p.prolang union all
select 'ausente: ' || k, to_regprocedure(k) is null, coalesce(to_regprocedure(k)::text, 'ausente') from unnest(array['pts_hml.c8_nativos_vez(text)']) k union all
select 'chave: ausente ' || k, not exists (select 1 from pts_hml.config where chave = k), coalesce((select valor::text from pts_hml.config where chave = k), 'ausente') from unnest(array['c8_focal', 'c8_estados_central', 'c8_nativos', 'c8_curso_min']) k union all
select 'agenda: passo geral fora do cron', not exists (select 1 from cron.job where command ~ 'c8_nativos_passo'), (select count(*)::text from cron.job where command ~ 'c8_nativos_passo') union all
select 'eventos: colunas e leitura', coalesce((select count(*) = 4 from pg_attribute a where a.attrelid = to_regclass('estudio_joana.eventos') and not a.attisdropped and (a.attname::text, a.atttypid::regtype::text) in (('protocolo', 'text'), ('seq', 'bigint'), ('origem_em', 'timestamp with time zone'), ('em', 'timestamp with time zone')))
     and has_table_privilege(to_regclass('estudio_joana.eventos'), 'select') and not row_security_active(to_regclass('estudio_joana.eventos')), false), coalesce(to_regclass('estudio_joana.eventos')::text, 'ausente') union all
select 'dispensada: ' || t.id, true, t.estado from pts_hml.tarefas t where t.estado = 'executada' and pts_hml.c8_dispensa(t.id)
order by 1;

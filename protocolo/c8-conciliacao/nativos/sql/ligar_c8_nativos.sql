-- LIGA o caminho geral: a partir daqui o banco GRAVA SOZINHO, uma tarefa por minuto. SÓ com parecer do D3 e autorização específica do Renato. Gerado por montar.py: não editar à mão.
-- Só entram entregas concluídas DEPOIS desta hora, do repositório abaixo. Recusa com chave do C-8 já presente, com o passo já agendado ou se o instalado não for exatamente c8_nativos.sql. Tudo ou nada.
begin;
do $c8$ declare q text; begin
  if exists (select 1 from pts_hml.config where chave in ('c8_focal', 'c8_estados_central', 'c8_nativos')) then raise exception 'C-8 nativos: há chave do C-8 ligada. Nada mudou: rodar com as chaves ausentes'; end if;
  if exists (select 1 from cron.job where command ~ 'c8_nativos_passo') then raise exception 'C-8 nativos: o passo geral está agendado. Nada mudou: retirar a agenda antes'; end if;
  if not coalesce((select count(*) = 4 from pg_attribute a where a.attrelid = to_regclass('estudio_joana.eventos') and not a.attisdropped and (a.attname::text, a.atttypid::regtype::text) in (('protocolo', 'text'), ('seq', 'bigint'), ('origem_em', 'timestamp with time zone'), ('em', 'timestamp with time zone')))
     and has_table_privilege(to_regclass('estudio_joana.eventos'), 'select') and not row_security_active(to_regclass('estudio_joana.eventos')), false) then raise exception 'C-8 nativos: estudio_joana.eventos não tem as colunas esperadas ou não é legível. Nada mudou'; end if;
  select string_agg(f.nome || ' (lido: ' || concat_ws(' ', coalesce(md5(p.prosrc), 'ausente'), 'dono=' || pg_get_userbyid(p.proowner), 'acl=' || coalesce(p.proacl::text, 'padrão')) || ')', '; ') into q from (values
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
    left join pg_proc p on p.oid = to_regprocedure(f.nome) left join pg_language l on l.oid = p.prolang
   where (md5(p.prosrc) = any (f.m) and p.proowner = (select oid from pg_roles where rolname = current_user) and not p.proisstrict and not p.proleakproof and p.proparallel = 'u' and p.prokind = 'f' and not p.proretset
     and p.prorettype = f.ret::regtype and concat_ws(' ', l.lanname, p.provolatile::text, case when p.prosecdef then 'definer' else 'invoker' end, array_to_string(p.proconfig, ';')) = f.a
     and not exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) g where g.grantee <> p.proowner and (f.fechada or g.grantee = 0 or g.grantee::regrole::text in ('anon', 'authenticated')))) is not true;
  if q is not null then raise exception 'C-8 nativos: o que está instalado não é este delta: %. Nada mudou', q; end if;
  insert into pts_hml.config (chave, valor) values ('c8_nativos', jsonb_build_object('ligado', true, 'repos', jsonb_build_array('rf-sistemas/solutions-estudio'), 'desde', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')));
  perform cron.schedule('pts-hml-c8-nativos', '* * * * *', 'select pts_hml.c8_nativos_passo()');
end $c8$;
commit;
select valor as c8_nativos, (select count(*) from cron.job where command ~ 'c8_nativos_passo') as agendas from pts_hml.config where chave = 'c8_nativos';

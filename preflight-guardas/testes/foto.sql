-- o banco por dentro (pts_hml, public, joana_op): funções, permissões, donos, gatilhos, tabelas, colunas, restrições, índices, políticas, configuração e agendas. Não entra histórico.
select x from (
  select 'F ' || p.oid::regprocedure || ' ' || md5(pg_get_functiondef(p.oid)) || ' ' || coalesce(p.proacl::text, '-') || ' ' || p.proowner::regrole x from pg_proc p where p.pronamespace::regnamespace::text in ('pts_hml','public','joana_op') and p.prokind = 'f'
  union all select 'G ' || tgrelid::regclass || ' ' || pg_get_triggerdef(oid) || ' ' || tgenabled::text from pg_trigger where not tgisinternal
  union all select 'T ' || c.oid::regclass || ' ' || c.relkind::text || ' ' || coalesce(c.relacl::text, '-') || ' ' || c.relrowsecurity from pg_class c where c.relnamespace::regnamespace::text in ('pts_hml','public','joana_op')
  union all select 'C ' || a.attrelid::regclass || '.' || a.attname || ' ' || format_type(a.atttypid, a.atttypmod) || ' ' || a.attnotnull from pg_attribute a join pg_class c on c.oid = a.attrelid where c.relnamespace::regnamespace::text in ('pts_hml','public','joana_op') and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped
  union all select 'R ' || conrelid::regclass || ' ' || conname || ' ' || pg_get_constraintdef(oid) from pg_constraint where connamespace::regnamespace::text in ('pts_hml','public','joana_op') and conrelid <> 0
  union all select 'I ' || pg_get_indexdef(i.indexrelid) from pg_index i join pg_class c on c.oid = i.indrelid where c.relnamespace::regnamespace::text in ('pts_hml','public','joana_op')
  union all select 'P ' || polrelid::regclass || ' ' || polname from pg_policy
  union all select 'K ' || chave || ' ' || valor::text from pts_hml.config
  union all select 'A ' || jobname || ' ' || schedule || ' ' || command from cron.job) z order by x;

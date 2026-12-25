select md5(string_agg(x, '|' order by x)) from (select n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' || md5(pg_get_functiondef(p.oid)) || coalesce(p.proacl::text, '') x
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('pts_hml', 'public', 'joana_op') and p.prokind = 'f'
  union all select tgrelid::regclass::text || pg_get_triggerdef(oid) || tgenabled::text from pg_trigger where not tgisinternal) t;

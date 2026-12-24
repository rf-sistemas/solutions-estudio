\pset format unaligned
\pset tuples_only on
select string_agg(format('    (%L, %L, %L)', n, md5(p.prosrc), concat_ws(' ', l.lanname, p.provolatile::text, case when p.prosecdef then 'definer' else 'invoker' end, array_to_string(p.proconfig, ';'))), E',\n' order by n) from unnest(array[
 'pts_hml.imutavel()','pts_hml.cfg(text)','pts_hml.motor_ciclo()','pts_hml.caixa_fecha_por_estado()','pts_hml.conferir_cadeia(text)','pts_hml.tarefa_so_por_evento()','pts_hml.caixa_protegida()','pts_hml.batimento_no_evento()',
 'pts_hml.registrar_evento(text,text,integer,text,timestamptz,jsonb,text)','pts_hml.caixa_substitui()','pts_hml.evento_coerente()','pts_hml._selo_ordem(pts_hml.ordens)','pts_hml.tarefa_independente()','pts_hml.tarefa_protegida()',
 'pts_hml._gravar(text,text,jsonb,text,text,timestamptz,text)','pts_hml.mesmo_emissor(text,text)','pts_hml.e_auditor(text)','pts_hml.num_ou_nulo(text)','pts_hml.e_humano(text)','pts_hml.hash_evento(text,text,integer,text,jsonb,text,text)',
 'pts_hml.transicao_ok(text,text)','pts_hml._evento_desta_transacao(text,integer)','pts_hml._ordem_canonica(pts_hml.ordens)','pts_hml._fase_hash()']) n join pg_proc p on p.oid = n::regprocedure join pg_language l on l.oid = p.prolang;
\echo =====
select string_agg(format('    (%L, %L, %L)', c.relname, x.tgname, md5(pg_get_triggerdef(x.oid) || ' ' || x.tgenabled::text)), E',\n' order by c.relname, x.tgname) from pg_trigger x join pg_class c on c.oid = x.tgrelid
 where not x.tgisinternal and c.relnamespace = 'pts_hml'::regnamespace and c.relname in ('agentes', 'caixa', 'eventos', 'tarefas');

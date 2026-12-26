-- r9.2 · conferência SÓ LEITURA, antes e depois do delta r9.2 e do vínculo. Nenhum identificador aparece. Rodar como postgres.
-- PASSA/FALTA por linha; "situacao" da porta: r9.1 (antes do delta), r9.2 (depois) ou outra (PARAR).
with c as (select chave, valor #>> '{}' v from joana_memoria.config),
h as (select md5(replace(prosrc, E'\r', '')) h from pg_proc where oid = to_regprocedure('public.joana_encaminhar(text,jsonb)')),
j as (select count(*) n, bool_and(estudio_joana._login_joana(user_id::text)) ok from public.mcp_acessos where papel = 'joana' and ativo)
select * from (values
  (1, 'porta public.joana_encaminhar', case (select h from h) when 'c14066111d0e32b1a8c9f1a751aaabc8' then 'r9' when '302a464d7fb34bbbbe7edfff45a27ed8' then 'r9.1' when '306f74b6063f3325d93a157518653fb1' then 'r9.2' else 'OUTRA: PARAR' end),
  (2, 'encaminhar desligado', case when coalesce((select v from c where chave = 'encaminhar'), 'false') = 'false' then 'PASSA' else 'FALTA' end),
  (3, 'login_mcp vazio (a resposta da nativa segue pela trava, C-9)', case when coalesce((select v from c where chave = 'login_mcp'), '') = '' then 'PASSA' else 'FALTA' end),
  (4, 'identidade ativa de papel joana: exatamente uma, reconhecida', case when (select n from j) = 1 and (select ok from j) then 'PASSA' else 'FALTA' end),
  (5, 'encaminhar_login', case when not exists (select 1 from c where chave = 'encaminhar_login') then 'sem a chave (delta não aplicado)'
       when coalesce((select v from c where chave = 'encaminhar_login'), '') = '' then 'vazio (vínculo não aplicado)'
       when exists (select 1 from public.mcp_acessos a join c on c.chave = 'encaminhar_login' and c.v = a.user_id::text where a.papel = 'joana' and a.ativo) then 'PASSA: identidade da Joana'
       else 'FALTA: valor que não é a identidade ativa da Joana' end),
  (7, 'funções da r9.2', (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'joana_memoria' and p.proname in ('_enc_data', '_enc_condicoes', '_enc_libera_data', '_enc_insiste_data')) || ' de 4 (0 antes do delta, 4 depois)'),
  (6, 'porta só para service_role', case when has_function_privilege('anon', to_regprocedure('public.joana_encaminhar(text,jsonb)'), 'execute') or has_function_privilege('authenticated', to_regprocedure('public.joana_encaminhar(text,jsonb)'), 'execute') then 'FALTA' else 'PASSA' end)
) x(ordem, item, situacao) order by ordem;

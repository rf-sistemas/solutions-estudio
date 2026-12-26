-- r9.1 · vínculo da identidade EXISTENTE da Joana ao encaminhamento: joana_memoria.config.encaminhar_login. D1, 26/12/2026, TSK-20261225-WR6XAD.
-- Não liga o encaminhamento, não cria acesso, não muda papel nem permissão, não toca login_mcp (a resposta da nativa segue pela trava, C-9). Nenhum identificador aparece.
-- PARA se: a r9.1 não estiver instalada; não houver exatamente UMA identidade ativa de papel joana reconhecida por estudio_joana._login_joana; já houver valor.
do $$ declare n int; u text; begin
  if not exists (select 1 from joana_memoria.config where chave = 'encaminhar_login') then raise exception 'PARAR: falta a r9.1 (chave encaminhar_login)'; end if;
  if position('''encaminhar_login''' in (select prosrc from pg_proc where oid = to_regprocedure('public.joana_encaminhar(text,jsonb)'))) = 0 then raise exception 'PARAR: a porta ainda lê login_mcp (instale a r9.1)'; end if;
  select count(*), min(user_id::text) into n, u from public.mcp_acessos where papel = 'joana' and ativo;
  if n <> 1 then raise exception 'PARAR: % identidades ativas de papel joana (esperado 1)', n; end if;
  if not estudio_joana._login_joana(u) then raise exception 'PARAR: a identidade não é reconhecida por _login_joana'; end if;
  if coalesce((select valor #>> '{}' from joana_memoria.config where chave = 'encaminhar_login'), '') <> '' then raise exception 'PARAR: encaminhar_login já preenchido'; end if;
  update joana_memoria.config set valor = to_jsonb(u), por = 'vinculo-r9.1', em = clock_timestamp() where chave = 'encaminhar_login';
end $$;

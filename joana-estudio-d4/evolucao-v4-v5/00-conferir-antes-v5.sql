-- D4 · Demanda 20 · v5.1 — EVOLUÇÃO v4 → v5, PASSO 0: só LEITURA (SELECT). Rodar no HML antes de aplicar a v5. Nada aqui altera o banco.
select 'v4 implantada (contrato estudio_joana/4, sem C-2)' as conferencia,
       (public.estudio_joana('versao', '{}'::jsonb))->>'contrato' = 'estudio_joana/4' and not (public.estudio_joana('versao', '{}'::jsonb)) ? 'aprovacoes' as ok;
select 'cadeia de eventos da v4 íntegra' as conferencia, (public.estudio_joana('conferir_cadeia', '{}'::jsonb))->>'ok' = 'true' as ok;
-- CV-2: na v5, resposta por comentar_demanda só aparece ao solicitante se veio do login PRÓPRIO da Joana (mcp_acessos.papel = 'joana').
-- Se este número for 0, NÃO aplicar: as respostas dela deixariam de aparecer. O Renato ajusta o papel do login dela antes.
select 'logins ativos com papel joana no MCP (precisa ser >= 1)' as conferencia, count(*) as n from public.mcp_acessos where papel = 'joana' and ativo;
select 'comentários por=joana nos pedidos do Estúdio, 30 dias, por papel do login (informativo)' as conferencia, coalesce(a.papel, 'sem registro no mcp_log') as papel, count(*) as n
  from public.demanda_eventos d join estudio_joana.pedidos p on p.demanda = d.demanda
  left join lateral (select a.papel from public.mcp_log l join public.mcp_acessos a on a.user_id = l.user_id
                      where l.ferramenta = 'comentar_demanda' and l.ok and l.args->>'id' = d.demanda::text and l.args->>'texto' = d.texto
                        and l.quando between d.quando and d.quando + interval '2 minutes' order by (a.papel = 'joana') desc limit 1) a on true
 where d.por = 'joana' and d.quando > now() - interval '30 days' group by 2;
-- I-1: nada do canal exposto além do service_role (antes da v5; a v5 confere de novo e ABORTA se sobrar algo)
select 'anon/authenticated sem acesso ao esquema e à porta' as conferencia,
       not has_schema_privilege('anon', 'estudio_joana', 'usage') and not has_schema_privilege('authenticated', 'estudio_joana', 'usage')
       and not has_function_privilege('anon', 'public.estudio_joana(text, jsonb)', 'execute')
       and not has_function_privilege('authenticated', 'public.estudio_joana(text, jsonb)', 'execute') as ok;
select 'pedidos da v4 (para conferir depois: o número não muda)' as conferencia, count(*) as n from estudio_joana.pedidos;
select 'eventos da v4 (para conferir depois: o número não muda)' as conferencia, count(*) as n from estudio_joana.eventos;

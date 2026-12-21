-- D8 · teste automático completo — PRONTIDÃO (somente leitura). Rodar ANTES do teste: diz se a ativação do D1 está concluída.
-- Não grava nada. Esperado (tudo "ok"): função v0.2 do D1, ciclo, agenda ativa, UMA assinatura do evento do Estúdio verificada e com
-- prazo, login da Joana ativo, canal do D4 (estudio_joana/4, cadeia íntegra) e nenhum envio do Estúdio preso.
with a as (
  select * from prova_eventos.assinaturas where nome = 'solutions.estudio.mensagem' and cancelada_em is null and verificada_em is not null
), item(ordem, item, valor, ok) as (
  select 1, 'SQL v0.2 do D1 (md5 da função prova_eventos)', md5(pg_get_functiondef('public.prova_eventos(text,jsonb)'::regprocedure)),
         md5(pg_get_functiondef('public.prova_eventos(text,jsonb)'::regprocedure)) = 'ada73bd4be94ab383e4a793b8d04e4e2'
  union all select 2, 'ciclo automático (prova_eventos_ciclo)', coalesce(to_regprocedure('public.prova_eventos_ciclo()')::text, 'ausente'),
         to_regprocedure('public.prova_eventos_ciclo()') is not null
  union all select 3, 'pg_net instalado', coalesce((select extversion from pg_extension where extname = 'pg_net'), 'ausente'),
         exists (select 1 from pg_extension where extname = 'pg_net')
  union all select 4, 'agenda eventos-estudio ativa (passo 4)',
         coalesce((select schedule || case when active then ' ativa' else ' INATIVA' end from cron.job where jobname = 'eventos-estudio'), 'ausente'),
         exists (select 1 from cron.job where jobname = 'eventos-estudio' and active)
  union all select 5, 'última execução da agenda',
         coalesce((select d.status || ' em ' || to_char(d.start_time at time zone 'UTC', 'DD/MM HH24:MI:SS"Z"') from cron.job_run_details d
                    join cron.job j on j.jobid = d.jobid where j.jobname = 'eventos-estudio' order by d.start_time desc limit 1), 'nenhuma'),
         coalesce((select d.status = 'succeeded' and d.start_time > now() - interval '3 minutes' from cron.job_run_details d
                    join cron.job j on j.jobid = d.jobid where j.jobname = 'eventos-estudio' order by d.start_time desc limit 1), false)
  union all select 6, 'assinaturas ativas do evento solutions.estudio.mensagem (passo 3; precisa ser 1)', (select count(*)::text from a),
         (select count(*) = 1 from a)
  union all select 7, 'prazo da assinatura (renovação diária do ChatGPT; precisa de folga > 1 h)',
         coalesce((select to_char(max(refresh_before) at time zone 'UTC', 'DD/MM HH24:MI"Z"') from a), 'sem assinatura'),
         coalesce((select max(refresh_before) > now() + interval '1 hour' from a), false)
  union all select 8, 'login MCP da Joana ativo (papel joana)', (select count(*)::text from public.mcp_acessos where papel = 'joana' and ativo),
         exists (select 1 from public.mcp_acessos where papel = 'joana' and ativo)
  union all select 9, 'canal do D4 (versão do banco)', coalesce((public.estudio_joana('versao', '{}'::jsonb)) ->> 'contrato', '?'),
         (public.estudio_joana('versao', '{}'::jsonb)) ->> 'contrato' like 'estudio_joana/%'
  union all select 10, 'cadeia de eventos do canal íntegra', (public.estudio_joana('conferir_cadeia', '{}'::jsonb))::text,
         coalesce(((public.estudio_joana('conferir_cadeia', '{}'::jsonb)) ->> 'ok')::boolean, false)
  union all select 11, 'envios do Estúdio presos (não entregues, sem 410)',
         (select count(*)::text from prova_eventos.envios where event_id like 'evt\_est\_%' and entregue_em is null and coalesce(status_http, 0) <> 410),
         not exists (select 1 from prova_eventos.envios where event_id like 'evt\_est\_%' and entregue_em is null and coalesce(status_http, 0) <> 410)
  union all select 12, 'Motor sem autorização (o teste não usa o Motor)', (select count(*)::text from estudio_joana.autorizacoes_motor where revogada_em is null),
         not exists (select 1 from estudio_joana.autorizacoes_motor where revogada_em is null)
)
select ordem, item, valor, case when ok then 'ok' else 'PENDENTE' end as situacao from item order by ordem;

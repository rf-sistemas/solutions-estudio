-- Preflight e conferência SÓ LEITURA (antes de instalar, depois de instalar e depois de ligar). Nenhum identificador nem segredo aparece. Rodar como postgres.
with c as (select chave, valor #>> '{}' v from joana_memoria.config),
h as (select md5(replace(prosrc, E'\r', '')) h from pg_proc where oid = to_regprocedure('public.joana_encaminhar(text,jsonb)')),
r as (select pg_get_functiondef(to_regprocedure('public.joana_integral_recuperar()')) d)
select * from (values
  (1, 'porta da nativa', case (select h from h) when '302a464d7fb34bbbbe7edfff45a27ed8' then 'r9.1' when '306f74b6063f3325d93a157518653fb1' then 'r9.2' else 'OUTRA: PARAR' end),
  (2, 'retorno nativo', case when to_regprocedure('public.joana_retorno(text,jsonb)') is null then case when to_regclass('joana_memoria.retornos') is null then 'não instalado' else 'PARAR: há trilha de instalação anterior' end when (select v from c where chave = 'retorno_nativo') = 'true' then 'instalado, LIGADO' else 'instalado, desligado' end),
  (3, 'recuperação', case when position('_ret_recuperar' in (select d from r)) > 0 then 'com o trecho do retorno' when position('return jsonb_build_object(''rechamadas'', nr, ''devolvidas'', nd, ''concluidas'', nc);' in (select d from r)) > 0 then 'a conferida (v1.1)' else 'OUTRA: PARAR' end),
  (4, 'agenda joana-integral-recuperar ativa', case when exists (select 1 from cron.job where jobname = 'joana-integral-recuperar' and active) then 'PASSA' else 'FALTA' end),
  (5, 'login_mcp vazio (C-9)', case when coalesce((select v from c where chave = 'login_mcp'), '') = '' then 'PASSA' else 'FALTA' end),
  (6, 'D3: política sem bloqueio e canal assinado ligado (o disparo quem liga é a janela)', case when coalesce(pts_hml.cfg('d3_direto')->>'ativo', 'false') = 'true' and not coalesce((pts_hml._central_politica('desenvolvedor-3')->>'bloqueado')::boolean, true) and to_regclass('pts_hml.d3_registros') is not null then 'PASSA' else 'FALTA' end),
  (7, 'gatilho do ChatGPT (despertar_joana)', case when exists (select 1 from pg_trigger where tgrelid = 'pts_hml.ordem_atividade'::regclass and tgname = 'despertar_joana') then 'existe; segue independente' else 'não existe neste banco' end),
  (8, 'permissão', case when to_regprocedure('public.joana_retorno(text,jsonb)') is null then '-' when has_function_privilege('anon', to_regprocedure('public.joana_retorno(text,jsonb)'), 'execute') or has_function_privilege('authenticated', to_regprocedure('public.joana_retorno(text,jsonb)'), 'execute') then 'FALTA' else 'PASSA: só service_role' end),
  (9, 'marca de ativação', coalesce((select v from c where chave = 'retorno_desde'), '-')),
  (10, 'autoria (V-6)', coalesce((select v from c where chave = 'retorno_autoria'), '-')),
  (11, 'uma auditoria por entrega nas duas vias (gatilho)', case when to_regprocedure('public.joana_retorno(text,jsonb)') is null then '-' when exists (select 1 from pg_trigger where tgrelid = 'pts_hml.ordens'::regclass and tgname = 'joana_retorno_unica' and tgenabled = 'O') then 'PASSA' else 'FALTA' end)
) x(ordem, item, situacao) order by ordem;

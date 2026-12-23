-- DESPERTAR DA JOANA · volta do v0.3: tudo volta ao v0.2 (prova_eventos e ciclo idênticos ao 3ff0307) e a Central fica sem o gatilho.
-- Os envios já feitos ficam em prova_eventos.envios (histórico); as tabelas novas saem.
begin;
drop trigger if exists despertar_joana on pts_hml.ordem_atividade;
drop trigger if exists dev_confirmado on prova_eventos.envios;
do $$ declare d text; n text := E'begin\n  if op = ''papel'' then'; a text := E'begin\n  if op in (''dev_evento'', ''dev_pendentes'') then return public.prova_eventos_dev(substr(op, 5), p); end if;   -- v0.3 (D1)\n  if op = ''papel'' then';
begin
  d := pg_get_functiondef('public.prova_eventos(text, jsonb)'::regprocedure);
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'volta v0.3: trecho do D1 não encontrado exatamente uma vez'; end if;
  execute replace(d, a, n);
end $$;
-- ciclo (v0.2): emite as mensagens novas e as novas tentativas e pede o despacho à função mcp-eventos-prova (pg_net, sem esperar resposta)
create or replace function public.prova_eventos_ciclo() returns jsonb language plpgsql security definer set search_path = prova_eventos, public, pg_temp as $$
declare x jsonb; lista jsonb; n int := 0;
begin
  lista := (public.prova_eventos('emitir_estudio', '{}'::jsonb)->'envios') || (public.prova_eventos('pendentes', '{}'::jsonb)->'envios');
  for x in select * from jsonb_array_elements(lista) loop
    perform net.http_post(url := 'https://lxotkjkthjviuectamtl.supabase.co/functions/v1/mcp-eventos-prova/despachar',
      body := jsonb_build_object('envio', x->'envio', 'token', x->>'token'), headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 15000);
    n := n + 1;
  end loop;
  return jsonb_build_object('despachos', n);
end $$;
revoke all on function public.prova_eventos_ciclo() from public, anon, authenticated;
drop function if exists public.prova_eventos_despertar(bigint);
drop function if exists prova_eventos._ao_atividade();
drop function if exists prova_eventos._dev_confirmado();
drop function if exists public.prova_eventos_dev(text, jsonb);
drop table if exists prova_eventos.dev_envios;
drop table if exists prova_eventos.dev_fila;
commit;

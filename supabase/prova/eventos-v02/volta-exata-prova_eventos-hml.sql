-- VOLTA EXATA do passo 1 (D1, 21/12/2026): a definição de public.prova_eventos(text,jsonb) como está NO AR no HML (lida em 21/12 03:11 UTC, md5 a3ac9e0628afbf00d963fa479394b0d3).
-- Restaura a P0 byte a byte (create or replace mantém os privilégios). Antes: select cron.unschedule('eventos-estudio') e drop function public.prova_eventos_ciclo(), se existirem.
CREATE OR REPLACE FUNCTION public.prova_eventos(op text, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'prova_eventos', 'pg_temp'
AS $function$
declare a prova_eventos.assinaturas; e prova_eventos.envios; tok text; lista jsonb := '[]'::jsonb; n int; eid text; corpo text;
begin
  if op = 'papel' then
    return coalesce((select jsonb_build_object('ativo', m.ativo, 'papel', m.papel) from public.mcp_acessos m where m.user_id = (p->>'user_id')::uuid), '{}'::jsonb);
  elsif op = 'registrar' then
    insert into prova_eventos.registro (user_id, metodo, detalhe) values (nullif(p->>'user_id','')::uuid, p->>'metodo', left(p->>'detalhe', 300)); return '{}'::jsonb;
  elsif op = 'assinar' then
    insert into prova_eventos.assinaturas (id, user_id, nome, argumentos, url, host, segredo, refresh_before)
      values (p->>'id', (p->>'user_id')::uuid, p->>'nome', coalesce(p->'argumentos','{}'::jsonb), p->>'url', p->>'host', p->>'segredo', (p->>'refresh_before')::timestamptz)
    on conflict (id) do update set segredo = excluded.segredo, refresh_before = excluded.refresh_before, cancelada_em = null, verificada_em = now()
    returning * into a;
    update prova_eventos.assinaturas set verificada_em = now() where id = a.id;
    return jsonb_build_object('id', a.id, 'refresh_before', a.refresh_before);
  elsif op = 'cancelar' then
    update prova_eventos.assinaturas set cancelada_em = now() where id = p->>'id' and user_id = (p->>'user_id')::uuid and cancelada_em is null; return '{}'::jsonb;
  elsif op = 'emitir' then
    for a in select * from prova_eventos.assinaturas where cancelada_em is null and verificada_em is not null and refresh_before > now() loop
      select count(*) + 1 into n from prova_eventos.envios;
      eid := 'evt_prova_' || substr(encode(sha256(convert_to(a.id || '|' || n || '|' || clock_timestamp()::text, 'utf8')), 'hex'), 1, 24);
      corpo := jsonb_build_object('eventId', eid, 'name', a.nome, 'timestamp', to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'data', jsonb_build_object('prova', 'P0', 'numero', n, 'rotulo', left(coalesce(p->>'rotulo', 'evento sintético'), 80), 'origem', 'Solutions Estúdio (homologação)'), 'cursor', null)::text;
      tok := encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'utf8')), 'hex');
      insert into prova_eventos.envios (event_id, assinatura, corpo, token_sha) values (eid, a.id, corpo, encode(sha256(convert_to(tok, 'utf8')), 'hex')) returning * into e;
      lista := lista || jsonb_build_object('envio', e.id, 'token', tok, 'event_id', eid);
    end loop;
    return jsonb_build_object('envios', lista);
  elsif op = 'pegar' then
    select * into e from prova_eventos.envios where id = (p->>'envio')::bigint and token_sha = encode(sha256(convert_to(p->>'token', 'utf8')), 'hex');
    if e.id is null then return jsonb_build_object('status', 403); end if;
    if e.entregue_em is not null then return jsonb_build_object('status', 409); end if;
    select * into a from prova_eventos.assinaturas where id = e.assinatura and cancelada_em is null and refresh_before > now();
    if a.id is null then return jsonb_build_object('status', 410); end if;
    update prova_eventos.envios set tentativas = tentativas + 1 where id = e.id;
    return jsonb_build_object('status', 200, 'event_id', e.event_id, 'corpo', e.corpo, 'url', a.url, 'segredo', a.segredo, 'assinatura', a.id);
  elsif op = 'resultado' then
    update prova_eventos.envios set status_http = (p->>'status_http')::int, erro = left(p->>'erro', 200),
      entregue_em = case when (p->>'status_http')::int between 200 and 299 then clock_timestamp() else entregue_em end where id = (p->>'envio')::bigint;
    if (p->>'status_http')::int = 410 then update prova_eventos.assinaturas set cancelada_em = now() where id = (select assinatura from prova_eventos.envios where id = (p->>'envio')::bigint); end if;
    return '{}'::jsonb;
  elsif op = 'confirmar' then
    update prova_eventos.envios set confirmado_em = clock_timestamp(), confirmado_por = (p->>'user_id')::uuid, obs = left(p->>'obs', 300)
      where event_id = p->>'event_id' and confirmado_em is null;
    select * into e from prova_eventos.envios where event_id = p->>'event_id';
    if e.id is null then return jsonb_build_object('status', 404); end if;
    return jsonb_build_object('status', 200, 'event_id', e.event_id, 'emitido_em', e.criado_em, 'entregue_em', e.entregue_em, 'confirmado_em', e.confirmado_em,
      'segundos_emissao_ate_confirmacao', round(extract(epoch from e.confirmado_em - e.criado_em)::numeric, 1));
  elsif op = 'situacao' then
    return jsonb_build_object(
      'assinaturas', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'nome', s.nome, 'host', s.host, 'criada_em', s.criada_em, 'verificada_em', s.verificada_em,
        'refresh_before', s.refresh_before, 'cancelada_em', s.cancelada_em) order by s.criada_em) from prova_eventos.assinaturas s), '[]'::jsonb),
      'envios', coalesce((select jsonb_agg(jsonb_build_object('envio', v.id, 'event_id', v.event_id, 'criado_em', v.criado_em, 'tentativas', v.tentativas, 'status_http', v.status_http,
        'erro', v.erro, 'entregue_em', v.entregue_em, 'confirmado_em', v.confirmado_em, 'obs', v.obs,
        's_entrega', round(extract(epoch from v.entregue_em - v.criado_em)::numeric, 1), 's_confirmacao', round(extract(epoch from v.confirmado_em - v.criado_em)::numeric, 1)) order by v.id)
        from prova_eventos.envios v), '[]'::jsonb),
      'registro', coalesce((select jsonb_agg(jsonb_build_object('em', r.em, 'metodo', r.metodo, 'detalhe', r.detalhe) order by r.id) from (select * from prova_eventos.registro order by id desc limit 40) r), '[]'::jsonb));
  end if;
  return jsonb_build_object('status', 400);
end $function$

;

-- R-A · comunicação direta Joana × Solutions Estúdio (D1, 20/12/2026). PREPARADO, NÃO APLICADO. Depende da decisão [R-A] do Renato.
-- Nenhuma tabela nova: o fio da conversa é a DEMANDA (public.demandas) e as mensagens são os EVENTOS (public.demanda_eventos), que já existem
-- e que a Joana já lê e comenta pelo mcp-estudio (demandas, demanda_detalhe, comentar_demanda).
-- Três funções para o Estúdio, só para 'authenticated' e só para OPERADOR ativo (public.sou_operador(), a mesma regra do painel):
--   estudio_demanda_abrir(obs)          cria a demanda a partir de um sol.demanda-obs/1 (formato fechado do D7) — origem 'estudio'
--   estudio_demanda_responder(id, txt)  acrescenta mensagem SÓ em demanda que a própria pessoa abriu; 'por' é sempre 'estudio:<e-mail>'
--   estudio_demanda_ler(id)             a pessoa lê SÓ as próprias demandas e os eventos delas (o nome da Joana sai como 'Joana')
-- E-3: cada demanda nova vira um alerta 'demanda_estudio' (sem texto livre) que a Joana vê no central_avisos (B9).
-- A pessoa não muda situação, não apaga, não publica e não fala como Joana. Volta: comunicacao/estudio_demandas_volta.sql.
create or replace function public._estudio_quem() returns text language sql stable security definer set search_path = public, pg_temp as $$
  select case when public.sou_operador() and (auth.jwt()->>'email') ~ '^[^@\s]{1,64}@[^@\s]{1,190}$' then lower(auth.jwt()->>'email') end $$;
revoke all on function public._estudio_quem() from public, anon, authenticated;

create or replace function public.estudio_demanda_abrir(obs jsonb) returns jsonb language plpgsql security definer
set search_path = public, pg_temp as $$
declare quem text := public._estudio_quem(); o jsonb := obs->'origem'; it jsonb; v_desc text := ''; v_id bigint; n int := 0;
begin
  if quem is null then return jsonb_build_object('status', 403, 'erro', 'só operador autenticado'); end if;
  if obs is null or jsonb_typeof(obs) <> 'object' or octet_length(obs::text) > 16000 then return jsonb_build_object('status', 400, 'erro', 'demanda grande demais ou ilegível'); end if;
  if obs->>'formato' is distinct from 'sol.demanda-obs/1' then return jsonb_build_object('status', 400, 'erro', 'formato: sol.demanda-obs/1'); end if;
  if exists (select 1 from jsonb_object_keys(obs) k where k not in ('formato','origem','autor','criado_em','itens','anexos','comparacao','publicacao_autorizada'))
    then return jsonb_build_object('status', 400, 'erro', 'campo desconhecido'); end if;
  if (obs->'publicacao_autorizada') is distinct from 'false'::jsonb then return jsonb_build_object('status', 400, 'erro', 'publicacao_autorizada tem de ser false'); end if;
  if jsonb_typeof(o) <> 'object' or coalesce(o->>'projeto','') !~ '^[a-z0-9-]{2,30}$' or coalesce(o->>'pedido','') !~ '^[A-Za-z0-9-]{1,40}$'
     or coalesce(o->>'versao','') !~ '^[A-Za-z0-9.-]{1,40}$' or coalesce(o->>'previa_sha256','') !~ '^[0-9a-f]{64}$'
    then return jsonb_build_object('status', 400, 'erro', 'origem fora do formato'); end if;
  if jsonb_typeof(obs->'itens') <> 'array' or jsonb_array_length(obs->'itens') not between 1 and 50 then return jsonb_build_object('status', 400, 'erro', 'itens: de 1 a 50'); end if;
  for it in select * from jsonb_array_elements(obs->'itens') loop
    n := n + 1;
    if jsonb_typeof(it) <> 'object' or (it->>'n') !~ '^\d{1,3}$' or length(coalesce(it->>'texto','')) > 1000
       or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(it->'audio') = 'array' then it->'audio' else '[]' end) a where coalesce(a->>'hash','') !~ '^[0-9a-f]{64}$')
       or (it ? 'recorte_sha256' and coalesce(it->>'recorte_sha256','') !~ '^[0-9a-f]{64}$')
      then return jsonb_build_object('status', 400, 'erro', 'item ' || n || ' fora do formato'); end if;
    v_desc := v_desc || (it->>'n') || '. ' || coalesce(nullif(it->>'texto',''), 'ver marcação ' || (it->>'n')) || E'\n';
  end loop;
  if exists (select 1 from jsonb_array_elements(case when jsonb_typeof(obs->'anexos') = 'array' then obs->'anexos' else '[]' end) a where coalesce(a->>'sha256','') !~ '^[0-9a-f]{64}$')
    then return jsonb_build_object('status', 400, 'erro', 'anexos: só sha256'); end if;
  insert into public.demandas (projeto, titulo, descricao, tipo, prioridade, origem)
    values (o->>'projeto', 'Estúdio · ' || (o->>'projeto') || ' · pedido ' || (o->>'pedido') || ' · versão ' || (o->>'versao'), v_desc, 'sistema', 'media', 'estudio')
    returning id into v_id;
  insert into public.demanda_eventos (demanda, por, texto) values (v_id, 'estudio:' || quem, obs::text);
  insert into pts_hml.alertas (chave, tipo, detalhe) values ('demanda_estudio:' || v_id, 'demanda_estudio', jsonb_build_object('demanda', v_id, 'projeto', o->>'projeto')::text);
  return jsonb_build_object('ok', true, 'demanda', v_id, 'situacao', 'registrada — a Joana recebe o aviso; o Renato decide o desenvolvimento');
end $$;

create or replace function public.estudio_demanda_responder(p_demanda bigint, p_texto text) returns jsonb language plpgsql security definer
set search_path = public, pg_temp as $$
declare quem text := public._estudio_quem();
begin
  if quem is null then return jsonb_build_object('status', 403, 'erro', 'só operador autenticado'); end if;
  if p_texto is null or length(btrim(p_texto)) < 1 or length(p_texto) > 4000 then return jsonb_build_object('status', 400, 'erro', 'mensagem de 1 a 4000 caracteres'); end if;
  if not exists (select 1 from public.demandas d where d.id = p_demanda and d.origem = 'estudio'
                 and (select e.por from public.demanda_eventos e where e.demanda = d.id order by e.id limit 1) = 'estudio:' || quem)
    then return jsonb_build_object('status', 404, 'erro', 'demanda não encontrada'); end if;   -- igual para inexistente e alheia
  insert into public.demanda_eventos (demanda, por, texto) values (p_demanda, 'estudio:' || quem, p_texto);
  update public.demandas set atualizado_em = now() where id = p_demanda;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.estudio_demanda_ler(p_demanda bigint default null) returns jsonb language plpgsql stable security definer
set search_path = public, pg_temp as $$
declare quem text := public._estudio_quem();
begin
  if quem is null then return jsonb_build_object('status', 403, 'erro', 'só operador autenticado'); end if;
  return jsonb_build_object('demandas', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'titulo', d.titulo, 'situacao', d.status, 'criado_em', d.criado_em,
      'mensagens', (select jsonb_agg(jsonb_build_object('em', e.quando,
          'de', case when e.por = 'joana' then 'Joana' when e.por = 'estudio:' || quem then 'você' else 'equipe' end,
          'texto', case when e.id = (select min(id) from public.demanda_eventos where demanda = d.id) then 'pedido de ajuste enviado' else e.texto end) order by e.id)
        from public.demanda_eventos e where e.demanda = d.id)) order by d.id desc)
    from public.demandas d where d.origem = 'estudio' and (p_demanda is null or d.id = p_demanda)
      and (select e.por from public.demanda_eventos e where e.demanda = d.id order by e.id limit 1) = 'estudio:' || quem), '[]'::jsonb));
end $$;

revoke all on function public.estudio_demanda_abrir(jsonb), public.estudio_demanda_responder(bigint, text), public.estudio_demanda_ler(bigint) from public, anon;
grant execute on function public.estudio_demanda_abrir(jsonb), public.estudio_demanda_responder(bigint, text), public.estudio_demanda_ler(bigint) to authenticated;

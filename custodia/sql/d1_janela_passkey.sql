-- D1 · L-2 — a JANELA também é conferida no banco. LABORATÓRIO: nada aplicado no HML.
-- Por quê: a janela (JANELA/1 e JANELA/2) é a autorização que deixa a Central ACIONAR um agente. public.pts_central_janela('abrir')
-- confiava que a função já tinha conferido a passkey ("a função já conferiu…") e usava agentes, teto24, escopo e fim que vinham
-- SOLTOS no pedido. Com a chave de serviço dava para abrir uma janela com assinatura falsa, ou com uma assinatura verdadeira e
-- quantidades diferentes das assinadas. Agora o banco confere a passkey do Renato sobre o texto canônico da ordem (o mesmo
-- canonicoOrdem do custodia/ordens-core.mjs) e exige que agentes, teto24, escopo, fim e versão sejam os do TEXTO ASSINADO.
-- Pré-requisito: d1_passkey_banco.sql (e a d1_chave_renato gerada). Troca pontual conferida (âncora única); volta: d1_janela_passkey_volta.sql.
begin;

-- canonicoOrdem: chaves em ordem de ponto de código, sem espaços, valores como JSON.stringify. Só aceita valores texto
-- (a ordem ORD/1 só tem textos); qualquer outro tipo devolve null e a janela é recusada.
create or replace function pts_hml.d1_canonico(o jsonb) returns text language sql immutable parallel safe as $$
  select case when jsonb_typeof(o) = 'object' and not exists (select 1 from jsonb_each(o) e where jsonb_typeof(e.value) <> 'string')
    then '{' || coalesce((select string_agg(to_jsonb(e.key)::text || ':' || e.value::text, ',' order by convert_to(e.key, 'UTF8')) from jsonb_each(o) e), '') || '}' end $$;

-- pares "agente=n agente=n" → objeto; null se algum par estiver fora do formato
create or replace function pts_hml.d1_janela_pares(s text) returns jsonb language sql immutable parallel safe as $$
  select case when s ~ '^[a-z0-9-]{3,40}=\d{1,2}( [a-z0-9-]{3,40}=\d{1,2})*$'
    then (select jsonb_object_agg(split_part(x, '=', 1), split_part(x, '=', 2)::int) from unnest(string_to_array(s, ' ')) x) end $$;

-- null = o pedido de abrir é exatamente o que o Renato assinou; senão, o motivo
create or replace function pts_hml.d1_janela_assinada(p jsonb) returns text language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare o jsonb := p->'ord'; t text := coalesce(p->'ord'->>'texto', ''); partes text[]; ag jsonb; t24 jsonb; esc jsonb; m text; c text; begin
  if jsonb_typeof(o) <> 'object' then return 'janela sem a ordem assinada'; end if;
  if o->>'classe' is distinct from 'janela' or o->>'emissor' is distinct from 'renato.couto' or o->>'chave_id' is distinct from 'passkey' or p->>'humano' is distinct from 'renato.couto' then
    return 'a janela só vale assinada pelo Renato com a passkey'; end if;
  c := pts_hml.d1_canonico(o); if c is null then return 'ordem da janela fora do formato ORD/1 (só textos)'; end if;
  m := pts_hml.d1_passkey_confere(c, p->'assinatura'); if m is not null then return 'passkey do Renato não confere no banco: ' || m; end if;
  if (p->>'fim')::timestamptz is distinct from (o->>'expira_em')::timestamptz then return 'o fim pedido não é o fim assinado'; end if;
  if t like 'JANELA/2 %' then
    partes := string_to_array(t, ' | ');
    if coalesce(array_length(partes, 1), 0) < 3 or partes[2] not like 'teto24 %' or partes[3] !~ '^escopo (\*|TSK-\d{8}-[0-9A-Z]{6}(,TSK-\d{8}-[0-9A-Z]{6})*)$' then return 'texto da janela fora do formato JANELA/2'; end if;
    ag := pts_hml.d1_janela_pares(substr(partes[1], 10)); t24 := pts_hml.d1_janela_pares(substr(partes[2], 8));
    esc := case when partes[3] = 'escopo *' then null else to_jsonb(string_to_array(substr(partes[3], 8), ',')) end;
    if coalesce(p->>'versao', 'JANELA/1') <> 'JANELA/2' then return 'a versão pedida não é a assinada (JANELA/2)'; end if;
    if ag is null or t24 is null or p->'agentes' is distinct from ag or p->'teto24' is distinct from t24 or nullif(p->'escopo', 'null'::jsonb) is distinct from esc then
      return 'agentes, teto24 ou escopo pedidos não são os do texto assinado'; end if;
  elsif t ~ '^JANELA/1 ' then
    ag := pts_hml.d1_janela_pares(substring(t from '^JANELA/1 ((?:[a-z0-9-]{3,40}=\d{1,2} ?)+?)(?: \| .*)?$'));
    if coalesce(p->>'versao', 'JANELA/1') <> 'JANELA/1' then return 'a versão pedida não é a assinada (JANELA/1)'; end if;
    if ag is null or p->'agentes' is distinct from ag then return 'agentes pedidos não são os do texto assinado'; end if;
  else return 'texto da janela fora do formato'; end if;
  return null; end $$;

do $$ declare d text; a text := 'if op = ''abrir'' then   -- a função já conferiu a passkey do Renato e leu do TEXTO ASSINADO agentes, quantidade, teto24, escopo e fim';
  n text := 'if op = ''abrir'' then   -- L-2 (D1): o BANCO confere a passkey do Renato e que agentes, quantidade, teto24, escopo e fim são os do TEXTO ASSINADO
    bloq := pts_hml.d1_janela_assinada(p); if bloq is not null then return jsonb_build_object(''status'',403,''erro'',''L-2: '' || bloq); end if;';
begin
  d := pg_get_functiondef('public.pts_central_janela(text, jsonb)'::regprocedure);
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'L-2: âncora da janela não encontrada exatamente uma vez'; end if;
  execute replace(d, a, n);
end $$;

revoke all on function pts_hml.d1_canonico(jsonb), pts_hml.d1_janela_pares(text), pts_hml.d1_janela_assinada(jsonb) from public, anon, authenticated, service_role;
commit;

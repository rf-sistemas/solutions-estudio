-- DEV102 · Disparador periódico da Joana — peças do BANCO (D1, 20/12/2026). PREPARADO EM LABORATÓRIO, NÃO APLICADO.
-- Especificação: autonomia-d4/DISPARADOR-JOANA.md (D4) §4 e §6. Base: v16 implantada (5e13325) + SQL do D4 (d4_central_seguro, d4_fila_classificada).
--   vez        tabela de 1 linha com arrendamento (dono único por invocação, prazo 30..900 s). Toma só se LIVRE ou VENCIDA — nem o
--              mesmo dono toma duas vezes (G-1); solta só quem é o dono. Sem advisory lock: pelo PostgREST cada chamada é uma transação.
--   interruptor config.d4_disparador = {"ligado": false} de fábrica; só o valor booleano true liga (G-2: ausente/ilegível = desligado).
--   avisar     o que pede gente (pedir_decisao, levar_ao_renato, resolver_impedimento) vai para pts_hml.alertas (histórico imutável,
--              um alerta por chave): o mesmo aviso não se repete a cada rodada de 5 min.
--   emitir     (rev. 0.3, C-1..C-3 do D5 01f9383 / K-1, K-3, K-4 do D3 a9ce45f §8) a ÚNICA via de ordem do emissor PRÓPRIO 'joana-disparador':
--              confere no BANCO a janela aberta e o escopo (K-3), a classe, o destino e o tipo (K-2 também no banco), a validade até o fim da
--              janela; deriva a marca de rotina e o 'humano' do EMISSOR assinado (K-4, nunca do corpo) e chama emitir_unico do D4 (travas de chave
--              e de agente). A assinatura é conferida antes, na Edge, pelo núcleo único com a delegação assinada pela passkey (K-1/K-2).
--   para_retomar (0.3.2, R-1) devolve ORD e assinatura de UMA ordem do próprio emissor, para a Edge conferir pela delegação vigente antes do acionar.
--   retomaveis só as ordens do PRÓPRIO emissor (acionar_retomada exige quem = emissor da ordem): o disparador nunca retoma ordem da Joana humana.
--   gatilho d1_disparador_guarda: ordem com emissor_ord = 'joana-disparador' só entra pela op 'emitir' (marca da transação), nunca como
--              controle, e só dentro de janela aberta com a tarefa no escopo — qualquer outra via (MCP, painel, emitir_unico direto) é recusada.
-- Só service_role chama (a Edge joana-disparador). Nenhuma tabela, política ou função EXISTENTE muda (o gatilho é novo, só sobre o emissor novo).
-- Volta: supabase/disparador/d1_disparador_volta.sql.
begin;
create table if not exists pts_hml.disparador_vez (id int primary key check (id = 1), dono text, ate timestamptz not null default '-infinity');
alter table pts_hml.disparador_vez enable row level security;
revoke all on pts_hml.disparador_vez from public, anon, authenticated;
insert into pts_hml.config (chave, valor) values ('d4_disparador', '{"ligado": false}'::jsonb) on conflict (chave) do nothing;

create or replace function public.pts_disparador(op text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare d text := p->>'dono'; r text; n int; ttl int;
begin
  if op = 'interruptor' then
    return jsonb_build_object('ligado', coalesce((select jsonb_typeof(valor->'ligado') = 'boolean' and (valor->>'ligado')::boolean
                                                  from pts_hml.config where chave = 'd4_disparador'), false));
  elsif op = 'tomar' then
    if d is null or d !~ '^[a-z_]{3,30}:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      return jsonb_build_object('status', 422, 'vez', false, 'erro', 'dono fora do formato <nome>:<uuid>'); end if;
    ttl := least(greatest(coalesce(case when p->>'ttl' ~ '^[0-9]{1,4}$' then (p->>'ttl')::int end, 300), 30), 900);
    insert into pts_hml.disparador_vez as v (id, dono, ate) values (1, d, now() + make_interval(secs => ttl))
      on conflict (id) do update set dono = excluded.dono, ate = excluded.ate where v.ate < now()   -- G-1: sem "or dono = excluded.dono"
      returning dono into r;
    return jsonb_build_object('vez', r is not distinct from d and r is not null);
  elsif op = 'soltar' then
    update pts_hml.disparador_vez set dono = null, ate = '-infinity' where id = 1 and dono = d;
    get diagnostics n = row_count;
    return jsonb_build_object('soltou', n = 1);
  elsif op = 'avisar' then
    if jsonb_typeof(p->'itens') <> 'array' then return jsonb_build_object('status', 422, 'erro', 'itens'); end if;
    insert into pts_hml.alertas (chave, tipo, detalhe)
      select 'disparador:' || md5(x::text), 'disparador', left(x::text, 2000) from jsonb_array_elements(p->'itens') x
      on conflict (chave) do nothing;
    get diagnostics n = row_count;
    return jsonb_build_object('novos', n);
  elsif op = 'emitir' then
    return pts_hml._d1_disparador_emitir(p);
  elsif op = 'retomaveis' then
    return jsonb_build_object('candidatos', coalesce((select jsonb_agg(c) from jsonb_array_elements(public.pts_central_d4('candidatos_retomada', '{}')->'candidatos') c
      join pts_hml.ordens o on o.ordem_id = c->>'codigo' where o.emissor_ord = 'joana-disparador'), '[]'::jsonb));
  elsif op = 'para_retomar' then   -- R-1 (D3 98ab274): a Edge confere de novo a assinatura pela delegação VIGENTE antes de retomar
    if coalesce(p->>'id','') !~ '^[0-9]{1,18}$' then return jsonb_build_object('status', 422, 'erro', 'id'); end if;
    return coalesce((select jsonb_build_object('id', o.id, 'ord', o.ord, 'assinatura', o.assinatura) from pts_hml.ordens o
      where o.id = (p->>'id')::bigint and o.emissor_ord = 'joana-disparador'), jsonb_build_object('status', 404, 'erro', 'ordem do disparador não encontrada'));
  end if;
  return jsonb_build_object('status', 400, 'erro', 'op desconhecida');
end $$;
revoke all on function public.pts_disparador(text, jsonb) from public, anon, authenticated;

-- K-3/K-4 (e K-2 também no banco): a emissão do emissor próprio. Recusa = 403/422 com motivo; nada gravado.
create or replace function pts_hml._d1_disparador_emitir(p jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare o jsonb := p->'ord'; j pts_hml.janelas; tipos jsonb := '{"dev1-claude":["executar"],"desenvolvedor-3":["auditar"]}';
begin
  if o is null or p->'assinatura' is null then return jsonb_build_object('status',422,'erro','ordem ou assinatura ausente'); end if;
  if o->>'emissor' is distinct from 'joana-disparador' then return jsonb_build_object('status',403,'erro','esta via é só do emissor joana-disparador'); end if;
  if o->>'classe' is distinct from 'hml_baixo_risco' then return jsonb_build_object('status',403,'erro','classe fora do disparador'); end if;
  if not (tipos ? (o->>'para')) or not ((tipos->(o->>'para')) ? (o->>'tipo')) then
    return jsonb_build_object('status',403,'erro','destino/tipo fora do disparador (D1 executar, D3 auditar)'); end if;
  select * into j from pts_hml.janelas where encerrada_em is null and fim > now() order by id desc limit 1;
  if j.id is null then return jsonb_build_object('status',403,'erro','K-3: sem janela aberta'); end if;
  if j.escopo is null or not (j.escopo ? (o->>'tarefa')) then return jsonb_build_object('status',403,'erro','K-3: tarefa fora do escopo da janela'); end if;
  if (o->>'expira_em')::timestamptz > j.fim then return jsonb_build_object('status',403,'erro','K-3: validade além do fim da janela'); end if;
  perform set_config('pts_hml.via_disparador', 'on', true);   -- só nesta transação: o gatilho de guarda deixa entrar
  -- K-4: marca e humano DERIVADOS do emissor assinado; o corpo do pedido não decide nada disso (nem 'conhecidas')
  return public.pts_central_d4('emitir_unico', jsonb_build_object('ord', o, 'assinatura', p->'assinatura', 'conferida', true,
    'origem', 'joana_mcp', 'humano', 'joana-disparador', 'rotina', 'joana_disparador'));
end $$;
revoke all on function pts_hml._d1_disparador_emitir(jsonb) from public, anon, authenticated;

create or replace function pts_hml._d1_disparador_guarda() returns trigger
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare j pts_hml.janelas;
begin
  if new.emissor_ord is distinct from 'joana-disparador' then return new; end if;
  if coalesce(current_setting('pts_hml.via_disparador', true), '') <> 'on' then
    raise exception 'central: ordem do emissor joana-disparador só pela pts_disparador(emitir)'; end if;
  if new.tipo = 'controle' or new.classe in ('reabrir','cancelar','credencial','janela','hml_alteracao') then
    raise exception 'central: o emissor joana-disparador não emite controle nem classe privilegiada'; end if;
  select * into j from pts_hml.janelas where encerrada_em is null and fim > now() order by id desc limit 1;
  if j.id is null or j.escopo is null or not (j.escopo ? new.tarefa) then raise exception 'central: K-3 fora da janela ou do escopo'; end if;
  return new;
end $$;
revoke all on function pts_hml._d1_disparador_guarda() from public, anon, authenticated;
drop trigger if exists d1_disparador_guarda on pts_hml.ordens;
create trigger d1_disparador_guarda before insert on pts_hml.ordens for each row execute function pts_hml._d1_disparador_guarda();
commit;

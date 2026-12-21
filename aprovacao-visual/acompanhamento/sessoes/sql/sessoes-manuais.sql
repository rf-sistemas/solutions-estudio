-- Sessões manuais (SESSAO-MANUAL/1) — PROPOSTA do D6 para o D1 aplicar no esquema pts_hml (Central de Acionamento).
-- NÃO aplicado no banco real. Ensaiado só em Postgres 16 descartável (ensaiar-sql.sh).
-- Princípios: só acrescenta (nada é alterado nem apagado), cadeia de hash igual à ordem_atividade,
-- gravação só pela função registrar_sessao_manual (security definer), leitura pela função sessoes_manuais_recentes.
-- Reversão: ver o fim do arquivo (bloco comentado).

create table if not exists pts_hml.sessoes_manuais (
  id               bigserial primary key,
  sessao_id        text        not null check (sessao_id ~ '^[A-Za-z0-9._:-]{4,80}$'),
  dev              text        not null check (dev ~ '^D[1-8]$'),
  tipo             text        not null check (tipo in ('inicio','andamento','conclusao','impedimento','aguardando')),
  em               timestamptz not null,
  texto            text        check (texto is null or length(texto) <= 500),
  demanda          text        check (demanda is null or demanda ~ '^[A-Za-z0-9._:/-]{1,40}$'),
  ordem            text        check (ordem is null or ordem ~ '^[A-Za-z0-9._:-]{1,60}$'),
  proximo_sinal_min integer    check (proximo_sinal_min is null or proximo_sinal_min between 5 and 1440),
  entrega          jsonb,
  disponivel       boolean,
  por              text        not null,
  registrado_em    timestamptz not null default now(),
  hash             text        not null,
  hash_anterior    text,
  constraint sessoes_manuais_motivo check (tipo not in ('impedimento','aguardando') or coalesce(length(btrim(texto)),0) > 0),
  constraint sessoes_manuais_so_conclusao check (tipo = 'conclusao' or (entrega is null and disponivel is null)),
  constraint sessoes_manuais_unico unique (sessao_id, tipo, em, dev)
);
create index if not exists sessoes_manuais_dev_em on pts_hml.sessoes_manuais (dev, em desc);
create index if not exists sessoes_manuais_sessao on pts_hml.sessoes_manuais (sessao_id, em);

alter table pts_hml.sessoes_manuais enable row level security;   -- sem políticas: ninguém lê/grava direto pela API
revoke all on pts_hml.sessoes_manuais from public;

-- só acrescenta: alteração e exclusão são recusadas
create or replace function pts_hml.sessoes_manuais_so_acrescenta() returns trigger language plpgsql as $$
begin
  raise exception 'sessoes_manuais só aceita inclusão (append-only)';
end $$;
drop trigger if exists sessoes_manuais_so_acrescenta on pts_hml.sessoes_manuais;
create trigger sessoes_manuais_so_acrescenta before update or delete on pts_hml.sessoes_manuais
  for each row execute function pts_hml.sessoes_manuais_so_acrescenta();

-- gravação: valida as mesmas regras do leitor do painel (sessoes-manuais.js) e devolve {ok, id, repetido, erro}
create or replace function pts_hml.registrar_sessao_manual(p jsonb, p_por text default null)
returns jsonb language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare
  v_dev text := upper(regexp_replace(coalesce(p->>'dev',''), '^(?:dev|desenvolvedor[- ]?)?\s*([1-8])$', 'D\1', 'i'));
  v_tipo text := lower(coalesce(p->>'tipo',''));
  v_sessao text := coalesce(p->>'sessao_id','');
  v_em timestamptz;
  v_texto text := nullif(btrim(regexp_replace(coalesce(p->>'texto',''), '\s+', ' ', 'g')), '');
  v_aberta record;
  v_ant text;
  v_id bigint;
  v_hash text;
  v_por text := coalesce(nullif(p_por,''), nullif(p->>'por',''), v_dev);
  v_entrega jsonb := case when jsonb_typeof(p->'entrega') = 'object' then p->'entrega' else null end;
begin
  if coalesce(p->>'formato','SESSAO-MANUAL/1') <> 'SESSAO-MANUAL/1' then return jsonb_build_object('ok',false,'erro','formato'); end if;
  if v_dev !~ '^D[1-8]$' then return jsonb_build_object('ok',false,'erro','dev precisa ser D1 a D8'); end if;
  begin v_em := coalesce((p->>'em')::timestamptz, now()); exception when others then return jsonb_build_object('ok',false,'erro','em inválido'); end;
  if v_em > now() + interval '5 minutes' then return jsonb_build_object('ok',false,'erro','em no futuro'); end if;
  if v_texto is not null and length(v_texto) > 500 then v_texto := left(v_texto, 499) || '…'; end if;
  if v_entrega is not null and not (coalesce(v_entrega->>'repo','') ~ '^[\w.-]+/[\w.-]+$' and coalesce(v_entrega->>'ramo','') ~ '^[\w./-]{1,120}$' and coalesce(v_entrega->>'commit','') ~* '^[0-9a-f]{7,40}$') then
    return jsonb_build_object('ok',false,'erro','entrega precisa de repo, ramo e commit');
  end if;
  -- "atual": a sessão aberta mais recente do dev
  if v_sessao = 'atual' then
    select s.sessao_id into v_aberta from pts_hml.sessoes_manuais s
     where s.dev = v_dev group by s.sessao_id
    having bool_and(s.tipo <> 'conclusao') order by max(s.em) desc limit 1;
    if v_aberta is null then return jsonb_build_object('ok',false,'erro','não há sessão aberta de ' || v_dev); end if;
    v_sessao := v_aberta.sessao_id;
  end if;
  if exists (select 1 from pts_hml.sessoes_manuais where sessao_id = v_sessao and dev <> v_dev) then return jsonb_build_object('ok',false,'erro','sessão é de outro desenvolvedor'); end if;
  if exists (select 1 from pts_hml.sessoes_manuais where sessao_id = v_sessao and tipo = 'conclusao') then return jsonb_build_object('ok',false,'erro','sessão já concluída'); end if;
  -- reenvio idêntico: idempotente
  select id into v_id from pts_hml.sessoes_manuais where sessao_id = v_sessao and tipo = v_tipo and em = v_em and dev = v_dev;
  if v_id is not null then return jsonb_build_object('ok',true,'id',v_id,'repetido',true,'sessao_id',v_sessao); end if;
  if v_tipo = 'inicio' and exists (select 1 from pts_hml.sessoes_manuais where sessao_id = v_sessao) then return jsonb_build_object('ok',false,'erro','início repetido'); end if;
  select hash into v_ant from pts_hml.sessoes_manuais order by id desc limit 1;
  v_hash := encode(sha256(convert_to(coalesce(v_ant,'') || '|' || v_sessao || '|' || v_dev || '|' || v_tipo || '|' || v_em::text || '|' || coalesce(v_texto,''), 'UTF8')), 'hex');
  begin
    insert into pts_hml.sessoes_manuais (sessao_id, dev, tipo, em, texto, demanda, ordem, proximo_sinal_min, entrega, disponivel, por, hash, hash_anterior)
    values (v_sessao, v_dev, v_tipo, v_em, v_texto, nullif(p->>'demanda',''), nullif(p->>'ordem',''), nullif(p->>'proximo_sinal_min','')::integer,
            v_entrega, case when p ? 'disponivel' and jsonb_typeof(p->'disponivel') = 'boolean' then (p->>'disponivel')::boolean end, v_por, v_hash, v_ant)
    returning id into v_id;
  exception when check_violation or invalid_text_representation then
    return jsonb_build_object('ok',false,'erro', sqlerrm);
  end;
  return jsonb_build_object('ok',true,'id',v_id,'repetido',false,'sessao_id',v_sessao);
end $$;

-- leitura para o painel: eventos das últimas N horas no formato SESSAO-MANUAL/1 (sessões abertas entram inteiras)
create or replace function pts_hml.sessoes_manuais_recentes(p_horas integer default 48)
returns jsonb language sql stable security definer set search_path = pts_hml, pg_temp as $$
  with janela as (
    select distinct sessao_id from pts_hml.sessoes_manuais where em >= now() - make_interval(hours => least(greatest(p_horas,1),720))
    union
    select sessao_id from pts_hml.sessoes_manuais group by sessao_id having bool_and(tipo <> 'conclusao')
  )
  select jsonb_build_object('formato','SESSAO-MANUAL/1','lido_em', now(), 'eventos', coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'sessao_id', s.sessao_id, 'dev', s.dev, 'tipo', s.tipo, 'em', s.em, 'texto', s.texto, 'demanda', s.demanda, 'ordem', s.ordem,
    'proximo_sinal_min', s.proximo_sinal_min, 'entrega', s.entrega, 'disponivel', s.disponivel, 'por', s.por)) order by s.em), '[]'::jsonb))
  from pts_hml.sessoes_manuais s join janela j using (sessao_id);
$$;

revoke all on function pts_hml.registrar_sessao_manual(jsonb, text) from public;
revoke all on function pts_hml.sessoes_manuais_recentes(integer) from public;
-- Quem chama: a função da Central (service_role) — o D1 decide o papel exato. Nada para anon/authenticated.
grant execute on function pts_hml.registrar_sessao_manual(jsonb, text) to service_role;
grant execute on function pts_hml.sessoes_manuais_recentes(integer) to service_role;

-- REVERSÃO (só se o D1 decidir; apaga o histórico de sessões):
-- drop function if exists pts_hml.sessoes_manuais_recentes(integer);
-- drop function if exists pts_hml.registrar_sessao_manual(jsonb, text);
-- drop table if exists pts_hml.sessoes_manuais;
-- drop function if exists pts_hml.sessoes_manuais_so_acrescenta();

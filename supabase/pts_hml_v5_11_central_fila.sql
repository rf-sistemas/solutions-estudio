-- PTS registro v5.11 (OD 016 · ORD-20261215-Z22CPK2T · parecer D3 nota 108 sobre a entrega SEW4K2EM). SÓ HOMOLOGAÇÃO.
-- Migração ISOLADA sobre o od015 vigente (v5.10). NÃO liga canal, NÃO muda permissão de ninguém, NÃO mexe em segredo nem em janela.
-- Leva para a central SQL o núcleo aprovado como referência (central/fila-core.mjs e central/comunicacao-core.mjs):
--  T1 trava transacional por agente: `central_travas` (uma ordem ativa por agente; PK garante) + `select … for update` no canal do
--     agente, que serializa teto/intervalo/trava do mesmo agente. Ordem que chega com o agente ocupado ESPERA na fila (fase
--     'aguardando', uma vez por ocupante) e sai por prioridade quando a trava é liberada. A trava sai sozinha (gatilho) quando a ordem
--     deixa de estar ativa: conclusão, impedimento, cancelamento, retomada ou nova tentativa.
--  T2 token autenticado (A9): o token NÃO nasce na central e NÃO vai no /fire. A sessão do agente gera o token (≥ 128 bits), reivindica
--     a trava vazia na 1ª fase (recebida/sessao_iniciada) por pedido AUTENTICADO do emissor dono do canal; o banco guarda só o sha256.
--     Token já usado não reivindica outra trava; as demais fases exigem o mesmo token. Fase repetida devolve 200 sem nova linha (F4);
--     em ordem encerrada, só com o token que a encerrou (A4).
--  T3 tentativas limitadas (F3/A3): `tentativas_canal` por ordem; falha do /fire (ou sem resultado em 2 min) volta a ordem para a fila
--     com espera 1-2-4 min e, na 3ª falha, impedimento. Acionamento que FALHOU não conta no teto nem no intervalo (só o aceito/pendente).
--     Ordem que já estava na fila (nova tentativa ou esperando a trava) ESPERA o intervalo em vez de ser impedida; ordem nova segue a
--     regra da v5.10 (impedimento), a não ser que config 'central_intervalo_vira_espera' = true (decisão do D3/Renato — R2).
--  T4 prazo de execução: ordem recebida/em execução sem sinal do agente em 90 min vira impedimento (libera a fila). Sinal = qualquer
--     fase do agente ou `sinal` com o token.
--  T5 mensagens central↔agente (C1–C5, A6, A7, A8): `central_mensagens` + histórico com cadeia; quem envia/confirma/responde é SEMPRE o
--     autenticado (emissor do canal, ou a porta painel/joana_mcp) — campo `de`/`por` declarado diferente → 403 (A7). Resposta só com
--     referência a um evento REAL do PTS, gravado pelo mesmo emissor depois da pergunta; o sha256 do evento fica na resposta (A6).
--     Pergunta igual só é "repetida" enquanto a anterior está aberta (A8); com `chave`, a chave manda.
--  T6 cadeia ancorada (A5): a 1ª fase ('emitida') leva a âncora da ordem = sha256(ordem assinada + assinatura) e, ao encerrar
--     (conclusão/impedimento), o último hash da cadeia vai para `central_ancoras` E para uma nota na tarefa do PTS (cadeia do registro).
--     O histórico de mensagens é ancorado do mesmo jeito (no máximo 1x por hora, na tarefa de config 'central_tarefa_ancora').
-- Fórmula do hash das fases (v5.7) e todas as operações da v5.10 continuam iguais; o que muda de comportamento está acima.
-- Volta: supabase/procedimentos/od016_v5_11_volta.sql. Roteiro: docs/acionamento/ord-20261215-z22cpk2t.md.

begin;

do $$ begin
  if to_regprocedure('pts_hml._central_impedir(pts_hml.ordens,text,text)') is null or to_regclass('pts_hml.janelas') is null then
    raise exception 'v5.11 exige o od015 com a v5.10 aplicada (pts_hml._central_impedir e pts_hml.janelas)'; end if;
end $$;

-- ------------------------------------------------------------------ configuração (valores = os do núcleo auditado)
insert into pts_hml.config (chave, valor) values
  ('central_canal_max_tentativas', '3'::jsonb), ('central_canal_espera_base_min', '1'::jsonb), ('central_prazo_execucao_min', '90'::jsonb),
  ('central_msg_prazo_min', '5'::jsonb), ('central_msg_max_reenvios', '2'::jsonb), ('central_intervalo_vira_espera', 'false'::jsonb)
  on conflict (chave) do nothing;

-- ------------------------------------------------------------------ colunas novas (todas com padrão; nada existente muda de valor)
alter table pts_hml.ordens add column if not exists tentativas_canal int not null default 0,
  add column if not exists proxima_em timestamptz, add column if not exists ancora text,
  add column if not exists token_final_sha256 text, add column if not exists aviso_espera text;
alter table pts_hml.acionamentos_central add column if not exists tentativa int;
alter table pts_hml.ordem_atividade drop constraint if exists ordem_atividade_fase_check;
alter table pts_hml.ordem_atividade add constraint ordem_atividade_fase_check check (fase in ('emitida','acionamento','acionamento_falhou','recebida',
  'sessao_iniciada','execucao','impedimento','conclusao','retomada','cancelada','aguardando','sinal','trava'));

-- ------------------------------------------------------------------ T1/T2 travas e tokens
create table if not exists pts_hml.central_travas (
  agente text primary key references pts_hml.agentes(id),
  ordem bigint not null unique references pts_hml.ordens(id),
  token_sha256 text check (token_sha256 ~ '^[0-9a-f]{64}$'),
  desde timestamptz not null default now(),
  reivindicada_em timestamptz);
create table if not exists pts_hml.central_tokens_usados (
  token_sha256 text primary key check (token_sha256 ~ '^[0-9a-f]{64}$'), agente text not null, ordem bigint not null, em timestamptz not null default now());
create table if not exists pts_hml.central_ancoras (
  id bigserial primary key, escopo text not null check (escopo in ('ordem','mensagens')), ordem bigint references pts_hml.ordens(id),
  ultimo_hash text not null, total int not null, tarefa text, seq int, em timestamptz not null default now());
alter table pts_hml.central_travas enable row level security;
alter table pts_hml.central_tokens_usados enable row level security;
alter table pts_hml.central_ancoras enable row level security;
revoke all on pts_hml.central_travas, pts_hml.central_tokens_usados, pts_hml.central_ancoras from public, anon, authenticated;
drop trigger if exists central_tokens_imutavel on pts_hml.central_tokens_usados;
create trigger central_tokens_imutavel before update or delete on pts_hml.central_tokens_usados for each row execute function pts_hml.ordem_atividade_imutavel();
drop trigger if exists central_ancoras_imutavel on pts_hml.central_ancoras;
create trigger central_ancoras_imutavel before update or delete on pts_hml.central_ancoras for each row execute function pts_hml.ordem_atividade_imutavel();

-- a trava sai sozinha quando a ordem deixa de estar ativa (qualquer caminho: fase, central, retomada, cancelamento, nova tentativa)
create or replace function pts_hml._central_trava_ordem() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare h text;
begin
  if old.estado in ('acionada','recebida','em_execucao') and new.estado not in ('acionada','recebida','em_execucao') then
    delete from pts_hml.central_travas where ordem = new.id returning token_sha256 into h;
    if h is not null then new.token_final_sha256 := h; end if;
  end if;
  return new;
end $$;
drop trigger if exists ordens_central_trava on pts_hml.ordens;
create trigger ordens_central_trava before update of estado on pts_hml.ordens for each row execute function pts_hml._central_trava_ordem();

-- ------------------------------------------------------------------ T6 âncora da ordem (dados assinados) e da cadeia
create or replace function pts_hml._ordem_ancora(p_ordem_id text, p_ord jsonb, p_assinatura jsonb) returns text language sql immutable as $$
  select encode(extensions.digest('PTS-ORDEM-ANCORA/1|' || p_ordem_id || '|' || p_ord::text || '|' || coalesce(p_assinatura::text, ''), 'sha256'), 'hex') $$;
create or replace function pts_hml._central_ancora_ordem() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
begin
  if new.ord is not null and new.ordem_id is not null and new.ancora is null then new.ancora := pts_hml._ordem_ancora(new.ordem_id, new.ord, new.assinatura); end if;
  return new;
end $$;
drop trigger if exists ordens_central_ancora on pts_hml.ordens;
create trigger ordens_central_ancora before insert on pts_hml.ordens for each row execute function pts_hml._central_ancora_ordem();
-- a 1ª fase leva a âncora no detalhe; roda ANTES do gatilho do hash (ordem alfabética: "a_ancora" < "hash"), então entra no hash
create or replace function pts_hml._fase_ancora() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare a text;
begin
  if new.fase = 'emitida' then
    select ancora into a from pts_hml.ordens where id = new.ordem;
    if a is not null then new.detalhe := left(coalesce(new.detalhe, ''), 1900) || ' · âncora ' || a; end if;
  end if;
  return new;
end $$;
drop trigger if exists ordem_atividade_a_ancora on pts_hml.ordem_atividade;
create trigger ordem_atividade_a_ancora before insert on pts_hml.ordem_atividade for each row execute function pts_hml._fase_ancora();

-- publica o último hash da ordem no PTS (nota na tarefa) e em central_ancoras; nunca derruba quem chamou
create or replace function pts_hml._central_ancorar(p_ordem bigint) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare o pts_hml.ordens; h text; n int; t pts_hml.tarefas; r jsonb; s int;
begin
  select * into o from pts_hml.ordens where id = p_ordem;
  select hash, (select count(*) from pts_hml.ordem_atividade where ordem = p_ordem) into h, n from pts_hml.ordem_atividade where ordem = p_ordem order by id desc limit 1;
  if h is null then return null; end if;
  begin
    select * into t from pts_hml.tarefas where id = o.tarefa;
    if t.id is not null then
      r := pts_hml.registrar_evento('solutions-estudio', t.id, t.seq + 1, 'orquestrador', now(), jsonb_build_object('tipo','nota','texto',
        '[central] âncora da ordem ' || o.ordem_id || ' (' || o.estado || '): ' || n || ' fases, último hash ' || h || ', âncora inicial ' || coalesce(o.ancora, '-')), null);
      if coalesce((r->>'status')::int, 0) between 200 and 299 then s := t.seq + 1; end if;
    end if;
  exception when others then s := null;
  end;
  insert into pts_hml.central_ancoras (escopo, ordem, ultimo_hash, total, tarefa, seq) values ('ordem', p_ordem, h, n, o.tarefa, s);
  return jsonb_build_object('ultimo_hash', h, 'fases', n, 'pts_seq', s);
end $$;

-- v5.10 _central_impedir + âncora na mesma nota (a nota continua opcional: se o registro recusar, impedimento e alerta ficam)
create or replace function pts_hml._central_impedir(o pts_hml.ordens, p_motivo text, p_detalhe text) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare t pts_hml.tarefas; nota boolean := false; h text; n int; r jsonb;
begin
  perform pts_hml._fase(o.id, o.para, 'impedimento', 'central: ' || p_detalhe, null, 'central');
  update pts_hml.ordens set reacionar = false where id = o.id;
  insert into pts_hml.alertas (chave, tipo, agente, ordem, detalhe) values ('impedida:' || o.id || ':' || p_motivo || ':' || o.reacionamentos, 'ordem_impedida', o.para, o.id,
    'ordem ' || o.ordem_id || ' impedida pela central (' || p_motivo || '): ' || p_detalhe) on conflict (chave) do nothing;
  select hash into h from pts_hml.ordem_atividade where ordem = o.id order by id desc limit 1;
  select count(*) into n from pts_hml.ordem_atividade where ordem = o.id;
  begin   -- a nota não pode derrubar a central: se o registro recusar, o impedimento e o alerta já ficaram gravados
    select * into t from pts_hml.tarefas where id = o.tarefa;
    if t.id is not null then
      r := pts_hml.registrar_evento('solutions-estudio', t.id, t.seq + 1, 'orquestrador', now(), jsonb_build_object('tipo','nota','texto',
        'Central → Joana: a ordem ' || o.ordem_id || ' para ' || o.para || ' foi IMPEDIDA (' || p_motivo || '): ' || p_detalhe ||
        '. Não houve acionamento. Para tentar de novo: nova ordem assinada dentro de uma janela aberta.' ||
        ' [âncora: ' || n || ' fases, último hash ' || coalesce(h, '-') || ']'), null);
      nota := coalesce((r->>'status')::int, 0) between 200 and 299;
    end if;
  exception when others then nota := false;
  end;
  if h is not null then insert into pts_hml.central_ancoras (escopo, ordem, ultimo_hash, total, tarefa, seq) values ('ordem', o.id, h, n, o.tarefa, case when nota then t.seq + 1 end); end if;
  return jsonb_build_object('acionar', false, 'motivo', p_motivo, 'impedida', true, 'nota_joana', nota);
end $$;

-- ------------------------------------------------------------------ T3 resultado do /fire com nova tentativa limitada
create or replace function pts_hml._central_resultado(p_acionamento bigint, p_status int, p_resposta text) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare oid bigint; o pts_hml.ordens; maxt int := coalesce((pts_hml.cfg('central_canal_max_tentativas'))::text::int, 3);
  base int := coalesce((pts_hml.cfg('central_canal_espera_base_min'))::text::int, 1); ate timestamptz;
begin
  select ordem into oid from pts_hml.acionamentos_central where id = p_acionamento and resultado = 'pendente' for update;
  if oid is null then return jsonb_build_object('status',409,'erro','acionamento inexistente ou já com resultado'); end if;
  select * into o from pts_hml.ordens where id = oid for update;
  if p_status between 200 and 299 or (o.estado <> 'acionada' and exists (select 1 from pts_hml.ordem_atividade x where x.ordem = oid and x.por <> 'central'
       and x.fase in ('recebida','sessao_iniciada','execucao','conclusao','impedimento','trava') and x.em >= (select em from pts_hml.acionamentos_central where id = p_acionamento))) then
    -- aceito pelo canal, ou a sessão do agente já chegou (o resultado do /fire não importa mais)
    update pts_hml.acionamentos_central set status_http = nullif(p_status, 0), concluido_em = now(), resultado = 'aceito',
      resposta = left(case when p_status between 200 and 299 then p_resposta else 'canal: ' || coalesce(p_resposta, '') || ' — a sessão do agente já registrou fase' end, 300) where id = p_acionamento;
    return jsonb_build_object('status',200,'aceito',true);
  end if;
  update pts_hml.acionamentos_central set status_http = nullif(p_status, 0), resposta = left(p_resposta, 300), concluido_em = now(), resultado = 'falhou' where id = p_acionamento;
  if o.estado <> 'acionada' then   -- a ordem já andou por outro caminho (retomada, cancelamento): registra a falha, sem nova tentativa
    perform pts_hml._fase(o.id, o.para, 'acionamento_falhou', 'canal respondeu ' || coalesce(nullif(p_status, 0)::text, 'erro') || ' (ordem já em ' || o.estado || '; sem nova tentativa)', null, 'central');
    return jsonb_build_object('status',200,'aceito',false,'obs','ordem já saiu de acionada; sem nova tentativa');
  end if;
  update pts_hml.ordens set tentativas_canal = tentativas_canal + 1 where id = oid returning * into o;
  perform pts_hml._fase(o.id, o.para, 'acionamento_falhou', 'canal respondeu ' || coalesce(nullif(p_status, 0)::text, 'erro') || ': ' || left(coalesce(p_resposta, ''), 160) ||
    ' (falha ' || o.tentativas_canal || ' de ' || maxt || ')', null, 'central');
  if o.tentativas_canal >= maxt then
    return pts_hml._central_impedir(o, 'canal', 'canal falhou ' || o.tentativas_canal || ' vezes seguidas; a fila do agente foi liberada') || jsonb_build_object('status',200,'aceito',false);
  end if;
  ate := now() + make_interval(mins => base * (2 ^ (o.tentativas_canal - 1))::int);
  update pts_hml.ordens set estado = 'pendente', atualizada_em = now(), reacionar = true, proxima_em = ate, aviso_espera = null where id = o.id;   -- gatilho solta a trava
  perform pts_hml._fase(o.id, o.para, 'aguardando', 'nova tentativa do canal às ' || to_char(ate at time zone 'UTC', 'HH24:MI"Z"') || ' (a falha não conta no teto nem no intervalo)', null, 'central');
  return jsonb_build_object('status',200,'aceito',false,'nova_tentativa_em',ate);
end $$;

-- ------------------------------------------------------------------ T5 mensagens
create table if not exists pts_hml.central_mensagens (
  id text primary key, de text not null, para text not null, tipo text not null check (tipo in ('ordem','pergunta','aviso','resposta')),
  ordem bigint references pts_hml.ordens(id), texto text not null check (length(texto) between 1 and 4000),
  em_resposta_a text references pts_hml.central_mensagens(id), chave text not null, impressao text not null,
  estado text not null default 'enviada' check (estado in ('enviada','confirmada','respondida','sem_confirmacao')),
  criada_em timestamptz not null default now(), enviada_em timestamptz not null default now(), reenvios int not null default 0,
  confirmada_em timestamptz, resposta text, pts_tarefa text, pts_seq int, pts_sha256 text,
  unique (de, chave), check (de <> para));
create index if not exists central_mensagens_para on pts_hml.central_mensagens (para, estado);
create table if not exists pts_hml.central_mensagens_hist (
  id bigserial primary key, msg text not null references pts_hml.central_mensagens(id), tipo text not null, por text not null,
  detalhe jsonb not null default '{}'::jsonb, em timestamptz not null default clock_timestamp(), hash_anterior text, hash text);
alter table pts_hml.central_mensagens enable row level security;
alter table pts_hml.central_mensagens_hist enable row level security;
revoke all on pts_hml.central_mensagens, pts_hml.central_mensagens_hist from public, anon, authenticated;
create or replace function pts_hml._msg_hash() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtext('pts_hml.central_mensagens_hist'));   -- cadeia única: um elo por vez
  select hash into new.hash_anterior from pts_hml.central_mensagens_hist order by id desc limit 1;
  new.hash := encode(extensions.digest(coalesce(new.hash_anterior, 'PTS-MSG/1') || '|' || new.msg || '|' || new.tipo || '|' || new.por || '|' ||
    new.detalhe::text || '|' || to_char(new.em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'sha256'), 'hex');
  return new;
end $$;
drop trigger if exists central_mensagens_hist_hash on pts_hml.central_mensagens_hist;
create trigger central_mensagens_hist_hash before insert on pts_hml.central_mensagens_hist for each row execute function pts_hml._msg_hash();
drop trigger if exists central_mensagens_hist_imutavel on pts_hml.central_mensagens_hist;
create trigger central_mensagens_hist_imutavel before update or delete on pts_hml.central_mensagens_hist for each row execute function pts_hml.ordem_atividade_imutavel();

-- A7: quem fala é SEMPRE o autenticado. Agente: emissor ativo dono do canal. Portas humanas: painel (Renato) e joana_mcp (Joana).
create or replace function pts_hml._central_quem(p jsonb) returns table (parte text, emissor text)
language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select c.agente, c.emissor from pts_hml.canais c join pts_hml.emissores e on e.id = c.emissor and e.ativo where p ? 'emissor' and c.emissor = p->>'emissor'
  union all select 'renato', 'solutions-estudio' where not (p ? 'emissor') and p->>'porta' = 'painel'
  union all select 'joana', 'solutions-estudio' where not (p ? 'emissor') and p->>'porta' = 'joana_mcp'
  union all select 'central', 'solutions-estudio' where not (p ? 'emissor') and p->>'porta' = 'central'
  limit 1 $$;

-- ------------------------------------------------------------------ porta única da v5.11 (service_role: pts-hml)
create or replace function public.pts_central_v511(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare o pts_hml.ordens; c pts_hml.canais; tv pts_hml.central_travas; m pts_hml.central_mensagens; ev pts_hml.eventos;
  ini timestamptz; n_ok int; ult timestamptz; ac bigint; reac boolean; na_fila boolean; h text; tok text; quem text; quem_em text;
  libera timestamptz; vmin int := coalesce((pts_hml.cfg('central_validade_min_min'))::text::int, 25); ok boolean; anterior text; r record;
  imp text; mid text; k text; n int; ant pts_hml.ordem_atividade; t pts_hml.tarefas;
begin
  -- ============ T1/T3 cancela do acionamento (substitui pts_central('acionar_checar') e ('acionamento_resultado'))
  if op = 'acionar_checar' then
    select * into o from pts_hml.ordens where id = (p->>'id')::bigint;
    if o.id is null then return jsonb_build_object('acionar', false, 'motivo', 'ordem inexistente'); end if;
    select * into c from pts_hml.canais where agente = o.para for update;          -- T1: serializa o agente (trava, teto, intervalo)
    select * into o from pts_hml.ordens where id = o.id for update;
    if o.estado <> 'pendente' then return jsonb_build_object('acionar', false, 'motivo', 'ordem não está pendente (' || o.estado || ')'); end if;
    reac := coalesce(p->>'reacionamento','') = 'true';
    na_fila := o.tentativas_canal > 0 or o.aviso_espera is not null;
    if o.proxima_em is not null and o.proxima_em > now() then
      update pts_hml.ordens set reacionar = true where id = o.id;
      return jsonb_build_object('acionar', false, 'motivo', 'aguardando nova tentativa do canal', 'ate', o.proxima_em);
    end if;
    select * into tv from pts_hml.central_travas where agente = o.para;
    if tv.agente is not null then                                                  -- T1: exclusão mútua → espera registrada (1x por ocupante)
      if o.aviso_espera is distinct from ('ocupado:' || tv.ordem) then
        perform pts_hml._fase(o.id, o.para, 'aguardando', 'agente ocupado com a ordem ' || (select ordem_id from pts_hml.ordens where id = tv.ordem) ||
          '; esta ordem espera na fila (prioridade ' || o.prioridade || ')', null, 'central');
      end if;
      update pts_hml.ordens set reacionar = true, aviso_espera = 'ocupado:' || tv.ordem where id = o.id;
      return jsonb_build_object('acionar', false, 'motivo', 'agente ocupado', 'ocupado_com', (select ordem_id from pts_hml.ordens where id = tv.ordem));
    end if;
    select jn.inicio into ini from pts_hml.janelas jn where jn.encerrada_em is null and jn.fim > now() and jn.agentes ? o.para;
    if ini is null or c.agente is null or not c.ativo or c.tipo = 'consulta' then
      if reac or na_fila then return pts_hml._central_impedir(o, 'janela', 'sem janela aberta para o agente'); end if;
      return jsonb_build_object('acionar', false, 'motivo', case when ini is null then 'sem janela aberta para o agente' else 'canal desligado ou de consulta' end);
    end if;
    if o.expira_em is not null and o.expira_em < now() + make_interval(mins => vmin) then
      return pts_hml._central_impedir(o, 'validade', 'validade insuficiente: a ordem vence às ' || to_char(o.expira_em at time zone 'UTC', 'HH24:MI"Z"') ||
        ', menos de ' || vmin || ' min; peça nova ordem com validade até o fim da janela');
    end if;
    -- A3: só acionamento aceito ou em curso conta no teto e no intervalo; falha de canal não consome
    select count(*), max(em) into n_ok, ult from pts_hml.acionamentos_central where agente = o.para and em >= ini and resultado <> 'falhou';
    if n_ok >= c.limite_dia then return pts_hml._central_impedir(o, 'teto', 'teto da janela atingido (' || c.limite_dia || ' acionamentos)'); end if;
    if ult is not null and ult > now() - make_interval(mins => c.intervalo_min) and not (reac and o.reacionamentos >= 1 and o.tentativas_canal = 0) then
      libera := ult + make_interval(mins => c.intervalo_min);
      if (na_fila or coalesce((pts_hml.cfg('central_intervalo_vira_espera'))::text::boolean, false))
         and (o.expira_em is null or o.expira_em >= libera + make_interval(mins => vmin)) then
        if o.aviso_espera is distinct from ('intervalo:' || libera) then
          perform pts_hml._fase(o.id, o.para, 'aguardando', 'intervalo mínimo do canal (' || c.intervalo_min || ' min): aciona a partir de ' || to_char(libera at time zone 'UTC', 'HH24:MI"Z"'), null, 'central');
        end if;
        update pts_hml.ordens set reacionar = true, proxima_em = libera, aviso_espera = 'intervalo:' || libera where id = o.id;
        return jsonb_build_object('acionar', false, 'motivo', 'intervalo mínimo', 'ate', libera);
      end if;
      return pts_hml._central_impedir(o, 'intervalo', 'intervalo mínimo do canal (' || c.intervalo_min || ' min) desde o último acionamento');
    end if;
    insert into pts_hml.central_travas (agente, ordem) values (o.para, o.id);       -- PK: no máximo uma por agente
    n := (select count(*) from pts_hml.acionamentos_central where ordem = o.id) + 1;
    insert into pts_hml.acionamentos_central (ordem, agente, tentativa) values (o.id, o.para, n) returning id into ac;
    update pts_hml.ordens set reacionar = false, proxima_em = null, aviso_espera = null where id = o.id;
    perform pts_hml._fase(o.id, o.para, 'acionamento', 'canal ' || c.tipo || ' chamado pela função (acionamento ' || ac || ', tentativa ' || n ||
      case when reac and o.reacionamentos >= 1 and o.tentativas_canal = 0 then ', retomada' else '' end || ')', null, 'central');
    return jsonb_build_object('acionar', true, 'acionamento', ac, 'agente', o.para, 'tipo', c.tipo, 'codigo', o.ordem_id, 'tentativa', n, 'idempotency_key', o.ordem_id || '-t' || n);

  elsif op = 'acionamento_resultado' then
    return pts_hml._central_resultado((p->>'acionamento')::bigint, coalesce((p->>'status_http')::int, 0), p->>'resposta');

  elsif op = 'reacionar_lista' then   -- a 1ª da fila de cada agente livre, por prioridade (a função confere a assinatura antes do /fire)
    return coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'ordem_id',x.ordem_id,'ord',x.ord,'assinatura',x.assinatura)) from (
      select distinct on (o2.para) o2.* from pts_hml.ordens o2
       where o2.reacionar and o2.estado = 'pendente' and (o2.proxima_em is null or o2.proxima_em <= now())
         and not exists (select 1 from pts_hml.central_travas t2 where t2.agente = o2.para)
       order by o2.para, case o2.prioridade when 'maxima' then 0 when 'alta' then 1 when 'normal' then 2 else 3 end, o2.id) x), '[]'::jsonb);

  -- ============ T2 fases do agente com token
  elsif op = 'fase' or op = 'sinal' then
    select o2.* into o from pts_hml.ordens o2 join pts_hml.canais cc on cc.agente = o2.para and cc.emissor = p->>'emissor' join pts_hml.emissores e on e.id = cc.emissor and e.ativo
     where o2.ordem_id = p->>'codigo' and o2.tipo <> 'controle' for update of o2;
    if o.id is null then return jsonb_build_object('status',404,'erro','ordem inexistente ou de outro agente'); end if;
    if op = 'fase' and coalesce(p->>'fase','') not in ('recebida','sessao_iniciada','execucao','impedimento','conclusao') then return jsonb_build_object('status',422,'erro','fase inválida'); end if;
    tok := coalesce(p->>'token', '');
    if tok !~ '^[0-9a-f]{32,128}$' then return jsonb_build_object('status',422,'erro','token da sessão ausente ou inválido (32 a 128 hex; gerado pela sessão, nunca vem no /fire)'); end if;
    h := encode(extensions.digest(tok, 'sha256'), 'hex');
    if o.estado in ('concluida','cancelada','recusada','impedida') then   -- A4
      if op = 'fase' and o.token_final_sha256 = h and exists (select 1 from pts_hml.ordem_atividade where ordem = o.id and fase = p->>'fase' and por = p->>'emissor') then
        return jsonb_build_object('status',200,'codigo',o.ordem_id,'repetida',true); end if;
      return jsonb_build_object('status',409,'erro','ordem já encerrada (' || o.estado || ')');
    end if;
    select * into tv from pts_hml.central_travas where ordem = o.id for update;
    if tv.agente is null then return jsonb_build_object('status',409,'erro','ordem sem trava ativa (estado ' || o.estado || '); aguarde o acionamento'); end if;
    if tv.token_sha256 is null then
      if op = 'sinal' or p->>'fase' not in ('recebida','sessao_iniciada') then return jsonb_build_object('status',403,'erro','trava ainda não reivindicada: a 1ª fase da sessão é recebida ou sessao_iniciada'); end if;
      if exists (select 1 from pts_hml.central_tokens_usados where token_sha256 = h) then return jsonb_build_object('status',403,'erro','token já usado em outra trava; gere um token novo para esta sessão'); end if;
      insert into pts_hml.central_tokens_usados (token_sha256, agente, ordem) values (h, o.para, o.id);
      update pts_hml.central_travas set token_sha256 = h, reivindicada_em = now() where agente = tv.agente;
      perform pts_hml._fase(o.id, o.para, 'trava', 'trava reivindicada pela sessão (token sha256 ' || left(h, 16) || '…)', left(p->>'sessao', 200), p->>'emissor');
      tv.token_sha256 := h;
    elsif tv.token_sha256 <> h then
      return jsonb_build_object('status',403,'erro','token da trava não confere (outra sessão ou trava já liberada)');
    end if;
    if op = 'sinal' then
      if not exists (select 1 from pts_hml.ordem_atividade where ordem = o.id and por = p->>'emissor' and em > now() - interval '5 minutes') then
        perform pts_hml._fase(o.id, o.para, 'sinal', left(coalesce(p->>'detalhe', 'sessão ativa'), 300), left(p->>'sessao', 200), p->>'emissor');
      end if;
      return jsonb_build_object('status',200,'codigo',o.ordem_id);
    end if;
    if exists (select 1 from pts_hml.ordem_atividade where ordem = o.id and fase = p->>'fase' and por = p->>'emissor' and em >= tv.desde) then
      return jsonb_build_object('status',200,'codigo',o.ordem_id,'repetida',true); end if;
    if not ((p->>'fase' = 'recebida' and o.estado = 'acionada') or (p->>'fase' = 'sessao_iniciada' and o.estado in ('acionada','recebida'))
         or (p->>'fase' = 'execucao' and o.estado = 'recebida') or (p->>'fase' = 'conclusao' and o.estado = 'em_execucao')
         or (p->>'fase' = 'impedimento' and o.estado in ('acionada','recebida','em_execucao'))) then
      return jsonb_build_object('status',409,'erro','fase ' || (p->>'fase') || ' fora de ordem (estado ' || o.estado || ')'); end if;
    if p->>'fase' in ('impedimento','conclusao') and coalesce(p->>'detalhe','') = '' then return jsonb_build_object('status',422,'erro','impedimento e conclusão precisam de detalhe'); end if;
    perform pts_hml._fase(o.id, o.para, p->>'fase', p->>'detalhe', p->>'sessao', p->>'emissor');
    if p->>'fase' in ('conclusao','impedimento') then
      return jsonb_build_object('status',201,'codigo',o.ordem_id,'ancora', pts_hml._central_ancorar(o.id));
    end if;
    return jsonb_build_object('status',201,'codigo',o.ordem_id);

  -- ============ T5 mensagens (de/por = o autenticado; nunca o declarado)
  elsif op in ('msg_enviar','msg_confirmar','msg_responder','msg_caixa') then
    select q.parte, q.emissor into quem, quem_em from pts_hml._central_quem(p) q;
    if quem is null then return jsonb_build_object('status',403,'erro','remetente não autenticado'); end if;
    if (p ? 'de' and p->>'de' <> quem) or (p ? 'por' and p->>'por' <> quem) then
      return jsonb_build_object('status',403,'erro','A7: de/por declarado (' || coalesce(p->>'de', p->>'por') || ') não é o autenticado (' || quem || ')'); end if;
    if op = 'msg_caixa' then
      return jsonb_build_object('status',200,'mensagens', coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'de',x.de,'tipo',x.tipo,'ordem',(select ordem_id from pts_hml.ordens where id = x.ordem),
        'texto',x.texto,'estado',x.estado,'em_resposta_a',x.em_resposta_a,'enviada_em',x.enviada_em) order by x.criada_em)
        from pts_hml.central_mensagens x where x.para = quem and x.estado in ('enviada','confirmada')), '[]'::jsonb));
    end if;
    if op = 'msg_enviar' then
      if coalesce(p->>'tipo','') not in ('ordem','pergunta','aviso') then return jsonb_build_object('status',422,'erro','tipo inválido (resposta só por msg_responder)'); end if;
      if not (p->>'para' in ('central','joana','renato') or exists (select 1 from pts_hml.agentes where id = p->>'para')) then return jsonb_build_object('status',422,'erro','destinatário desconhecido'); end if;
      if p->>'para' = quem then return jsonb_build_object('status',422,'erro','mensagem para si mesmo'); end if;
      if coalesce(length(trim(p->>'texto')), 0) = 0 or length(p->>'texto') > 4000 then return jsonb_build_object('status',422,'erro','texto vazio ou longo demais'); end if;
      if p ? 'ordem' and not exists (select 1 from pts_hml.ordens where ordem_id = p->>'ordem') then return jsonb_build_object('status',422,'erro','ordem inexistente'); end if;
      if p ? 'chave' and coalesce(p->>'chave','') !~ '^[A-Za-z0-9._:-]{1,80}$' then return jsonb_build_object('status',422,'erro','chave inválida'); end if;
      imp := encode(extensions.digest(jsonb_build_object('de',quem,'para',p->>'para','tipo',p->>'tipo','ordem',p->>'ordem','texto',p->>'texto')::text, 'sha256'), 'hex');
      if p ? 'chave' then
        select * into m from pts_hml.central_mensagens where de = quem and chave = p->>'chave';
        if m.id is not null then
          if m.impressao = imp then return jsonb_build_object('status',200,'id',m.id,'repetida',true); end if;
          return jsonb_build_object('status',422,'erro','chave já usada com outro conteúdo');
        end if;
        k := p->>'chave';
      else   -- A8: igual e ABERTA → a mesma; encerrada → nova
        select * into m from pts_hml.central_mensagens where de = quem and impressao = imp and estado in ('enviada','confirmada') and chave like 'auto:%' order by criada_em desc limit 1;
        if m.id is not null then return jsonb_build_object('status',200,'id',m.id,'repetida',true); end if;
        k := 'auto:' || gen_random_uuid();
      end if;
      mid := 'MSG-' || left(encode(extensions.digest(imp || '|' || k, 'sha256'), 'hex'), 24);
      insert into pts_hml.central_mensagens (id, de, para, tipo, ordem, texto, chave, impressao)
        values (mid, quem, p->>'para', p->>'tipo', (select id from pts_hml.ordens where ordem_id = p->>'ordem'), p->>'texto', k, imp);
      insert into pts_hml.central_mensagens_hist (msg, tipo, por, detalhe) values (mid, 'enviada', quem, jsonb_build_object('para', p->>'para', 'tipo', p->>'tipo', 'ordem', p->>'ordem', 'impressao', imp));
      return jsonb_build_object('status',201,'id',mid);
    end if;
    select * into m from pts_hml.central_mensagens where id = p->>'id' for update;
    if m.id is null then return jsonb_build_object('status',404,'erro','mensagem desconhecida'); end if;
    if m.para <> quem then return jsonb_build_object('status',403,'erro','só o destinatário ' || case when op = 'msg_confirmar' then 'confirma' else 'responde' end); end if;
    if m.estado = 'sem_confirmacao' then return jsonb_build_object('status',410,'erro','prazo de confirmação esgotado; a central já registrou alerta'); end if;
    if op = 'msg_confirmar' then
      if m.estado <> 'enviada' then return jsonb_build_object('status',200,'repetida',true); end if;
      update pts_hml.central_mensagens set estado = 'confirmada', confirmada_em = now() where id = m.id;
      insert into pts_hml.central_mensagens_hist (msg, tipo, por) values (m.id, 'confirmada', quem);
      return jsonb_build_object('status',201);
    end if;
    -- msg_responder
    if m.estado = 'enviada' then return jsonb_build_object('status',409,'erro','confirme antes de responder'); end if;
    if coalesce(p->'pts'->>'tarefa','') !~ '^TSK-[0-9A-Z-]{6,30}$' or coalesce(p->'pts'->>'seq','') !~ '^[1-9][0-9]{0,6}$' then
      return jsonb_build_object('status',422,'erro','resposta sem referência PTS válida (tarefa, seq)'); end if;
    if m.estado = 'respondida' then
      if m.pts_tarefa = p->'pts'->>'tarefa' and m.pts_seq = (p->'pts'->>'seq')::int then return jsonb_build_object('status',200,'id',m.resposta,'repetida',true); end if;
      return jsonb_build_object('status',409,'erro','já respondida com outra referência');
    end if;
    if coalesce(length(trim(p->>'texto')), 0) = 0 or length(p->>'texto') > 4000 then return jsonb_build_object('status',422,'erro','texto vazio ou longo demais'); end if;
    -- A6: o evento existe, foi gravado pelo MESMO emissor autenticado e depois da pergunta
    select * into ev from pts_hml.eventos where tarefa = p->'pts'->>'tarefa' and seq = (p->'pts'->>'seq')::int;
    if ev.tarefa is null then return jsonb_build_object('status',422,'erro','A6: evento PTS inexistente'); end if;
    if ev.emissor <> quem_em then return jsonb_build_object('status',422,'erro','A6: o evento PTS não foi gravado por quem responde'); end if;
    if ev.gravado_em < m.criada_em then return jsonb_build_object('status',422,'erro','A6: o evento PTS é anterior à pergunta'); end if;
    k := 'resp:' || m.id;
    mid := 'MSG-' || left(encode(extensions.digest(m.id || '|' || k || '|' || ev.sha256, 'sha256'), 'hex'), 24);
    insert into pts_hml.central_mensagens (id, de, para, tipo, ordem, texto, em_resposta_a, chave, impressao, estado, pts_tarefa, pts_seq, pts_sha256)
      values (mid, quem, m.de, 'resposta', m.ordem, p->>'texto', m.id, k, encode(extensions.digest(p->>'texto', 'sha256'), 'hex'), 'enviada', ev.tarefa, ev.seq, ev.sha256);
    update pts_hml.central_mensagens set estado = 'respondida', resposta = mid, pts_tarefa = ev.tarefa, pts_seq = ev.seq, pts_sha256 = ev.sha256 where id = m.id;
    insert into pts_hml.central_mensagens_hist (msg, tipo, por, detalhe) values (mid, 'enviada', quem, jsonb_build_object('para', m.de, 'tipo', 'resposta', 'em_resposta_a', m.id));
    insert into pts_hml.central_mensagens_hist (msg, tipo, por, detalhe) values (m.id, 'respondida', quem, jsonb_build_object('resposta', mid, 'pts', jsonb_build_object('tarefa', ev.tarefa, 'seq', ev.seq, 'sha256', ev.sha256)));
    return jsonb_build_object('status',201,'id',mid,'pts_sha256',ev.sha256);

  -- ============ T6 conferência das cadeias (recalcula e compara com a âncora da ordem e a publicada)
  elsif op = 'conferir_fases' then
    select * into o from pts_hml.ordens where ordem_id = p->>'codigo';
    if o.id is null then return jsonb_build_object('status',404); end if;
    ok := o.ancora is null or o.ancora = pts_hml._ordem_ancora(o.ordem_id, o.ord, o.assinatura);
    anterior := null; n := 0;
    for ant in select * from pts_hml.ordem_atividade where ordem = o.id order by id loop
      if ant.hash is null then continue; end if;
      n := n + 1;
      if n = 1 and o.ancora is not null and position(o.ancora in coalesce(ant.detalhe, '')) = 0 then ok := false; end if;
      if coalesce(ant.hash_anterior, '') <> coalesce(anterior, '') or ant.hash <> encode(extensions.digest(coalesce(ant.hash_anterior, 'PTS-FASE/1') || '|' || ant.ordem || '|' || ant.agente || '|' || ant.fase || '|' ||
          coalesce(ant.detalhe, '') || '|' || coalesce(ant.sessao, '') || '|' || ant.por || '|' || to_char(ant.em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'sha256'), 'hex') then ok := false; end if;
      anterior := ant.hash;
    end loop;
    -- cada âncora publicada tem de ser um elo desta cadeia
    if exists (select 1 from pts_hml.central_ancoras a where a.ordem = o.id and not exists (select 1 from pts_hml.ordem_atividade x where x.ordem = o.id and x.hash = a.ultimo_hash)) then ok := false; end if;
    return jsonb_build_object('codigo', o.ordem_id, 'integra', ok, 'ultimo_hash', anterior, 'fases', n, 'ancora_ordem', o.ancora,
      'publicadas', coalesce((select jsonb_agg(jsonb_build_object('hash',a.ultimo_hash,'fases',a.total,'tarefa',a.tarefa,'seq',a.seq) order by a.id) from pts_hml.central_ancoras a where a.ordem = o.id), '[]'::jsonb));
  elsif op = 'conferir_mensagens' then
    anterior := null; ok := true; n := 0;
    for r in select * from pts_hml.central_mensagens_hist order by id loop
      n := n + 1;
      if coalesce(r.hash_anterior, '') <> coalesce(anterior, '') or r.hash <> encode(extensions.digest(coalesce(r.hash_anterior, 'PTS-MSG/1') || '|' || r.msg || '|' || r.tipo || '|' || r.por || '|' ||
          r.detalhe::text || '|' || to_char(r.em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'sha256'), 'hex') then ok := false; end if;
      anterior := r.hash;
    end loop;
    if exists (select 1 from pts_hml.central_ancoras a where a.escopo = 'mensagens' and not exists (select 1 from pts_hml.central_mensagens_hist x where x.hash = a.ultimo_hash)) then ok := false; end if;
    return jsonb_build_object('integra', ok, 'elos', n, 'ultimo_hash', anterior);

  elsif op = 'ciclo' then   -- chamado pela função a cada 2 min junto do ciclo atual (o cron SQL chama pts_hml.central_ciclo, que já inclui isto)
    return pts_hml._central_ciclo_v511();
  end if;
  return jsonb_build_object('status',400,'erro','operação desconhecida');
end $$;

-- ------------------------------------------------------------------ T3/T4/T5/T6 passos do ciclo
create or replace function pts_hml._central_ciclo_v511() returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare r record; o pts_hml.ordens; n_sem int := 0; n_prazo int := 0; n_val int := 0; n_re int := 0; n_esg int := 0; h text; n int; t pts_hml.tarefas; s int; x jsonb;
  pe int := coalesce((pts_hml.cfg('central_prazo_execucao_min'))::text::int, 90); vmin int := coalesce((pts_hml.cfg('central_validade_min_min'))::text::int, 25);
  mp int := coalesce((pts_hml.cfg('central_msg_prazo_min'))::text::int, 5); mr int := coalesce((pts_hml.cfg('central_msg_max_reenvios'))::text::int, 2);
begin
  -- /fire sem resultado em 2 min: falha com nova tentativa limitada (T3)
  for r in select id from pts_hml.acionamentos_central where resultado = 'pendente' and em < now() - interval '2 minutes' loop
    perform pts_hml._central_resultado(r.id, 0, 'sem resultado registrado em 2 min'); n_sem := n_sem + 1;
  end loop;
  -- T4: execução sem sinal do agente no prazo libera a fila
  for r in select o2.id from pts_hml.ordens o2 where o2.estado in ('recebida','em_execucao')
             and coalesce((select max(a.em) from pts_hml.ordem_atividade a where a.ordem = o2.id), o2.atualizada_em) < now() - make_interval(mins => pe) loop
    select * into o from pts_hml.ordens where id = r.id;
    perform pts_hml._central_impedir(o, 'prazo', 'sem sinal do agente em ' || pe || ' min de execução; trava liberada'); n_prazo := n_prazo + 1;
  end loop;
  -- quem espera na fila e já não tem validade para ser acionado vira impedimento (nunca fica parado sem registro)
  for r in select o2.id from pts_hml.ordens o2 where o2.estado = 'pendente' and o2.reacionar and o2.expira_em is not null and o2.expira_em < now() + make_interval(mins => vmin) loop
    select * into o from pts_hml.ordens where id = r.id;
    perform pts_hml._central_impedir(o, 'validade', 'esperou na fila e ficou com menos de ' || vmin || ' min de validade'); n_val := n_val + 1;
  end loop;
  -- mensagens: reenvio limitado; esgotado → sem_confirmacao + alerta
  for r in select * from pts_hml.central_mensagens where estado = 'enviada' and enviada_em < now() - make_interval(mins => mp) for update loop
    if r.reenvios < mr then
      update pts_hml.central_mensagens set reenvios = reenvios + 1, enviada_em = now() where id = r.id;
      insert into pts_hml.central_mensagens_hist (msg, tipo, por, detalhe) values (r.id, 'reenviada', 'central', jsonb_build_object('vez', r.reenvios + 1));
      n_re := n_re + 1;
    else
      update pts_hml.central_mensagens set estado = 'sem_confirmacao' where id = r.id;
      insert into pts_hml.central_mensagens_hist (msg, tipo, por, detalhe) values (r.id, 'sem_confirmacao', 'central', jsonb_build_object('para', r.para));
      insert into pts_hml.alertas (chave, tipo, agente, ordem, detalhe) values ('msg:' || r.id, 'mensagem_sem_confirmacao', r.para, r.ordem,
        'mensagem ' || r.id || ' (' || r.tipo || ') de ' || r.de || ' para ' || r.para || ' sem confirmação depois de ' || mr || ' reenvios') on conflict (chave) do nothing;
      n_esg := n_esg + 1;
    end if;
  end loop;
  -- âncora do histórico de mensagens: no máximo 1x por hora, se cresceu
  select hash, (select count(*) from pts_hml.central_mensagens_hist) into h, n from pts_hml.central_mensagens_hist order by id desc limit 1;
  if h is not null and not exists (select 1 from pts_hml.central_ancoras where escopo = 'mensagens' and (ultimo_hash = h or em > now() - interval '1 hour')) then
    begin
      select * into t from pts_hml.tarefas where id = (pts_hml.cfg('central_tarefa_ancora'))#>>'{}';
      if t.id is not null then
        x := pts_hml.registrar_evento('solutions-estudio', t.id, t.seq + 1, 'orquestrador', now(), jsonb_build_object('tipo','nota','texto',
          '[central] âncora do histórico de mensagens: ' || n || ' elos, último hash ' || h), null);
        if coalesce((x->>'status')::int, 0) between 200 and 299 then s := t.seq + 1; end if;
      end if;
    exception when others then s := null;
    end;
    insert into pts_hml.central_ancoras (escopo, ultimo_hash, total, tarefa, seq) values ('mensagens', h, n, t.id, s);
  end if;
  return jsonb_build_object('sem_resultado', n_sem, 'prazo_execucao', n_prazo, 'validade_fila', n_val, 'msg_reenviadas', n_re, 'msg_sem_confirmacao', n_esg);
end $$;

-- o ciclo SQL (cron 2 min) da v5.7 passa a usar o T3 para /fire sem resultado e roda os passos novos; o resto é igual à v5.7
create or replace function pts_hml.central_ciclo() returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare r record; n_imp int := 0; n_rea int := 0; n_al int := 0; prazo int := coalesce((pts_hml.cfg('central_prazo_sessao_min'))::text::int, 20);
  v jsonb := coalesce(pts_hml.cfg('vigia_universal_min'), '{}'::jsonb); novos jsonb;
begin
  novos := pts_hml._central_ciclo_v511();
  -- (4) retomada automática limitada a 1 (v5.7)
  for r in select o.* from pts_hml.ordens o where o.estado = 'acionada' and o.atualizada_em < now() - make_interval(mins => prazo) loop
    if r.reacionamentos < 1 then
      perform pts_hml._fase(r.id, r.para, 'retomada', 'sem sessão em ' || prazo || ' min: reacionamento automático 1 de 1', null, 'central');
      update pts_hml.ordens set reacionamentos = reacionamentos + 1, reacionar = true, estado = 'pendente' where id = r.id;
      n_rea := n_rea + 1;
    else
      perform pts_hml._fase(r.id, r.para, 'impedimento', 'sem sessão depois do reacionamento automático; precisa do Renato', null, 'central');
      if not exists (select 1 from pts_hml.decisoes where tarefa = r.tarefa and motivo = 'agente_parado' and decidido_em is null) then
        insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (r.tarefa, 'agente_parado', 'Ordem ' || r.ordem_id || ' para ' || r.para || ' ficou sem sessão mesmo após reacionar.');
      end if;
      n_imp := n_imp + 1;
    end if;
  end loop;
  -- (3) vigia universal (v5.7)
  for r in select o.* from pts_hml.ordens o left join pts_hml.canais c on c.agente = o.para
            where o.estado = 'pendente' and o.tipo <> 'controle' and not coalesce(c.ativo, false) and o.criada_em < now() - make_interval(mins => coalesce((v->>'pendente_sem_canal')::int, 30)) loop
    insert into pts_hml.alertas (chave, tipo, agente, ordem, detalhe) values ('pendente:' || r.id, 'pendente_sem_canal', r.para, r.id,
      'ordem ' || r.ordem_id || ' pendente há mais de ' || coalesce((v->>'pendente_sem_canal')::int, 30) || ' min e o canal do agente está desligado') on conflict (chave) do nothing;
    if found then n_al := n_al + 1; end if;
  end loop;
  for r in select o.* from pts_hml.ordens o where o.estado = 'acionada'
             and o.atualizada_em < now() - make_interval(mins => coalesce((v->>'sem_recebida')::int, 5)) loop
    insert into pts_hml.alertas (chave, tipo, agente, ordem, detalhe) values ('semrecebida:' || r.id || ':' || r.reacionamentos, 'sem_recebida', r.para, r.id,
      'ordem ' || r.ordem_id || ' acionada há mais de ' || coalesce((v->>'sem_recebida')::int, 5) || ' min sem "recebida"') on conflict (chave) do nothing;
    if found then n_al := n_al + 1; end if;
  end loop;
  for r in select cx.* from pts_hml.caixa cx join pts_hml.agentes a on a.id = cx.agente and a.modo = 'manual'
            where cx.recebido_em is null and cx.criado_em < now() - make_interval(mins => coalesce((v->>'recado_parado')::int, 30)) loop
    insert into pts_hml.alertas (chave, tipo, agente, caixa, detalhe) values ('recado:' || r.id, 'recado_parado', r.agente, r.id,
      'recado ' || r.motivo || ' na caixa de ' || r.agente || ' (tarefa ' || r.tarefa || ') parado: nota não desperta agente; para acionar, use ordem assinada') on conflict (chave) do nothing;
    if found then n_al := n_al + 1; end if;
  end loop;
  return jsonb_build_object('impedidas', n_imp, 'reacionar', n_rea, 'alertas', n_al, 'v511', novos);
end $$;

-- ------------------------------------------------------------------ nenhum caminho antigo contorna a trava
-- As portas atuais são RENOMEADAS (pts_central → pts_central_v510; pts_central_v57 → pts_central_v57_base) e ganham uma casca com o
-- mesmo nome: 'acionar_checar', 'acionamento_resultado' e 'fase' (pts_central) e 'reacionar_lista' (pts_central_v57) vão para a v5.11;
-- todo o resto segue para a versão anterior, sem mudança. Assim o pts-hml e o mcp-estudio (que chamam pts_central) passam pela trava
-- sem precisar de mudança para acionar; a fase passa a exigir o token (a função só precisa repassar o campo).
do $$ begin
  if to_regprocedure('public.pts_central_v510(text,jsonb)') is null then alter function public.pts_central(text, jsonb) rename to pts_central_v510; end if;
  if to_regprocedure('public.pts_central_v57_base(text,jsonb)') is null then alter function public.pts_central_v57(text, jsonb) rename to pts_central_v57_base; end if;
end $$;
create or replace function public.pts_central(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
begin
  if op in ('acionar_checar','acionamento_resultado','fase') then return public.pts_central_v511(op, p); end if;
  return public.pts_central_v510(op, p);
end $$;
create or replace function public.pts_central_v57(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
begin
  if op = 'reacionar_lista' then return public.pts_central_v511(op, p); end if;
  return public.pts_central_v57_base(op, p);
end $$;
revoke all on function public.pts_central(text, jsonb), public.pts_central_v57(text, jsonb), public.pts_central_v510(text, jsonb), public.pts_central_v57_base(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_central(text, jsonb), public.pts_central_v57(text, jsonb) to service_role;

-- ------------------------------------------------------------------ permissões: só service_role chama a porta nova; nada é exposto
revoke all on function public.pts_central_v511(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_central_v511(text, jsonb) to service_role;
revoke all on function pts_hml._central_ciclo_v511(), pts_hml._central_resultado(bigint, int, text), pts_hml._central_ancorar(bigint),
  pts_hml._central_quem(jsonb), pts_hml._central_impedir(pts_hml.ordens, text, text), pts_hml.central_ciclo() from public, anon, authenticated;

notify pgrst, 'reload schema';
commit;

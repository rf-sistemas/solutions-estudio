-- PTS registro v5.13 (OD 016 · ORD-20261216-9B25S04M · A3 "P0.3 completo no servidor e registro durável no banco"). SÓ HOMOLOGAÇÃO,
-- SÓ PG16 LOCAL até autorização própria do Renato (P-5, nota 145). Migração ISOLADA: só ACRESCENTA (tabelas e funções novas);
-- nenhuma função existente é trocada, nenhuma permissão é concedida, nenhum canal/segredo/janela é tocado.
--
-- P-2 ESTADO CANÔNICO (nota 145). Texto exato, UTF-8, campos fixos separados por '|' (nenhum campo pode conter '|': todos são
-- validados por padrão antes):
--   PTS-MAESTRO-ESTADO/1|<ordem_id>|<ordens.estado>|<tarefa>|<tarefas.seq>|<sha256 do último evento da tarefa ou ->|<hash da última fase da ordem ou ->
--   estado_sha256 = sha256 hex (minúsculo) desse texto. pts_hml.maestro_estado(ordem, tarefa) devolve os dois.
-- P0.3 no servidor: pts_hml.registrar_maestro confere, NA MESMA TRANSAÇÃO e com `for update` na tarefa e na ordem:
--   seq = tarefa.seq + 1; estado atual da ordem = o lido; estado_sha256 atual = o lido. Qualquer diferença ⇒ 409 SEM escrita.
--   Só então grava o evento real no PTS (pts_hml.registrar_evento, a mesma regra de sempre) e o registro durável em eventos_maestro.
-- Idempotência durável: chave_idempotencia única. Repetição com o MESMO conteúdo e o mesmo emissor devolve o registro existente
--   (200, repetido); com conteúdo diferente ⇒ 409. A trava da tarefa serializa as concorrentes, então a 2ª vê a 1ª (sem duplicar).
-- Cadeia por tarefa (E2-01/E2-03): hash = sha256('PTS-MAESTRO-EV/1|' || anterior || '|' || id || '|' || tarefa || '|' || seq || '|' ||
--   chave || '|' || corpo_sha256 || '|' || estado_sha256 || '|' || pts_sha256). O gatilho de inserção RECONFERE o anterior (= cauda atual)
--   e o hash; a tabela é imutável. Âncora externa: maestro_ancorar grava (seq, hash, total) em maestro_ancoras e numa nota do PTS;
--   maestro_conferir recalcula a cadeia, cruza com pts_hml.eventos e detecta cauda truncada frente à última âncora.
-- A-03 (nota 151, ORD-20261216-RYEKW9NL): TRUNCATE recusado por gatilho de instrução nas duas tabelas (o gatilho por linha não pega
--   TRUNCATE); e maestro_conferir também confere a cadeia contra a ÚLTIMA NOTA-ÂNCORA GRAVADA NO PTS (emissor solutions-estudio,
--   por orquestrador), que vive na cadeia própria do PTS: mesmo que alguém com acesso de dono desligue os gatilhos e apague
--   eventos_maestro E maestro_ancoras, a nota do PTS continua lá e a conferência acusa a perda.
-- Volta: supabase/procedimentos/od016_v5_13_volta.sql (remove só a porta de escrita; tabelas e conferência ficam).

begin;

do $$ begin
  if to_regprocedure('pts_hml.registrar_evento(text,text,integer,text,timestamp with time zone,jsonb,text)') is null
     or to_regclass('pts_hml.ordens') is null or to_regclass('pts_hml.ordem_atividade') is null then
    raise exception 'v5.13 exige o registro com a central (pts_hml.registrar_evento, ordens, ordem_atividade)'; end if;
end $$;

create table if not exists pts_hml.eventos_maestro (
  id                 text primary key check (id ~ '^MEV-[0-9a-f]{24}$'),
  chave_idempotencia text not null unique check (chave_idempotencia ~ '^[A-Za-z0-9._:-]{8,128}$'),
  emissor            text not null,
  tarefa             text not null references pts_hml.tarefas(id),
  seq                int not null check (seq > 0),
  ordem_id           text not null,
  ordem_estado       text not null,
  estado_sha256      text not null check (estado_sha256 ~ '^[0-9a-f]{64}$'),
  corpo_sha256       text not null check (corpo_sha256 ~ '^[0-9a-f]{64}$'),
  pts_sha256         text not null check (pts_sha256 ~ '^[0-9a-f]{64}$'),
  hash_anterior      text check (hash_anterior ~ '^[0-9a-f]{64}$'),
  hash               text not null check (hash ~ '^[0-9a-f]{64}$'),
  gravado_em         timestamptz not null default clock_timestamp(),
  unique (tarefa, seq));
create table if not exists pts_hml.maestro_ancoras (
  id bigserial primary key, tarefa text not null references pts_hml.tarefas(id), seq int not null, hash text not null, total int not null,
  pts_seq int, em timestamptz not null default clock_timestamp());
alter table pts_hml.eventos_maestro enable row level security;
alter table pts_hml.maestro_ancoras enable row level security;
revoke all on pts_hml.eventos_maestro, pts_hml.maestro_ancoras from public, anon, authenticated;

create or replace function pts_hml._maestro_hash(p_anterior text, p_id text, p_tarefa text, p_seq int, p_chave text, p_corpo text, p_estado text, p_pts text)
returns text language sql immutable as $$
  select encode(extensions.digest('PTS-MAESTRO-EV/1|' || coalesce(p_anterior, '-') || '|' || p_id || '|' || p_tarefa || '|' || p_seq || '|' ||
    p_chave || '|' || p_corpo || '|' || p_estado || '|' || p_pts, 'sha256'), 'hex') $$;

-- cadeia conferida no insert (inclusive insert direto, fora da função): anterior = cauda atual, seq crescente, hash recalculado
create or replace function pts_hml._maestro_cadeia() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare cauda pts_hml.eventos_maestro;
begin
  perform pg_advisory_xact_lock(hashtext('pts_hml.eventos_maestro:' || new.tarefa));
  select * into cauda from pts_hml.eventos_maestro where tarefa = new.tarefa order by seq desc limit 1;
  if new.hash_anterior is distinct from cauda.hash then raise exception 'cadeia MAESTRO: hash_anterior não é a cauda da tarefa %', new.tarefa; end if;
  if cauda.seq is not null and new.seq <= cauda.seq then raise exception 'cadeia MAESTRO: seq % não avança (cauda %)', new.seq, cauda.seq; end if;
  if new.hash <> pts_hml._maestro_hash(new.hash_anterior, new.id, new.tarefa, new.seq, new.chave_idempotencia, new.corpo_sha256, new.estado_sha256, new.pts_sha256) then
    raise exception 'cadeia MAESTRO: hash não confere'; end if;
  return new;
end $$;
drop trigger if exists eventos_maestro_cadeia on pts_hml.eventos_maestro;
create trigger eventos_maestro_cadeia before insert on pts_hml.eventos_maestro for each row execute function pts_hml._maestro_cadeia();
create or replace function pts_hml._maestro_imutavel() returns trigger language plpgsql as $$
begin raise exception 'registro MAESTRO não se altera nem se apaga'; end $$;
drop trigger if exists eventos_maestro_imutavel on pts_hml.eventos_maestro;
create trigger eventos_maestro_imutavel before update or delete on pts_hml.eventos_maestro for each row execute function pts_hml._maestro_imutavel();
drop trigger if exists maestro_ancoras_imutavel on pts_hml.maestro_ancoras;
create trigger maestro_ancoras_imutavel before update or delete on pts_hml.maestro_ancoras for each row execute function pts_hml._maestro_imutavel();
-- A-03: TRUNCATE (só o dono) também é recusado
create or replace function pts_hml._maestro_sem_truncate() returns trigger language plpgsql as $$
begin raise exception '%: TRUNCATE recusado — registro MAESTRO não se apaga (A-03)', tg_table_name; end $$;
drop trigger if exists eventos_maestro_sem_truncate on pts_hml.eventos_maestro;
create trigger eventos_maestro_sem_truncate before truncate on pts_hml.eventos_maestro for each statement execute function pts_hml._maestro_sem_truncate();
drop trigger if exists maestro_ancoras_sem_truncate on pts_hml.maestro_ancoras;
create trigger maestro_ancoras_sem_truncate before truncate on pts_hml.maestro_ancoras for each statement execute function pts_hml._maestro_sem_truncate();

-- ------------------------------------------------------------------ P-2 estado canônico
create or replace function pts_hml.maestro_estado(p_ordem_id text, p_tarefa text) returns jsonb
language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare o pts_hml.ordens; t pts_hml.tarefas; ev text; fa text; txt text;
begin
  if coalesce(p_ordem_id, '') !~ '^ORD-[0-9A-Z-]{6,30}$' or coalesce(p_tarefa, '') !~ '^[A-Za-z0-9_.:-]{1,80}$' then
    return jsonb_build_object('status', 422, 'erro', 'ordem ou tarefa com formato inválido'); end if;
  select * into o from pts_hml.ordens where ordem_id = p_ordem_id;
  select * into t from pts_hml.tarefas where id = p_tarefa;
  if o.id is null or t.id is null then return jsonb_build_object('status', 404, 'erro', 'ordem ou tarefa não encontrada'); end if;
  if o.tarefa is distinct from t.id then return jsonb_build_object('status', 422, 'erro', 'a ordem não é desta tarefa'); end if;
  select sha256 into ev from pts_hml.eventos where tarefa = t.id order by seq desc limit 1;
  select hash into fa from pts_hml.ordem_atividade where ordem = o.id order by id desc limit 1;
  txt := 'PTS-MAESTRO-ESTADO/1|' || o.ordem_id || '|' || o.estado || '|' || t.id || '|' || t.seq || '|' || coalesce(ev, '-') || '|' || coalesce(fa, '-');
  return jsonb_build_object('status', 200, 'ordem', o.ordem_id, 'ordem_estado', o.estado, 'tarefa', t.id, 'seq', t.seq, 'proximo_seq', t.seq + 1,
    'estado_canonico', txt, 'estado_sha256', encode(extensions.digest(convert_to(txt, 'UTF8'), 'sha256'), 'hex'));
end $$;

-- ------------------------------------------------------------------ escrita transacional (P0.3 + registro durável)
create or replace function pts_hml.registrar_maestro(p_emissor text, p_tarefa text, p_seq int, p_por text, p_ordem_id text, p_ordem_estado text,
  p_estado_sha256 text, p_chave text, p_evento jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare t pts_hml.tarefas; o pts_hml.ordens; m pts_hml.eventos_maestro; agora jsonb; r jsonb; corpo text; pts text; ant text; mid text; h text;
begin
  if coalesce(p_chave, '') !~ '^[A-Za-z0-9._:-]{8,128}$' then return jsonb_build_object('status', 422, 'erro', 'chave_idempotencia inválida (8–128 [A-Za-z0-9._:-])'); end if;
  if coalesce(p_estado_sha256, '') !~ '^[0-9a-f]{64}$' then return jsonb_build_object('status', 422, 'erro', 'estado_sha256 inválido'); end if;
  if p_seq is null or p_ordem_estado is null or p_evento is null or jsonb_typeof(p_evento) <> 'object' then
    return jsonb_build_object('status', 422, 'erro', 'seq, ordem_estado e evento são obrigatórios'); end if;
  corpo := encode(extensions.digest(convert_to(p_evento::text, 'UTF8'), 'sha256'), 'hex');
  select * into t from pts_hml.tarefas where id = p_tarefa for update;                        -- serializa a tarefa (como o registrar_evento)
  if t.id is null then return jsonb_build_object('status', 404, 'erro', 'tarefa não encontrada'); end if;
  select * into m from pts_hml.eventos_maestro where chave_idempotencia = p_chave;           -- depois da trava: vê a concorrente que já gravou
  if m.id is not null then
    if m.emissor = p_emissor and m.tarefa = p_tarefa and m.corpo_sha256 = corpo then
      return jsonb_build_object('status', 200, 'repetido', true, 'id', m.id, 'seq', m.seq, 'hash', m.hash); end if;
    return jsonb_build_object('status', 409, 'erro', 'chave_idempotencia já usada com outro conteúdo/emissor; nada gravado');
  end if;
  if p_seq <> t.seq + 1 then return jsonb_build_object('status', 409, 'erro', 'seq lido ' || p_seq || ' ≠ próximo ' || (t.seq + 1) || '; nada gravado', 'proximo_seq', t.seq + 1); end if;
  select * into o from pts_hml.ordens where ordem_id = p_ordem_id for update;
  if o.id is null then return jsonb_build_object('status', 404, 'erro', 'ordem não encontrada'); end if;
  if o.estado <> p_ordem_estado then
    return jsonb_build_object('status', 409, 'erro', 'a ordem mudou de ' || p_ordem_estado || ' para ' || o.estado || ' depois da leitura; nada gravado', 'ordem_estado', o.estado); end if;
  agora := pts_hml.maestro_estado(p_ordem_id, p_tarefa);
  if (agora->>'status') <> '200' then return agora; end if;
  if agora->>'estado_sha256' <> p_estado_sha256 then
    return jsonb_build_object('status', 409, 'erro', 'estado_sha256 lido não é o estado canônico atual; nada gravado', 'estado_sha256', agora->>'estado_sha256'); end if;
  begin
    r := pts_hml.registrar_evento(p_emissor, p_tarefa, p_seq, p_por, now(), p_evento, corpo);
    if coalesce((r->>'status')::int, 0) not between 200 and 299 then return r || jsonb_build_object('obs', 'recusado pelo registro do PTS; nada gravado'); end if;
    select sha256 into pts from pts_hml.eventos where tarefa = p_tarefa and seq = p_seq;
    select hash into ant from pts_hml.eventos_maestro where tarefa = p_tarefa order by seq desc limit 1;
    mid := 'MEV-' || left(encode(extensions.digest(p_tarefa || '|' || p_seq || '|' || p_chave, 'sha256'), 'hex'), 24);
    h := pts_hml._maestro_hash(ant, mid, p_tarefa, p_seq, p_chave, corpo, p_estado_sha256, pts);
    insert into pts_hml.eventos_maestro (id, chave_idempotencia, emissor, tarefa, seq, ordem_id, ordem_estado, estado_sha256, corpo_sha256, pts_sha256, hash_anterior, hash)
      values (mid, p_chave, p_emissor, p_tarefa, p_seq, p_ordem_id, p_ordem_estado, p_estado_sha256, corpo, pts, ant, h);
  exception when unique_violation then   -- outra tarefa já usou a chave (a trava é por tarefa): nada fica gravado
    return jsonb_build_object('status', 409, 'erro', 'chave_idempotencia já usada; nada gravado');
  end;
  return jsonb_build_object('status', 201, 'id', mid, 'seq', p_seq, 'hash', h, 'pts_sha256', pts);
end $$;

-- ------------------------------------------------------------------ âncora externa e conferência (E2-03)
create or replace function pts_hml.maestro_ancorar(p_tarefa text) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare c pts_hml.eventos_maestro; n int; t pts_hml.tarefas; r jsonb; s int;
begin
  select * into c from pts_hml.eventos_maestro where tarefa = p_tarefa order by seq desc limit 1;
  if c.id is null then return jsonb_build_object('status', 404, 'erro', 'sem registro MAESTRO nesta tarefa'); end if;
  select count(*) into n from pts_hml.eventos_maestro where tarefa = p_tarefa;
  begin   -- a nota no PTS é a âncora fora desta tabela; se o registro recusar, a âncora local fica e o retorno diz
    select * into t from pts_hml.tarefas where id = p_tarefa for update;
    r := pts_hml.registrar_evento('solutions-estudio', t.id, t.seq + 1, 'orquestrador', now(), jsonb_build_object('tipo', 'nota', 'texto',
      '[maestro] âncora do registro: seq ' || c.seq || ', ' || n || ' eventos, último hash ' || c.hash), null);
    if coalesce((r->>'status')::int, 0) between 200 and 299 then s := t.seq + 1; end if;
  exception when others then s := null;
  end;
  insert into pts_hml.maestro_ancoras (tarefa, seq, hash, total, pts_seq) values (p_tarefa, c.seq, c.hash, n, s);
  return jsonb_build_object('status', 201, 'seq', c.seq, 'hash', c.hash, 'total', n, 'pts_seq', s);
end $$;

create or replace function pts_hml.maestro_conferir(p_tarefa text) returns jsonb
language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare r pts_hml.eventos_maestro; ant text; ult int := 0; n int := 0; erros jsonb := '[]'::jsonb; a pts_hml.maestro_ancoras; pts text;
  nota record; m text[]; ancora_pts jsonb;
begin
  for r in select * from pts_hml.eventos_maestro where tarefa = p_tarefa order by seq loop
    n := n + 1;
    if r.hash_anterior is distinct from ant then erros := erros || to_jsonb('seq ' || r.seq || ': elo anterior não confere'); end if;
    if r.seq <= ult then erros := erros || to_jsonb('seq ' || r.seq || ': não avança'); end if;
    if r.hash <> pts_hml._maestro_hash(r.hash_anterior, r.id, r.tarefa, r.seq, r.chave_idempotencia, r.corpo_sha256, r.estado_sha256, r.pts_sha256) then
      erros := erros || to_jsonb('seq ' || r.seq || ': hash não confere'); end if;
    select sha256 into pts from pts_hml.eventos where tarefa = p_tarefa and seq = r.seq;
    if pts is distinct from r.pts_sha256 then erros := erros || to_jsonb('seq ' || r.seq || ': evento do PTS não confere'); end if;
    ant := r.hash; ult := r.seq;
  end loop;
  select * into a from pts_hml.maestro_ancoras where tarefa = p_tarefa order by id desc limit 1;
  if a.id is not null then
    if not exists (select 1 from pts_hml.eventos_maestro where tarefa = p_tarefa and seq = a.seq and hash = a.hash)
       or (select count(*) from pts_hml.eventos_maestro where tarefa = p_tarefa and seq <= a.seq) <> a.total then
      erros := erros || to_jsonb('cauda truncada ou reescrita: a âncora ' || a.id || ' (seq ' || a.seq || ', ' || a.total || ' eventos) não está na cadeia'); end if;
  end if;
  -- A-03: a última nota-âncora DO PTS (fora destas tabelas; só a do orquestrador conta — nota de agente com o mesmo texto é ignorada)
  select e.seq, e.dados->>'texto' as texto into nota from pts_hml.eventos e
   where e.tarefa = p_tarefa and e.tipo = 'nota' and e.emissor = 'solutions-estudio' and e.por = 'orquestrador'
     and e.dados->>'texto' like '[maestro] âncora do registro: seq %' order by e.seq desc limit 1;
  if nota.seq is not null then
    m := regexp_match(nota.texto, '^\[maestro\] âncora do registro: seq ([0-9]+), ([0-9]+) eventos, último hash ([0-9a-f]{64})$');
    if m is null then erros := erros || to_jsonb('nota-âncora do PTS (seq ' || nota.seq || ') fora do formato');
    else
      ancora_pts := jsonb_build_object('pts_seq', nota.seq, 'seq', m[1]::int, 'total', m[2]::int, 'hash', m[3]);
      if not exists (select 1 from pts_hml.eventos_maestro where tarefa = p_tarefa and seq = m[1]::int and hash = m[3])
         or (select count(*) from pts_hml.eventos_maestro where tarefa = p_tarefa and seq <= m[1]::int) <> m[2]::int then
        erros := erros || to_jsonb('cauda truncada ou reescrita: a nota-âncora do PTS (seq ' || nota.seq || ': seq ' || m[1] || ', ' || m[2] || ' eventos) não está na cadeia'); end if;
      if a.id is null or a.seq < m[1]::int then
        erros := erros || to_jsonb('âncora local ausente ou mais velha que a nota-âncora do PTS (seq ' || nota.seq || '): maestro_ancoras perdeu linhas'); end if;
    end if;
  end if;
  return jsonb_build_object('integra', jsonb_array_length(erros) = 0, 'total', n, 'cauda_seq', nullif(ult, 0), 'cauda_hash', ant,
    'ancora', case when a.id is null then null else jsonb_build_object('seq', a.seq, 'hash', a.hash, 'total', a.total, 'pts_seq', a.pts_seq) end,
    'ancora_pts', ancora_pts, 'erros', erros);
end $$;

-- ------------------------------------------------------------------ permissões: NADA exposto (a ligação ao pts-hml é etapa própria, com autorização)
revoke all on function pts_hml._maestro_hash(text, text, text, int, text, text, text, text), pts_hml._maestro_cadeia(), pts_hml._maestro_imutavel(),
  pts_hml._maestro_sem_truncate(),
  pts_hml.maestro_estado(text, text), pts_hml.registrar_maestro(text, text, int, text, text, text, text, text, jsonb),
  pts_hml.maestro_ancorar(text), pts_hml.maestro_conferir(text) from public, anon, authenticated, service_role;

commit;

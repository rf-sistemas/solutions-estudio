-- PTS registro v5.12 (OD 016 · ORD-20261216-9B25S04M · A1 "fila por intervalo no servidor"). SÓ HOMOLOGAÇÃO, SÓ PG16 LOCAL até
-- autorização própria do Renato (P-5, nota 145). Migração ISOLADA sobre a v5.11 (ramo entrega/ord-20261215-z22cpk2t, que exige o od015 v5.10).
-- NÃO liga canal, NÃO concede permissão nova a ninguém, NÃO mexe em segredo, janela ou função de borda.
-- Correções da ORD-20261216-RYEKW9NL (auditoria D3 nota 151): A-01 (só recusa COMPROVADA estorna; 408/500/502/504 = retorno ambíguo),
-- A-02 (consumo conta a falha ambígua com status) e A-03 (TRUNCATE recusado na fila).
--
-- O que faz (plano PLANO-HML-A1-A3.md, ressalvas D3 notas 141/145/149):
--  A1  ordem NOVA barrada pelo INTERVALO dentro da janela deixa de virar impedimento: entra em pts_hml.fila_intervalo ('pendente',
--      liberada_em = último acionamento + intervalo) e dispara sozinha ao vencer, sem nova assinatura. Teto, janela, validade e canal
--      continuam impedimento direto (C1). Quem dispara é op 'fila_varrer' (chamada pela função a cada ciclo); o envio HTTP é DEPOIS do commit.
--  R-03/E2-01  decidir e reivindicar na MESMA transação: `for update skip locked` na linha da fila + `for update` no canal do agente
--      (o mesmo cadeado da v5.11) + decisão F0–F7 com o estado de AGORA + trava/acionamento da v5.11, tudo num só commit.
--  R-02  estado intermediário 'disparando' (reivindicada, sem retorno). Nunca é redisparada: sem retorno vira 'sem_retorno' + impedimento
--      para o Renato decidir (o /fire pode ter chegado).
--  R-04  código inválido não entra (check); erro numa linha marca só ela 'impedida' (subtransação por linha) e a varredura segue.
--  P-1 (teto) — ESTORNO TRANSACIONAL: o acionamento reserva o teto na reivindicação (como na v5.11) e só é ESTORNADO, na mesma
--      transação que grava o resultado, quando há prova de que NÃO houve envio aceito: RECUSA COMPROVADA (pts_hml._recusa_comprovada:
--      4xx exceto 408, mais 503 e 529) ou assinatura recusada antes do envio. Sem retorno (status 0, timeout) e RETORNO AMBÍGUO
--      (408, 500, 502, 504 e qualquer outro status fora da lista) NÃO estornam e NÃO redisparam (F-01 e A-01 da nota 151: o /fire pode
--      ter chegado). A decisão da fila conta o teto e o intervalo por pts_hml._fila_consumo (consumido = sem estorno e não recusado
--      de forma comprovada — A-02), mais estrito que a contagem da v5.11; a cancela (acionar_checar) usa o MESMO teto para qualquer
--      ordem: acionamento sem retorno ou com retorno ambíguo passa a contar (F-01 da nota 118).
--  A-03 (nota 151) — TRUNCATE recusado na fila por gatilho de instrução (o gatilho por linha não pega TRUNCATE).
--  P-3 (volta) — a volta (procedimentos/od016_v5_12_volta.sql) NÃO apaga a fila: as pendentes viram 'devolvida' e a ordem continua
--      pendente com reacionar/proxima_em/aviso_espera 'intervalo:' — exatamente o estado de espera da v5.11, que a dispara pela
--      reacionar_lista. Nada se perde.
-- Volta: supabase/procedimentos/od016_v5_12_volta.sql. Roteiro e evidências: docs/acionamento/ord-20261216-9b25s04m.md.

begin;

do $$ begin
  if to_regprocedure('public.pts_central_v511(text,jsonb)') is null or to_regclass('pts_hml.central_travas') is null
     or to_regprocedure('pts_hml._central_resultado(bigint,integer,text)') is null then
    raise exception 'v5.12 exige a v5.11 aplicada (pts_central_v511, central_travas, _central_resultado)'; end if;
end $$;

-- ------------------------------------------------------------------ P-1: marca de estorno (null = consome teto/intervalo)
alter table pts_hml.acionamentos_central add column if not exists estorno text;

-- ------------------------------------------------------------------ A1: a fila
create table if not exists pts_hml.fila_intervalo (
  ordem           text primary key check (ordem ~ '^ORD-[0-9]{8}-[0-9A-Z]{8}$'),
  ordem_ref       bigint not null unique references pts_hml.ordens(id),
  para            text not null references pts_hml.agentes(id),
  liberada_em     timestamptz not null,
  estado          text not null default 'pendente'
                  check (estado in ('pendente','disparando','disparada','falha_envio','sem_retorno','impedida','devolvida')),
  motivo          text check (length(motivo) <= 500),
  acionamento     bigint references pts_hml.acionamentos_central(id),
  voltas          int not null default 0,
  reivindicada_em timestamptz,
  resultado       jsonb,
  criada_em       timestamptz not null default now(),
  atualizada_em   timestamptz not null default now(),
  check ((estado = 'disparando') = (acionamento is not null and reivindicada_em is not null and resultado is null)
         or estado in ('disparada','falha_envio','sem_retorno','impedida','devolvida')));
create index if not exists fila_intervalo_vencidas on pts_hml.fila_intervalo (liberada_em) where estado = 'pendente';
alter table pts_hml.fila_intervalo enable row level security;
revoke all on pts_hml.fila_intervalo from public, anon, authenticated;

-- nada se apaga; estado terminal não volta; só pendente→(pendente|disparando|impedida|devolvida) e disparando→terminal
create or replace function pts_hml._fila_guarda() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'fila_intervalo: linha não se apaga (P-3)'; end if;
  if new.ordem <> old.ordem or new.ordem_ref <> old.ordem_ref or new.para <> old.para or new.criada_em <> old.criada_em then
    raise exception 'fila_intervalo: identidade da linha não muda'; end if;
  if old.estado in ('disparada','falha_envio','sem_retorno','impedida','devolvida') then
    raise exception 'fila_intervalo: estado terminal (%) não muda', old.estado; end if;
  if old.estado = 'pendente' and new.estado not in ('pendente','disparando','impedida','devolvida') then
    raise exception 'fila_intervalo: pendente → % não existe', new.estado; end if;
  if old.estado = 'disparando' and new.estado not in ('disparada','falha_envio','sem_retorno','impedida') then
    raise exception 'fila_intervalo: disparando → % não existe (nunca volta a pendente: sem redisparo)', new.estado; end if;
  new.atualizada_em := now();
  return new;
end $$;
drop trigger if exists fila_intervalo_guarda on pts_hml.fila_intervalo;
create trigger fila_intervalo_guarda before update or delete on pts_hml.fila_intervalo for each row execute function pts_hml._fila_guarda();
-- A-03 (nota 151): o gatilho por linha não pega TRUNCATE; este, por instrução, pega (só o dono poderia truncar)
create or replace function pts_hml._fila_sem_truncate() returns trigger language plpgsql as $$
begin raise exception 'fila_intervalo: TRUNCATE recusado — a fila não se apaga (P-3, A-03)'; end $$;
drop trigger if exists fila_intervalo_sem_truncate on pts_hml.fila_intervalo;
create trigger fila_intervalo_sem_truncate before truncate on pts_hml.fila_intervalo for each statement execute function pts_hml._fila_sem_truncate();

-- a ordem saiu de pendente por outro caminho (ciclo, cancelamento, Renato): a linha pendente fecha junto, com o motivo
create or replace function pts_hml._fila_ordem_saiu() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
begin
  -- a própria varredura está decidindo esta linha (ela grava o motivo certo depois)
  if coalesce(current_setting('pts_hml.fila_em_curso', true), '') = new.id::text then return null; end if;
  if new.estado in ('impedida','cancelada','recusada','concluida') and old.estado is distinct from new.estado then
    update pts_hml.fila_intervalo set estado = 'impedida', motivo = 'a ordem passou a ' || new.estado || ' fora da fila'
     where ordem_ref = new.id and estado = 'pendente';
  end if;
  return null;
end $$;
drop trigger if exists ordens_fila_intervalo on pts_hml.ordens;
create trigger ordens_fila_intervalo after update of estado on pts_hml.ordens for each row execute function pts_hml._fila_ordem_saiu();

-- ------------------------------------------------------------------ A-01: recusa COMPROVADA (a única que estorna)
-- O canal disse, com status, que NÃO aceitou o /fire: 4xx (exceto 408, que é tempo esgotado e não prova nada) e 503/529
-- (indisponível/sobrecarregado, recusa antes de processar). 408, 500, 502, 504, 3xx, 1xx e qualquer status fora daqui são
-- AMBÍGUOS: o /fire pode ter chegado e aberto a sessão (nota 151). Status 0/nulo = sem retorno (também não é recusa).
create or replace function pts_hml._recusa_comprovada(p_status int) returns boolean language sql immutable as $$
  select coalesce((p_status between 400 and 499 and p_status <> 408) or p_status in (503, 529), false) $$;

-- ------------------------------------------------------------------ P-1/A-02: o que consome teto e intervalo
-- Consumido = sem estorno E não recusado de forma comprovada. A-02 (nota 151): antes, QUALQUER falha com status HTTP saía da conta
-- (herança da v5.11), inclusive 500/502/504 da nova tentativa da v5.11 por fora da fila; agora só a recusa comprovada sai.
create or replace function pts_hml._fila_consumo(p_agente text, p_ini timestamptz) returns table (n int, ult timestamptz)
language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select count(*)::int, max(em) from pts_hml.acionamentos_central
   where agente = p_agente and em >= p_ini and estorno is null and not (resultado = 'falhou' and pts_hml._recusa_comprovada(status_http)) $$;

-- ------------------------------------------------------------------ F0–F7: decisão pura (sem escrita), mesma ordem da v5.11
-- Chamar com o canal e a ordem JÁ travados (for update) na transação que vai agir sobre a decisão.
create or replace function pts_hml._fila_avaliar(o pts_hml.ordens, c pts_hml.canais) returns jsonb
language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare ini timestamptz; n_ok int; ult timestamptz; libera timestamptz; tv pts_hml.central_travas;
  vmin int := coalesce((pts_hml.cfg('central_validade_min_min'))::text::int, 25);
begin
  if o.id is null then return jsonb_build_object('decisao','impedir','motivo','ordem','detalhe','ordem inexistente'); end if;
  if o.estado <> 'pendente' then                                                              -- F0
    return jsonb_build_object('decisao','impedir','motivo','estado','detalhe','a ordem está ' || o.estado); end if;
  if o.ord is null or o.assinatura is null or jsonb_typeof(o.ord) <> 'object' then
    return jsonb_build_object('decisao','impedir','motivo','ordem','detalhe','ordem sem texto assinado'); end if;
  if o.proxima_em is not null and o.proxima_em > now() and coalesce(o.aviso_espera, '') not like 'intervalo:%' then   -- F5 nova tentativa do canal
    return jsonb_build_object('decisao','aguardar','motivo','canal','ate', o.proxima_em); end if;
  select * into tv from pts_hml.central_travas where agente = o.para;                          -- F4 trava (T1)
  if tv.agente is not null then return jsonb_build_object('decisao','aguardar','motivo','ocupado','ate', null); end if;
  select jn.inicio into ini from pts_hml.janelas jn where jn.encerrada_em is null and jn.fim > now() and jn.agentes ? o.para;
  if ini is null or c.agente is null or not c.ativo or c.tipo = 'consulta' then                -- F1 janela/canal (revogação)
    return jsonb_build_object('decisao','impedir','motivo','janela','detalhe','sem janela aberta ou canal desligado para o agente'); end if;
  if o.expira_em is null or o.expira_em < now() + make_interval(mins => vmin) then             -- F2 validade (expiração)
    return jsonb_build_object('decisao','impedir','motivo','validade','detalhe','a ordem vence às ' ||
      coalesce(to_char(o.expira_em at time zone 'UTC', 'HH24:MI"Z"'), '?') || ', menos de ' || vmin || ' min'); end if;
  select x.n, x.ult into n_ok, ult from pts_hml._fila_consumo(o.para, ini) x;
  if n_ok >= c.limite_dia then                                                                 -- F3 teto (P-1)
    return jsonb_build_object('decisao','impedir','motivo','teto','detalhe','teto da janela atingido (' || c.limite_dia || ' acionamentos consumidos)'); end if;
  if ult is not null and ult > now() - make_interval(mins => c.intervalo_min) then             -- F7 intervalo
    libera := ult + make_interval(mins => c.intervalo_min);
    if o.expira_em < libera + make_interval(mins => vmin) then
      return jsonb_build_object('decisao','impedir','motivo','validade','detalhe','a ordem vence antes de o intervalo liberar (' ||
        to_char(libera at time zone 'UTC', 'HH24:MI"Z"') || ' + ' || vmin || ' min)'); end if;
    return jsonb_build_object('decisao','aguardar','motivo','intervalo','ate', libera);
  end if;
  return jsonb_build_object('decisao','disparar');
end $$;

-- ------------------------------------------------------------------ resultado do /fire: a fila decide antes da v5.11 (P-1, R-02)
do $$ begin
  if to_regprocedure('pts_hml._central_resultado_v511(bigint,integer,text)') is null then
    alter function pts_hml._central_resultado(bigint, int, text) rename to _central_resultado_v511; end if;
end $$;
create or replace function pts_hml._central_resultado(p_acionamento bigint, p_status int, p_resposta text) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare f pts_hml.fila_intervalo; o pts_hml.ordens; r jsonb; aceito boolean;
begin
  select * into f from pts_hml.fila_intervalo where acionamento = p_acionamento and estado = 'disparando' for update;
  if f.ordem is null then return pts_hml._central_resultado_v511(p_acionamento, p_status, p_resposta); end if;   -- não é da fila: v5.11 igual
  if p_status between 200 and 299 then
    r := pts_hml._central_resultado_v511(p_acionamento, p_status, p_resposta);
    update pts_hml.fila_intervalo set estado = 'disparada', resultado = jsonb_build_object('status_http', p_status, 'v511', r) where ordem = f.ordem;
    return r || jsonb_build_object('fila', 'disparada');
  elsif pts_hml._recusa_comprovada(p_status) then  -- A-01: recusa COMPROVADA: não houve envio aceito → estorno na MESMA transação
    r := pts_hml._central_resultado_v511(p_acionamento, p_status, p_resposta);
    update pts_hml.acionamentos_central set estorno = 'recusa HTTP ' || p_status || ' (fila A1)' where id = p_acionamento and estorno is null;
    update pts_hml.fila_intervalo set estado = 'falha_envio', motivo = 'canal recusou com ' || p_status || '; teto estornado',
      resultado = jsonb_build_object('status_http', p_status, 'v511', r) where ordem = f.ordem;
    return r || jsonb_build_object('fila', 'falha_envio', 'estorno', true);
  end if;
  -- sem retorno (0, timeout) ou retorno AMBÍGUO (408/500/502/504/outros, A-01): se a sessão do agente já chegou, conta como aceito (regra da v5.11)
  select * into o from pts_hml.ordens where id = f.ordem_ref for update;
  aceito := o.estado <> 'acionada' and exists (select 1 from pts_hml.ordem_atividade x where x.ordem = o.id and x.por <> 'central'
    and x.fase in ('recebida','sessao_iniciada','execucao','conclusao','impedimento','trava')
    and x.em >= (select em from pts_hml.acionamentos_central where id = p_acionamento));
  if aceito then
    r := pts_hml._central_resultado_v511(p_acionamento, p_status, p_resposta);
    update pts_hml.fila_intervalo set estado = 'disparada', resultado = jsonb_build_object('status_http', nullif(p_status, 0), 'v511', r, 'obs', 'sessão do agente chegou') where ordem = f.ordem;
    return r || jsonb_build_object('fila', 'disparada');
  end if;
  -- R-02/F-01/A-01: pode ter chegado → NÃO estorna e NÃO redispara; impedimento para o Renato decidir. O status ambíguo fica
  -- gravado (evidência) e continua consumindo o teto, porque _fila_consumo só descarta a recusa comprovada.
  update pts_hml.acionamentos_central set status_http = nullif(p_status, 0), resultado = 'falhou', concluido_em = now(),
    resposta = left(case when coalesce(p_status, 0) = 0 then 'sem retorno do canal (sem status): ' else 'retorno ambíguo do canal (' || p_status || '): ' end
      || coalesce(p_resposta, ''), 300)
   where id = p_acionamento and resultado = 'pendente';
  r := pts_hml._central_impedir(o, 'sem_retorno', 'disparo da fila A1 (acionamento ' || p_acionamento || ') ' ||
    case when coalesce(p_status, 0) = 0 then 'sem retorno do canal' else 'com retorno ambíguo ' || p_status || ' do canal' end ||
    '; não redisparado porque pode ter chegado; o teto continua consumido; decisão do Renato');
  update pts_hml.fila_intervalo set estado = 'sem_retorno', motivo = case when coalesce(p_status, 0) = 0 then 'sem retorno do canal; não redisparada'
      else 'retorno ambíguo ' || p_status || ' do canal; não redisparada (A-01)' end,
    resultado = jsonb_build_object('status_http', nullif(p_status, 0), 'impedimento', r) where ordem = f.ordem;
  insert into pts_hml.alertas (chave, tipo, agente, ordem, detalhe) values ('fila_sem_retorno:' || p_acionamento, 'ordem_impedida', o.para, o.id,
    'fila A1: ordem ' || o.ordem_id || ' disparada ' || case when coalesce(p_status, 0) = 0 then 'sem retorno' else 'com retorno ambíguo ' || p_status end ||
    ' do canal; NÃO redisparada (pode ter chegado). Conferir a sessão do agente.')
    on conflict (chave) do nothing;
  return jsonb_build_object('status', 200, 'aceito', false, 'fila', 'sem_retorno', 'estorno', false, 'status_http', nullif(p_status, 0));
end $$;

-- ------------------------------------------------------------------ porta v5.12
create or replace function public.pts_central_v512(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare o pts_hml.ordens; c pts_hml.canais; f pts_hml.fila_intervalo; ev jsonb; r jsonb; ate timestamptz; cod text;
  msg text; saida jsonb := '[]'::jsonb; n_imp int := 0; n_esp int := 0; n_pul int := 0; n_err int := 0; lim int; k record;
begin
  -- ============ A1 entrada: a cancela da v5.11, com o intervalo virando fila (só ordem NOVA; quem já espera segue a v5.11)
  if op = 'acionar_checar' then
    select * into o from pts_hml.ordens where id = (p->>'id')::bigint;
    if o.id is null then return public.pts_central_v511(op, p); end if;
    select * into c from pts_hml.canais where agente = o.para for update;      -- mesmo cadeado da v5.11 (serializa o agente)
    select * into o from pts_hml.ordens where id = o.id for update;
    select * into f from pts_hml.fila_intervalo where ordem_ref = o.id;
    if f.ordem is not null and f.estado in ('pendente','disparando') then
      return jsonb_build_object('acionar', false, 'motivo', 'na fila A1 (' || f.estado || ')', 'ate', f.liberada_em);
    end if;
    if o.estado = 'pendente' then
      ev := pts_hml._fila_avaliar(o, c);
      -- F-01/P-1 na cancela: o teto é o de _fila_consumo (sem retorno conta), para QUALQUER ordem — mais estrito que a v5.11
      if ev->>'decisao' = 'impedir' and ev->>'motivo' = 'teto' then return pts_hml._central_impedir(o, 'teto', ev->>'detalhe'); end if;
    end if;
    if f.ordem is null and o.estado = 'pendente' and coalesce(p->>'reacionamento','') <> 'true'
       and o.tentativas_canal = 0 and o.aviso_espera is null and o.ordem_id ~ '^ORD-[0-9]{8}-[0-9A-Z]{8}$' then
      if ev->>'decisao' = 'aguardar' and ev->>'motivo' = 'intervalo' then
        ate := (ev->>'ate')::timestamptz;
        insert into pts_hml.fila_intervalo (ordem, ordem_ref, para, liberada_em) values (o.ordem_id, o.id, o.para, ate);
        update pts_hml.ordens set reacionar = true, proxima_em = ate, aviso_espera = 'intervalo:' || ate where id = o.id;
        perform pts_hml._fase(o.id, o.para, 'aguardando', 'A1: barrada pelo intervalo mínimo do canal (' || c.intervalo_min ||
          ' min); na fila do servidor, dispara sozinha a partir de ' || to_char(ate at time zone 'UTC', 'HH24:MI"Z"') || ' se F0–F7 ainda valerem', null, 'central');
        return jsonb_build_object('acionar', false, 'motivo', 'intervalo mínimo', 'fila', true, 'ate', ate);
      end if;
    end if;
    return public.pts_central_v511(op, p);

  -- ============ A1 saída: varredura das vencidas (a função chama a cada ciclo; o /fire é DEPOIS do commit, com a assinatura conferida)
  elsif op = 'fila_varrer' then
    lim := least(greatest(coalesce((p->>'limite')::int, 10), 1), 50);
    for k in select q.ordem from pts_hml.fila_intervalo q where q.estado = 'pendente' and q.liberada_em <= now() order by q.liberada_em, q.ordem limit lim loop
      begin   -- R-04: subtransação por linha
        select * into f from pts_hml.fila_intervalo where ordem = k.ordem and estado = 'pendente' and liberada_em <= now() for update skip locked;
        if f.ordem is null then n_pul := n_pul + 1; continue; end if;           -- outra sessão está com ela (ou já saiu de pendente)
        perform set_config('pts_hml.fila_em_curso', f.ordem_ref::text, true);
        select * into o from pts_hml.ordens where id = f.ordem_ref;
        select * into c from pts_hml.canais where agente = f.para for update;
        select * into o from pts_hml.ordens where id = f.ordem_ref for update;
        ev := pts_hml._fila_avaliar(o, c);
        if ev->>'decisao' = 'impedir' then
          if o.estado = 'pendente' then r := pts_hml._central_impedir(o, ev->>'motivo', 'fila A1: ' || (ev->>'detalhe')); end if;
          update pts_hml.fila_intervalo set estado = 'impedida', motivo = left((ev->>'motivo') || ': ' || (ev->>'detalhe'), 500) where ordem = f.ordem and estado = 'pendente';
          n_imp := n_imp + 1;
        elsif ev->>'decisao' = 'aguardar' then
          ate := coalesce((ev->>'ate')::timestamptz, now() + interval '1 minute');
          update pts_hml.fila_intervalo set liberada_em = ate, voltas = voltas + 1 where ordem = f.ordem;
          if ev->>'motivo' = 'intervalo' then
            update pts_hml.ordens set proxima_em = ate, aviso_espera = 'intervalo:' || ate where id = o.id;
            perform pts_hml._fase(o.id, o.para, 'aguardando', 'A1: outro acionamento no meio; nova liberação ' || to_char(ate at time zone 'UTC', 'HH24:MI"Z"'), null, 'central');
          end if;
          n_esp := n_esp + 1;
        else
          r := public.pts_central_v511('acionar_checar', jsonb_build_object('id', o.id));   -- trava + acionamento (reserva do teto), mesma transação
          if coalesce((r->>'acionar')::boolean, false) then
            update pts_hml.fila_intervalo set estado = 'disparando', acionamento = (r->>'acionamento')::bigint, reivindicada_em = now() where ordem = f.ordem;
            saida := saida || jsonb_build_array(r || jsonb_build_object('ordem_id', o.ordem_id, 'id', o.id, 'ord', o.ord, 'assinatura', o.assinatura));
          elsif coalesce((r->>'impedida')::boolean, false) then
            update pts_hml.fila_intervalo set estado = 'impedida', motivo = left('v5.11: ' || coalesce(r->>'motivo', '?'), 500) where ordem = f.ordem and estado = 'pendente';
            n_imp := n_imp + 1;
          else
            update pts_hml.fila_intervalo set liberada_em = coalesce((r->>'ate')::timestamptz, now() + interval '1 minute'), voltas = voltas + 1 where ordem = f.ordem;
            n_esp := n_esp + 1;
          end if;
        end if;
      exception when others then
        cod := k.ordem; n_err := n_err + 1; msg := sqlerrm;
        begin
          update pts_hml.fila_intervalo set estado = 'impedida', motivo = left('erro na varredura: ' || msg, 500) where ordem = cod and estado = 'pendente';
          if found then
            select * into o from pts_hml.ordens where id = (select ordem_ref from pts_hml.fila_intervalo where ordem = cod);
            begin   -- a ordem não pode ficar pendente com reacionar (a v5.11 a dispararia por fora da fila)
              if o.estado = 'pendente' then perform pts_hml._central_impedir(o, 'fila', 'erro na varredura da fila A1: ' || msg); end if;
            exception when others then
              update pts_hml.ordens set reacionar = false where id = o.id;
              insert into pts_hml.alertas (chave, tipo, agente, ordem, detalhe) values ('fila_erro:' || o.id, 'ordem_impedida', o.para, o.id,
                left('fila A1: erro na varredura (' || msg || '); a ordem ficou PARADA, sem acionamento automático; decisão do Renato', 1000)) on conflict (chave) do nothing;
            end;
          end if;
        exception when others then null;   -- linha travada por outra sessão: fica para a próxima varredura
        end;
      end;
    end loop;
    perform set_config('pts_hml.fila_em_curso', '', true);
    return jsonb_build_object('disparar', saida, 'impedidas', n_imp, 'esperando', n_esp, 'puladas', n_pul, 'erros', n_err);

  -- ============ A1 retorno do /fire (ou recusa da assinatura antes do envio)
  elsif op = 'fila_resultado' then
    select * into f from pts_hml.fila_intervalo where ordem = p->>'codigo' and estado = 'disparando' and acionamento = (p->>'acionamento')::bigint for update;
    if f.ordem is null then return jsonb_build_object('status', 409, 'erro', 'disparo inexistente, de outro acionamento ou já com resultado'); end if;
    if coalesce(p->>'assinatura_recusada', '') = 'true' then   -- não houve envio: estorno + impedimento, na mesma transação
      update pts_hml.acionamentos_central set resultado = 'falhou', concluido_em = now(), estorno = 'assinatura recusada antes do envio',
        resposta = left('assinatura recusada pela função: ' || coalesce(p->>'motivo', ''), 300) where id = f.acionamento and resultado = 'pendente';
      select * into o from pts_hml.ordens where id = f.ordem_ref for update;
      r := pts_hml._central_impedir(o, 'assinatura', 'fila A1: a assinatura da ordem não conferiu na hora do disparo; nada enviado; teto estornado');
      update pts_hml.fila_intervalo set estado = 'impedida', motivo = 'assinatura recusada antes do envio; teto estornado', resultado = r where ordem = f.ordem;
      return jsonb_build_object('status', 200, 'fila', 'impedida', 'estorno', true);
    end if;
    return pts_hml._central_resultado(f.acionamento, coalesce((p->>'status_http')::int, 0), p->>'resposta');

  elsif op = 'reacionar_lista' then   -- igual à v5.11, sem as ordens que a fila A1 conduz
    return coalesce((select jsonb_agg(x.j) from jsonb_array_elements(public.pts_central_v511('reacionar_lista', p)) as x(j)
      where not exists (select 1 from pts_hml.fila_intervalo q where q.ordem_ref = (x.j->>'id')::bigint and q.estado in ('pendente','disparando'))), '[]'::jsonb);

  elsif op = 'fila_situacao' then
    return jsonb_build_object('fila', coalesce((select jsonb_agg(jsonb_build_object('ordem', q.ordem, 'para', q.para, 'estado', q.estado, 'liberada_em', q.liberada_em,
      'motivo', q.motivo, 'acionamento', q.acionamento, 'voltas', q.voltas) order by q.criada_em desc) from (select * from pts_hml.fila_intervalo order by criada_em desc limit 50) q), '[]'::jsonb));
  end if;
  return public.pts_central_v511(op, p);
end $$;

-- ------------------------------------------------------------------ cascas: as mesmas portas de sempre passam pela v5.12
create or replace function public.pts_central(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
begin
  if op in ('acionar_checar','fila_varrer','fila_resultado','fila_situacao') then return public.pts_central_v512(op, p); end if;
  if op in ('acionamento_resultado','fase') then return public.pts_central_v511(op, p); end if;
  return public.pts_central_v510(op, p);
end $$;
create or replace function public.pts_central_v57(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
begin
  if op = 'reacionar_lista' then return public.pts_central_v512(op, p); end if;
  return public.pts_central_v57_base(op, p);
end $$;

-- ------------------------------------------------------------------ permissões: NADA novo exposto (só o dono; as portas antigas mantêm o service_role)
revoke all on function public.pts_central(text, jsonb), public.pts_central_v57(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_central(text, jsonb), public.pts_central_v57(text, jsonb) to service_role;
revoke all on function public.pts_central_v512(text, jsonb) from public, anon, authenticated, service_role;
revoke all on function pts_hml._fila_avaliar(pts_hml.ordens, pts_hml.canais), pts_hml._fila_consumo(text, timestamptz), pts_hml._fila_guarda(),
  pts_hml._recusa_comprovada(int), pts_hml._fila_sem_truncate(),
  pts_hml._fila_ordem_saiu(), pts_hml._central_resultado(bigint, int, text), pts_hml._central_resultado_v511(bigint, int, text) from public, anon, authenticated;

notify pgrst, 'reload schema';
commit;

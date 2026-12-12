-- PTS 1.2 · REGISTRO CENTRAL DE TAREFAS — AMBIENTE DE HOMOLOGAÇÃO (OD 005, 12/12/2026)
-- Schema isolado `pts_hml` no banco do Estúdio. Não é exposto pela API REST (só a Edge `pts-hml` acessa, pela conexão direta).
-- Nada do Motor, do MCP de produção nem de sistema de cliente é tocado.
create schema if not exists pts_hml;
revoke all on schema pts_hml from public, anon, authenticated;

create table if not exists pts_hml.config (chave text primary key, valor jsonb not null);
insert into pts_hml.config values
 ('limite_tentativas','3'), ('teto_usd_tarefa','2.0'), ('janela_relogio_min','15'), ('arquivo_max_bytes','5242880')
on conflict do nothing;

-- quem fala com o registro: um token de serviço por emissor (guardado só o SHA-256) + chaves HMAC no cofre (Vault)
create table if not exists pts_hml.emissores (
  id text primary key,                       -- solutions-estudio, ia-propria, auditoria, joana
  nome text not null,
  token_sha256 text unique,                  -- sha256 do token de serviço (o token em si nunca fica no banco)
  ativo boolean not null default true,
  agentes text[] not null default '{}',      -- ids de ator que este emissor pode usar em "por"
  projetos text[] not null default '{}',     -- projetos que pode ler/escrever (isolamento por projeto)
  pode_humano boolean not null default false,-- só o operador humano decide (R-PTS-01)
  pode_orquestrar boolean not null default false,
  criado_em timestamptz not null default now());
create table if not exists pts_hml.chaves (
  emissor text not null references pts_hml.emissores(id), chave_id text not null, vault_nome text not null,
  ativa boolean not null default true, criada_em timestamptz not null default now(), primary key (emissor, chave_id));

create table if not exists pts_hml.tarefas (
  id text primary key check (id ~ '^TSK-[0-9]{8}-[0-9A-Z]{6}$'),
  projeto text not null, ambiente text not null check (ambiente in ('homologacao','desenvolvimento','local')),
  emissor text not null references pts_hml.emissores(id),
  chave_idempotencia text, corpo_sha256 text not null,
  envelope jsonb not null,                   -- envelope como recebido e selado (imutável)
  estado text not null, seq int not null default 0,
  executor text not null, revisor text, camada text not null, processamento text not null, peso int not null,
  dados_sensiveis boolean not null default false,
  tentativas int not null default 0, custo_usd numeric not null default 0,
  ultimo_teste text, evidencias int not null default 0,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now(),
  unique (emissor, chave_idempotencia));

create table if not exists pts_hml.eventos (
  tarefa text not null references pts_hml.tarefas(id), seq int not null,
  tipo text not null check (tipo in ('estado','custo','modelos','evidencia','teste','nota')),
  dados jsonb not null, por text not null, emissor text not null, em_cliente timestamptz,
  gravado_em timestamptz not null default clock_timestamp(),
  corpo_sha256 text, sha256_anterior text, sha256 text not null,  -- cadeia de hash: qualquer alteração quebra a cadeia
  primary key (tarefa, seq));

-- fila de trabalho de cada agente (comunicação automática)
create table if not exists pts_hml.caixa (
  id bigint generated always as identity primary key,
  agente text not null, tarefa text not null references pts_hml.tarefas(id),
  motivo text not null check (motivo in ('executar','auditar','corrigir','informar')),
  dados jsonb not null default '{}', criado_em timestamptz not null default now(), recebido_em timestamptz);
create index if not exists caixa_pend on pts_hml.caixa (agente) where recebido_em is null;

-- só o que precisa do Renato: decisões, impedimentos e aprovações
create table if not exists pts_hml.decisoes (
  id bigint generated always as identity primary key, tarefa text not null references pts_hml.tarefas(id),
  motivo text not null check (motivo in ('aprovacao','limite_tentativas','limite_custo','sem_revisor','impedimento')),
  detalhe text, criado_em timestamptz not null default now(),
  decidido_em timestamptz, decisao text check (decisao in ('aprovada','rejeitada','liberar_nova_tentativa','cancelada')), por text);

create table if not exists pts_hml.arquivos (
  sha256 text primary key, tarefa text references pts_hml.tarefas(id), nome text not null, caminho text not null,
  bytes int not null, emissor text not null, em timestamptz not null default now());

create table if not exists pts_hml.api_log (
  id bigint generated always as identity primary key, em timestamptz not null default clock_timestamp(),
  emissor text, metodo text, rota text, status int, ms int, erro text);

-- histórico protegido: eventos, log e arquivos não se alteram nem se apagam (nem pelo service_role)
create or replace function pts_hml.imutavel() returns trigger language plpgsql as $$
begin raise exception 'PTS: % é somente-acréscimo (%)', tg_table_name, tg_op using errcode = '42501'; end $$;
do $$ declare t text; begin
  foreach t in array array['eventos','api_log','arquivos'] loop
    execute format('drop trigger if exists %I_imutavel on pts_hml.%I', t, t);
    execute format('create trigger %I_imutavel before update or delete or truncate on pts_hml.%I for each statement execute function pts_hml.imutavel()', t, t);
  end loop; end $$;
revoke all on all tables in schema pts_hml from public, anon, authenticated;

-- ---------- utilidades ----------
create or replace function pts_hml.cfg(k text) returns jsonb language sql stable as $$ select valor from pts_hml.config where chave = k $$;
create or replace function pts_hml.hash_evento(ant text, tarefa text, seq int, tipo text, dados jsonb, por text, emissor text) returns text
language sql immutable as $$
  select encode(extensions.digest(coalesce(ant,'') || '|' || tarefa || '|' || seq || '|' || tipo || '|' || dados::text || '|' || por || '|' || emissor, 'sha256'), 'hex') $$;

-- grava um evento já validado (uso interno); devolve o seq
create or replace function pts_hml._gravar(p_tarefa text, p_tipo text, p_dados jsonb, p_por text, p_emissor text, p_em timestamptz, p_corpo_sha text)
returns int language plpgsql as $$
declare t pts_hml.tarefas; ant text; h text;
begin
  select * into t from pts_hml.tarefas where id = p_tarefa;
  select sha256 into ant from pts_hml.eventos where tarefa = p_tarefa and seq = t.seq;
  h := pts_hml.hash_evento(ant, p_tarefa, t.seq + 1, p_tipo, p_dados, p_por, p_emissor);
  insert into pts_hml.eventos (tarefa, seq, tipo, dados, por, emissor, em_cliente, corpo_sha256, sha256_anterior, sha256)
    values (p_tarefa, t.seq + 1, p_tipo, p_dados, p_por, p_emissor, p_em, p_corpo_sha, ant, h);
  update pts_hml.tarefas set seq = t.seq + 1, atualizado_em = now() where id = p_tarefa;
  return t.seq + 1;
end $$;

-- máquina de estados (igual à da IAP: pts.ts · podeTransitar)
create or replace function pts_hml.transicao_ok(de text, para text) returns boolean language sql immutable as $$
  select case
    when de in ('publicada','rejeitada','cancelada') then false
    when para in ('cancelada','erro') then true
    when de = 'criada' then para = 'atribuida'
    when de = 'atribuida' then para = 'em_execucao'
    when de = 'em_execucao' then para = 'executada'
    when de = 'executada' then para = 'em_teste'
    when de = 'em_teste' then para = 'aguardando_aprovacao'
    when de = 'aguardando_aprovacao' then para in ('aprovada','rejeitada')
    when de = 'aprovada' then para = 'publicada'
    when de = 'erro' then para = 'atribuida'
    else false end $$;

-- ---------- criação (idempotente) ----------
create or replace function pts_hml.criar_tarefa(p_emissor text, p_idem text, p_env jsonb, p_corpo_sha text)
returns jsonb language plpgsql as $$
declare e pts_hml.emissores; t pts_hml.tarefas; v_id text := p_env #>> '{tarefa,id}'; h jsonb; i int;
begin
  select * into e from pts_hml.emissores where id = p_emissor and ativo;
  if e.id is null then return jsonb_build_object('status',403,'erro','emissor inativo'); end if;
  if p_idem is not null then
    select * into t from pts_hml.tarefas where emissor = p_emissor and chave_idempotencia = p_idem;
    if t.id is not null then
      return jsonb_build_object('status',409,'tarefa',t.id,'seq',t.seq,'estado',t.estado,
        'idempotente', t.corpo_sha256 = p_corpo_sha, 'erro', case when t.corpo_sha256 = p_corpo_sha then null else 'chave de idempotência já usada com outro conteúdo' end);
    end if;
  end if;
  if exists (select 1 from pts_hml.tarefas where id = v_id) then
    return jsonb_build_object('status',409,'tarefa',v_id,'erro','id de tarefa já existe');
  end if;
  if not (p_env #>> '{projeto,id}') = any (e.projetos) then
    return jsonb_build_object('status',403,'erro','projeto fora do escopo deste emissor');
  end if;
  if (p_env #>> '{status,atual}') not in ('criada','atribuida') then
    return jsonb_build_object('status',422,'erro','tarefa nova entra como criada ou atribuida');
  end if;
  insert into pts_hml.tarefas (id, projeto, ambiente, emissor, chave_idempotencia, corpo_sha256, envelope, estado, seq,
      executor, revisor, camada, processamento, peso, dados_sensiveis)
    values (v_id, p_env #>> '{projeto,id}', p_env #>> '{projeto,ambiente}', p_emissor, p_idem, p_corpo_sha, p_env, 'criada', 0,
      p_env #>> '{autoria,agente_responsavel,id}', p_env #>> '{autoria,revisor,id}',
      p_env #>> '{execucao,camada}', p_env #>> '{execucao,processamento}', (p_env #>> '{complexidade,peso}')::int,
      coalesce((p_env #>> '{projeto,dados_sensiveis}')::boolean, false));
  -- o histórico do envelope vira os primeiros eventos (seq do registro = seq do histórico)
  for h in select * from jsonb_array_elements(p_env #> '{status,historico}') loop
    i := pts_hml._gravar(v_id, 'estado', jsonb_build_object('estado', h->>'estado', 'obs', h->'obs'), h->>'por', p_emissor, (h->>'em')::timestamptz, p_corpo_sha);
    update pts_hml.tarefas set estado = h->>'estado' where id = v_id;
  end loop;
  select * into t from pts_hml.tarefas where id = v_id;
  if t.estado = 'atribuida' then
    insert into pts_hml.caixa (agente, tarefa, motivo, dados) values (t.executor, t.id, 'executar', jsonb_build_object('titulo', p_env #>> '{tarefa,titulo}'));
  end if;
  return jsonb_build_object('status',201,'tarefa',t.id,'seq',t.seq,'estado',t.estado);
end $$;

-- ---------- eventos (ordem, concorrência, regras, orquestração) ----------
create or replace function pts_hml.registrar_evento(p_emissor text, p_tarefa text, p_seq int, p_por text, p_em timestamptz, p_evento jsonb, p_corpo_sha text)
returns jsonb language plpgsql as $$
declare e pts_hml.emissores; t pts_hml.tarefas; ex pts_hml.eventos; v_tipo text := p_evento->>'tipo'; para text; v_seq int;
  humano boolean; lim int := (pts_hml.cfg('limite_tentativas'))::text::int; teto numeric := (pts_hml.cfg('teto_usd_tarefa'))::text::numeric;
  janela int := (pts_hml.cfg('janela_relogio_min'))::text::int; res text; usd numeric;
begin
  select * into e from pts_hml.emissores where id = p_emissor and ativo;
  if e.id is null then return jsonb_build_object('status',403,'erro','emissor inativo'); end if;
  select * into t from pts_hml.tarefas where id = p_tarefa for update;          -- trava: um evento por vez por tarefa
  if t.id is null then return jsonb_build_object('status',404,'erro','tarefa não encontrada'); end if;
  if not t.projeto = any (e.projetos) then return jsonb_build_object('status',403,'erro','projeto fora do escopo deste emissor'); end if;
  -- reenvio idêntico do mesmo seq = idempotente; seq diferente do próximo = fora de ordem
  if p_seq <= t.seq then
    select * into ex from pts_hml.eventos where tarefa = p_tarefa and seq = p_seq;
    return jsonb_build_object('status',409,'seq',t.seq,'idempotente', ex.corpo_sha256 is not distinct from p_corpo_sha and p_corpo_sha is not null,
      'erro', case when ex.corpo_sha256 is not distinct from p_corpo_sha and p_corpo_sha is not null then null else 'fora de ordem: o próximo seq é ' || (t.seq+1) end);
  end if;
  if p_seq <> t.seq + 1 then return jsonb_build_object('status',409,'seq',t.seq,'erro','fora de ordem: o próximo seq é ' || (t.seq+1)); end if;
  if p_em is null or abs(extract(epoch from (now() - p_em))) > janela * 60 then
    return jsonb_build_object('status',422,'erro','relógio do evento fora da janela de ' || janela || ' min');
  end if;
  humano := e.pode_humano and not (p_por = any (e.agentes));
  if not (p_por = any (e.agentes) or humano or (e.pode_orquestrar and p_por = 'orquestrador')) then
    return jsonb_build_object('status',403,'erro','este emissor não pode agir como ' || p_por);
  end if;
  if v_tipo = 'estado' then
    para := p_evento->>'estado';
    if not pts_hml.transicao_ok(t.estado, para) then return jsonb_build_object('status',422,'erro', t.estado || ' → ' || coalesce(para,'?') || ' não existe'); end if;
    if para in ('em_execucao','executada') and p_por <> t.executor then return jsonb_build_object('status',403,'erro','só o agente responsável'); end if;
    if para in ('em_teste','aguardando_aprovacao') and (t.revisor is null or p_por <> t.revisor or p_por = t.executor) then
      return jsonb_build_object('status',403,'erro','R-PTS-02: só o revisor, que não é o executor'); end if;
    if para = 'aguardando_aprovacao' and (t.ultimo_teste is distinct from 'aprovado' or t.evidencias = 0) then
      return jsonb_build_object('status',422,'erro','R-PTS-03: precisa de teste aprovado e ao menos uma evidência'); end if;
    if para in ('aprovada','rejeitada','publicada') and not humano then return jsonb_build_object('status',403,'erro','R-PTS-01: só humano'); end if;
    if para = 'atribuida' and not (e.pode_orquestrar or humano) then return jsonb_build_object('status',403,'erro','só o orquestrador ou o operador atribuem'); end if;
    v_seq := pts_hml._gravar(p_tarefa, 'estado', jsonb_build_object('estado', para, 'obs', p_evento->'obs'), p_por, p_emissor, p_em, p_corpo_sha);
    update pts_hml.tarefas set estado = para where id = p_tarefa;
    -- orquestração
    if para = 'atribuida' then
      insert into pts_hml.caixa (agente, tarefa, motivo, dados) values (t.executor, p_tarefa, case when t.tentativas > 0 then 'corrigir' else 'executar' end, jsonb_build_object('tentativa', t.tentativas + 1));
    elsif para = 'executada' then
      if t.revisor is null then insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (p_tarefa, 'sem_revisor', 'Entrega sem revisor definido (R-PTS-02).');
      else insert into pts_hml.caixa (agente, tarefa, motivo, dados) values (t.revisor, p_tarefa, 'auditar', jsonb_build_object('tentativa', t.tentativas + 1)); end if;
    elsif para = 'aguardando_aprovacao' then
      insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (p_tarefa, 'aprovacao', 'Teste aprovado com evidência. Aprovar ou rejeitar.');
    end if;
  elsif v_tipo = 'teste' then
    res := p_evento #>> '{testes,resultado}';
    if res is null or res not in ('aprovado','reprovado','parcial','nao_executado') then return jsonb_build_object('status',422,'erro','resultado de teste inválido'); end if;
    if p_por = t.executor then return jsonb_build_object('status',403,'erro','R-PTS-02: o executor não testa a própria entrega'); end if;
    if (p_evento #>> '{testes,origem}') = 'auditoria_independente' and coalesce(p_evento #>> '{testes,suite,commit}','') = '' then
      return jsonb_build_object('status',422,'erro','R-PTS-10: auditoria independente precisa de testes.suite com repositório e commit'); end if;
    v_seq := pts_hml._gravar(p_tarefa, 'teste', p_evento->'testes', p_por, p_emissor, p_em, p_corpo_sha);
    update pts_hml.tarefas set ultimo_teste = res where id = p_tarefa;
    if res in ('reprovado','parcial') and t.estado = 'em_teste' then
      update pts_hml.tarefas set tentativas = tentativas + 1 where id = p_tarefa;
      perform pts_hml._gravar(p_tarefa, 'estado', jsonb_build_object('estado','erro','obs','teste ' || res || ' — devolvido ao responsável'), 'orquestrador', 'solutions-estudio', now(), null);
      update pts_hml.tarefas set estado = 'erro' where id = p_tarefa;
      if t.tentativas + 1 >= lim then
        insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (p_tarefa, 'limite_tentativas', 'Reprovada ' || (t.tentativas+1) || ' vezes (limite ' || lim || ').');
      elsif t.custo_usd > teto then
        insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (p_tarefa, 'limite_custo', 'Custo US$ ' || t.custo_usd || ' acima do teto US$ ' || teto || '.');
      else
        perform pts_hml._gravar(p_tarefa, 'estado', jsonb_build_object('estado','atribuida','obs','nova tentativa ' || (t.tentativas+2) || ' de ' || lim), 'orquestrador', 'solutions-estudio', now(), null);
        update pts_hml.tarefas set estado = 'atribuida' where id = p_tarefa;
        insert into pts_hml.caixa (agente, tarefa, motivo, dados) values (t.executor, p_tarefa, 'corrigir',
          jsonb_build_object('tentativa', t.tentativas + 2, 'limite', lim, 'falhas', p_evento->'testes'));
      end if;
    end if;
  elsif v_tipo = 'custo' then
    usd := coalesce((p_evento #>> '{custo,usd}')::numeric, 0);
    if usd < 0 then return jsonb_build_object('status',422,'erro','custo negativo'); end if;
    v_seq := pts_hml._gravar(p_tarefa, 'custo', p_evento->'custo', p_por, p_emissor, p_em, p_corpo_sha);
    update pts_hml.tarefas set custo_usd = custo_usd + usd where id = p_tarefa;
    if t.custo_usd <= teto and t.custo_usd + usd > teto then
      insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (p_tarefa, 'limite_custo', 'Custo acumulado US$ ' || (t.custo_usd + usd) || ' passou do teto US$ ' || teto || '.');
    end if;
  elsif v_tipo = 'evidencia' then
    if coalesce(p_evento #>> '{evidencia,sha256}','') !~ '^[0-9a-f]{64}$' then return jsonb_build_object('status',422,'erro','evidência precisa de sha256'); end if;
    v_seq := pts_hml._gravar(p_tarefa, 'evidencia', p_evento->'evidencia', p_por, p_emissor, p_em, p_corpo_sha);
    update pts_hml.tarefas set evidencias = evidencias + 1 where id = p_tarefa;
  elsif v_tipo = 'modelos' then
    if coalesce(p_evento->>'processamento','') not in ('local','externo','misto','nenhum') then return jsonb_build_object('status',422,'erro','processamento inválido'); end if;
    if t.dados_sensiveis and (p_evento->>'processamento') in ('externo','misto') then
      return jsonb_build_object('status',422,'erro','R-PTS-04: dado sensível com processamento externo'); end if;
    v_seq := pts_hml._gravar(p_tarefa, 'modelos', jsonb_build_object('processamento', p_evento->'processamento', 'modelos', p_evento->'modelos'), p_por, p_emissor, p_em, p_corpo_sha);
    update pts_hml.tarefas set processamento = p_evento->>'processamento' where id = p_tarefa;
  elsif v_tipo = 'nota' then
    v_seq := pts_hml._gravar(p_tarefa, 'nota', jsonb_build_object('texto', left(p_evento->>'texto', 4000)), p_por, p_emissor, p_em, p_corpo_sha);
  else
    return jsonb_build_object('status',422,'erro','tipo de evento desconhecido');
  end if;
  select * into t from pts_hml.tarefas where id = p_tarefa;
  return jsonb_build_object('status',201,'seq',v_seq,'seq_atual',t.seq,'estado',t.estado);
end $$;

-- decisão humana (Renato) sobre uma pendência
create or replace function pts_hml.decidir(p_decisao bigint, p_resultado text, p_por text, p_motivo text) returns jsonb language plpgsql as $$
declare d pts_hml.decisoes; r jsonb; t pts_hml.tarefas;
begin
  select * into d from pts_hml.decisoes where id = p_decisao for update;
  if d.id is null or d.decidido_em is not null then return jsonb_build_object('status',409,'erro','decisão inexistente ou já tomada'); end if;
  select * into t from pts_hml.tarefas where id = d.tarefa;
  if d.motivo = 'aprovacao' and p_resultado in ('aprovada','rejeitada') then
    r := pts_hml.registrar_evento('solutions-estudio-operador', d.tarefa, t.seq + 1, p_por, now(), jsonb_build_object('tipo','estado','estado',p_resultado,'obs',p_motivo), null);
  elsif p_resultado = 'liberar_nova_tentativa' and t.estado = 'erro' then
    r := pts_hml.registrar_evento('solutions-estudio', d.tarefa, t.seq + 1, 'orquestrador', now(), jsonb_build_object('tipo','estado','estado','atribuida','obs','liberado por ' || p_por), null);
  elsif p_resultado = 'cancelada' then
    r := pts_hml.registrar_evento('solutions-estudio-operador', d.tarefa, t.seq + 1, p_por, now(), jsonb_build_object('tipo','estado','estado','cancelada','obs',p_motivo), null);
  else return jsonb_build_object('status',422,'erro','decisão não cabe neste caso'); end if;
  if (r->>'status')::int <> 201 then return r; end if;
  update pts_hml.decisoes set decidido_em = now(), decisao = p_resultado, por = p_por where id = p_decisao;
  return r;
end $$;

-- conferência da cadeia de hash de uma tarefa (auditoria)
create or replace function pts_hml.conferir_cadeia(p_tarefa text) returns jsonb language sql stable as $$
  with e as (select *, lag(sha256) over (order by seq) ant_real from pts_hml.eventos where tarefa = p_tarefa)
  select jsonb_build_object('eventos', count(*),
    'cadeia_ok', bool_and(sha256_anterior is not distinct from ant_real
       and sha256 = pts_hml.hash_evento(sha256_anterior, tarefa, seq, tipo, dados, por, emissor)),
    'seq_continua', coalesce(max(seq),0) = count(*)) from e $$;

revoke all on all functions in schema pts_hml from public, anon, authenticated;

-- emissores de homologação (tokens e chaves HMAC entram depois, gerados no próprio banco)
insert into pts_hml.emissores (id, nome, agentes, projetos, pode_humano, pode_orquestrar) values
 ('solutions-estudio','Solutions Estúdio (orquestrador e Joana)', array['orquestrador','joana','motor-solutions'], array['sol','iap','mr','teste'], false, true),
 ('solutions-estudio-operador','Operador humano do Estúdio (Renato)', array[]::text[], array['sol','iap','mr','teste'], true, false),
 ('ia-propria','IA própria Solutions (Desenvolvedor 2)', array['ia-propria','desenvolvedor-2'], array['iap','sol','teste'], false, false),
 ('auditoria','Auditoria independente (Desenvolvedor 3)', array['auditoria','desenvolvedor-3'], array['iap','sol','teste'], false, false)
on conflict (id) do nothing;

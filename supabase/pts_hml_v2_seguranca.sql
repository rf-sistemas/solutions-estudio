-- PTS 1.2 · registro de homologação — v2 (OD 007, Entrega 1: segurança e estabilidade). 12/12/2026.
-- Corrige os achados do D3 (OD 006): E-A1, R-OBS-1, E-M1, E-M2, E-M5, E-M6, E-M7, E-M8, E-M10, E-B1 e
-- os erros 500 por entrada inválida; aplica R-PTS-08 (validade da permissão) e R-PTS-09 (auditor não executa nem revisa).
-- O PTS 1.2 não muda.

-- ---------- configuração ----------
insert into pts_hml.config values
 ('projetos_hml', '["teste","sol","iap"]'),          -- E-M8/E-M10: projeto de cliente (mr) fora da homologação
 ('agentes_auditores', '["auditoria","desenvolvedor-3"]'),
 ('taxa_min_emissor', '120'), ('taxa_min_anonimo', '60')
on conflict (chave) do nothing;

-- ---------- novas colunas ----------
alter table pts_hml.tarefas add column if not exists bloqueio text;          -- E-M6/E-M7: limite atingido = tarefa travada até o Renato decidir
alter table pts_hml.tarefas add column if not exists permissao_expira timestamptz;  -- R-PTS-08
alter table pts_hml.chaves alter column vault_nome drop not null;
alter table pts_hml.chaves add column if not exists origem text not null default 'vault' check (origem in ('vault','env'));
alter table pts_hml.chaves add column if not exists env_nome text;           -- custódia separada: chave em segredo da função, fora do banco

alter table pts_hml.decisoes drop constraint if exists decisoes_motivo_check;
alter table pts_hml.decisoes add constraint decisoes_motivo_check check (motivo in
  ('aprovacao','limite_tentativas','limite_custo','sem_revisor','impedimento','agente_indisponivel','agente_parado'));

-- E-M2: contador atômico por janela de 1 minuto (antes de qualquer processamento)
create table if not exists pts_hml.taxa (chave text not null, minuto timestamptz not null, n int not null default 0, primary key (chave, minuto));
create or replace function pts_hml.consumir_taxa(p_chave text, p_limite int) returns int language sql as $$
  insert into pts_hml.taxa (chave, minuto, n) values (p_chave, date_trunc('minute', now()), 1)
  on conflict (chave, minuto) do update set n = pts_hml.taxa.n + 1
  returning case when n > p_limite then -n else n end $$;

-- ---------- imutabilidade reforçada ----------
-- tarefas: não se apagam; envelope, emissor, projeto, executor e revisor não mudam depois de criados
create or replace function pts_hml.tarefa_protegida() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'PTS: tarefa não se apaga' using errcode = '42501'; end if;
  if new.id <> old.id or new.envelope <> old.envelope or new.emissor <> old.emissor or new.projeto <> old.projeto
     or new.executor <> old.executor or new.revisor is distinct from old.revisor or new.corpo_sha256 <> old.corpo_sha256
     or new.seq < old.seq then
    raise exception 'PTS: campos de origem da tarefa são imutáveis' using errcode = '42501'; end if;
  return new;
end $$;
drop trigger if exists tarefa_protegida on pts_hml.tarefas;
create trigger tarefa_protegida before update or delete on pts_hml.tarefas for each row execute function pts_hml.tarefa_protegida();
-- decisões: não se apagam; só podem ser decididas uma vez
create or replace function pts_hml.decisao_protegida() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'PTS: decisão não se apaga' using errcode = '42501'; end if;
  if old.decidido_em is not null or new.tarefa <> old.tarefa or new.motivo <> old.motivo or new.detalhe is distinct from old.detalhe then
    raise exception 'PTS: decisão já tomada ou campo imutável' using errcode = '42501'; end if;
  return new;
end $$;
drop trigger if exists decisao_protegida on pts_hml.decisoes;
create trigger decisao_protegida before update or delete on pts_hml.decisoes for each row execute function pts_hml.decisao_protegida();
drop trigger if exists decisoes_trunc on pts_hml.decisoes;
create trigger decisoes_trunc before truncate on pts_hml.decisoes for each statement execute function pts_hml.imutavel();
drop trigger if exists tarefas_trunc on pts_hml.tarefas;
create trigger tarefas_trunc before truncate on pts_hml.tarefas for each statement execute function pts_hml.imutavel();
-- caixa: itens não se apagam
create or replace function pts_hml.caixa_protegida() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'PTS: item da caixa não se apaga' using errcode = '42501'; end if;
  if new.agente <> old.agente or new.tarefa <> old.tarefa or new.motivo <> old.motivo or old.recebido_em is not null then
    raise exception 'PTS: item da caixa já recebido ou campo imutável' using errcode = '42501'; end if;
  return new;
end $$;
drop trigger if exists caixa_protegida on pts_hml.caixa;
create trigger caixa_protegida before update or delete on pts_hml.caixa for each row execute function pts_hml.caixa_protegida();

-- arquivos: o mesmo conteúdo pode ser evidência de tarefas diferentes, sem revelar o caminho de outra tarefa
alter table pts_hml.arquivos drop constraint if exists arquivos_pkey;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'arquivos_pk_tarefa') then
    -- a tabela é só-acréscimo (gatilho de instrução); a troca de chave não altera linhas
    alter table pts_hml.arquivos add constraint arquivos_pk_tarefa primary key (tarefa, sha256);
  end if; end $$;

-- ---------- utilidades ----------
create or replace function pts_hml.e_auditor(p text) returns boolean language sql stable as $$
  select p in (select jsonb_array_elements_text(pts_hml.cfg('agentes_auditores'))) $$;
create or replace function pts_hml.projeto_hml(p text) returns boolean language sql stable as $$
  select p in (select jsonb_array_elements_text(pts_hml.cfg('projetos_hml'))) $$;
create or replace function pts_hml.num_ou_nulo(t text) returns numeric language plpgsql immutable as $$
begin return t::numeric; exception when others then return null; end $$;

-- máquina de estados: cancelada e erro deixam de ser "de qualquer estado por qualquer um" (E-A1)
create or replace function pts_hml.transicao_ok(de text, para text) returns boolean language sql immutable as $$
  select case
    when de in ('publicada','rejeitada','cancelada') then false
    when para = 'cancelada' then true                                   -- só humano (conferido no registrar_evento)
    when para = 'erro' then de in ('em_execucao','executada','em_teste')  -- falha de execução ou de teste
    when de = 'criada' then para = 'atribuida'
    when de = 'atribuida' then para = 'em_execucao'
    when de = 'em_execucao' then para = 'executada'
    when de = 'executada' then para = 'em_teste'
    when de = 'em_teste' then para = 'aguardando_aprovacao'
    when de = 'aguardando_aprovacao' then para in ('aprovada','rejeitada')
    when de = 'aprovada' then para = 'publicada'
    when de = 'erro' then para = 'atribuida'
    else false end $$;

-- ---------- criação ----------
create or replace function pts_hml.criar_tarefa(p_emissor text, p_idem text, p_env jsonb, p_corpo_sha text)
returns jsonb language plpgsql as $$
declare e pts_hml.emissores; t pts_hml.tarefas; v_id text := p_env #>> '{tarefa,id}'; h jsonb; i int := 0;
  v_proj text := p_env #>> '{projeto,id}'; v_exec text := p_env #>> '{autoria,agente_responsavel,id}';
  v_rev text := p_env #>> '{autoria,revisor,id}'; v_hist jsonb := coalesce(p_env #> '{status,historico}', '[]'); v_atual text := p_env #>> '{status,atual}';
  v_exp timestamptz;
begin
  select * into e from pts_hml.emissores where id = p_emissor and ativo;
  if e.id is null then return jsonb_build_object('status',403,'erro','emissor inativo'); end if;
  -- E-M1: criações concorrentes do mesmo id ou da mesma chave são serializadas
  perform pg_advisory_xact_lock(hashtext('pts_hml:tarefa:' || coalesce(v_id,'')));
  if p_idem is not null then perform pg_advisory_xact_lock(hashtext('pts_hml:idem:' || p_emissor || ':' || p_idem)); end if;
  if p_idem is not null then
    select * into t from pts_hml.tarefas where emissor = p_emissor and chave_idempotencia = p_idem;
    if t.id is not null then
      return jsonb_build_object('status',409,'tarefa',t.id,'seq',t.seq,'estado',t.estado,
        'idempotente', t.corpo_sha256 = p_corpo_sha, 'erro', case when t.corpo_sha256 = p_corpo_sha then null else 'chave de idempotência já usada com outro conteúdo' end);
    end if;
  end if;
  if exists (select 1 from pts_hml.tarefas where id = v_id) then
    return jsonb_build_object('status',409,'tarefa',v_id,'erro','id de tarefa já existe'); end if;
  -- isolamento: só projetos do emissor e só projetos de homologação (E-M8/E-M10)
  if not v_proj = any (e.projetos) or not pts_hml.projeto_hml(v_proj) then
    return jsonb_build_object('status',403,'erro','projeto fora do escopo deste emissor ou fora da homologação'); end if;
  -- R-PTS-09: auditor independente nunca executa nem revisa
  if pts_hml.e_auditor(v_exec) or pts_hml.e_auditor(coalesce(v_rev,'')) then
    return jsonb_build_object('status',422,'erro','R-PTS-09: auditor independente não pode ser executor nem revisor'); end if;
  -- R-PTS-08: permissão já vencida não cria tarefa
  begin v_exp := (p_env #>> '{permissoes,expira_em}')::timestamptz; exception when others then v_exp := null; end;
  if v_exp is not null and v_exp < now() then return jsonb_build_object('status',422,'erro','R-PTS-08: permissão do envelope já venceu'); end if;
  -- E-M5: o histórico de criação só pode ser [criada] ou [criada, atribuida], com atores que o emissor pode usar
  if jsonb_array_length(v_hist) not in (1,2) or v_hist->0->>'estado' <> 'criada'
     or (jsonb_array_length(v_hist) = 2 and v_hist->1->>'estado' <> 'atribuida') or v_atual not in ('criada','atribuida') then
    return jsonb_build_object('status',422,'erro','tarefa nova entra só com o histórico [criada] ou [criada, atribuida]'); end if;
  for h in select * from jsonb_array_elements(v_hist) loop
    if not ((h->>'por') = any (e.agentes) or (e.pode_orquestrar and h->>'por' = 'orquestrador')
            or (h->>'estado' = 'atribuida' and h->>'por' = 'orquestrador')
            or (h->>'estado' = 'criada' and h->>'por' = p_env #>> '{autoria,autor,id}')) then
      return jsonb_build_object('status',403,'erro','histórico com ator que este emissor não pode usar: ' || coalesce(h->>'por','?')); end if;
  end loop;
  begin
    insert into pts_hml.tarefas (id, projeto, ambiente, emissor, chave_idempotencia, corpo_sha256, envelope, estado, seq,
        executor, revisor, camada, processamento, peso, dados_sensiveis, permissao_expira)
      values (v_id, v_proj, p_env #>> '{projeto,ambiente}', p_emissor, p_idem, p_corpo_sha, p_env, 'criada', 0,
        v_exec, v_rev, p_env #>> '{execucao,camada}', p_env #>> '{execucao,processamento}', (p_env #>> '{complexidade,peso}')::int,
        coalesce((p_env #>> '{projeto,dados_sensiveis}')::boolean, false), v_exp);
  exception when unique_violation then
    return jsonb_build_object('status',409,'tarefa',v_id,'erro','tarefa criada em paralelo; leia antes de reenviar');
  end;
  for h in select * from jsonb_array_elements(v_hist) loop
    i := i + 1;
    -- a atribuição feita por quem não orquestra é registrada pelo próprio registro (orquestrador do Estúdio)
    perform pts_hml._gravar(v_id, 'estado', jsonb_build_object('estado', h->>'estado', 'obs', h->'obs'),
      case when h->>'estado' = 'atribuida' and not e.pode_orquestrar then 'orquestrador' else h->>'por' end,
      case when h->>'estado' = 'atribuida' and not e.pode_orquestrar then 'solutions-estudio' else p_emissor end,
      (h->>'em')::timestamptz, p_corpo_sha);
    update pts_hml.tarefas set estado = h->>'estado' where id = v_id;
  end loop;
  select * into t from pts_hml.tarefas where id = v_id;
  if t.estado = 'atribuida' then
    insert into pts_hml.caixa (agente, tarefa, motivo, dados) values (t.executor, t.id, 'executar', jsonb_build_object('titulo', p_env #>> '{tarefa,titulo}', 'tentativa', 1));
  end if;
  return jsonb_build_object('status',201,'tarefa',t.id,'seq',t.seq,'estado',t.estado);
end $$;

-- ---------- eventos ----------
-- Ordem das conferências (R-OBS-1): emissor → escopo → ator → papel e regra → bloqueio → seq → relógio → gravação.
create or replace function pts_hml.registrar_evento(p_emissor text, p_tarefa text, p_seq int, p_por text, p_em timestamptz, p_evento jsonb, p_corpo_sha text)
returns jsonb language plpgsql as $$
declare e pts_hml.emissores; t pts_hml.tarefas; ex pts_hml.eventos; v_tipo text := p_evento->>'tipo'; para text; v_seq int;
  humano boolean; orq boolean; lim int := (pts_hml.cfg('limite_tentativas'))::text::int; teto numeric := (pts_hml.cfg('teto_usd_tarefa'))::text::numeric;
  janela int := (pts_hml.cfg('janela_relogio_min'))::text::int; res text; usd numeric; auditor boolean;
begin
  select * into e from pts_hml.emissores where id = p_emissor and ativo;
  if e.id is null then return jsonb_build_object('status',403,'erro','emissor inativo'); end if;
  select * into t from pts_hml.tarefas where id = p_tarefa for update;          -- trava: um evento por vez por tarefa
  if t.id is null or not t.projeto = any (e.projetos) then return jsonb_build_object('status',404,'erro','tarefa não encontrada'); end if;
  -- ator: só os agentes do próprio emissor; humano só pelo emissor do operador; orquestrador só por quem orquestra
  humano := e.pode_humano and not (p_por = any (e.agentes));
  orq := e.pode_orquestrar and p_por = 'orquestrador';
  if not (p_por = any (e.agentes) or humano or orq) then
    return jsonb_build_object('status',403,'erro','este emissor não pode agir como ' || p_por); end if;
  auditor := pts_hml.e_auditor(p_por);
  -- R-PTS-08: permissão vencida bloqueia agentes (o humano continua podendo decidir)
  if not humano and t.permissao_expira is not null and t.permissao_expira < now() then
    return jsonb_build_object('status',403,'erro','R-PTS-08: permissão da tarefa venceu'); end if;
  -- papel e regra, antes do seq
  if v_tipo = 'estado' then
    para := p_evento->>'estado';
    if para = 'cancelada' and not humano then return jsonb_build_object('status',403,'erro','E-A1/R-PTS-01: só o humano cancela'); end if;
    if para = 'erro' and not (p_por = t.executor or orq) then return jsonb_build_object('status',403,'erro','E-A1: só o executor ou o orquestrador registram erro'); end if;
    if para = 'erro' and not orq and t.estado <> 'em_execucao' then return jsonb_build_object('status',422,'erro','o executor só registra erro durante a execução'); end if;
    if para in ('em_execucao','executada') and p_por <> t.executor then return jsonb_build_object('status',403,'erro','só o agente responsável'); end if;
    if para in ('em_teste','aguardando_aprovacao') and (t.revisor is null or p_por <> t.revisor or p_por = t.executor) then
      return jsonb_build_object('status',403,'erro','R-PTS-02: só o revisor, que não é o executor'); end if;
    if para in ('aprovada','rejeitada','publicada') and not humano then return jsonb_build_object('status',403,'erro','R-PTS-01: só humano'); end if;
    if para = 'atribuida' and not (orq or humano) then return jsonb_build_object('status',403,'erro','só o orquestrador ou o operador atribuem'); end if;
    if para is null or not pts_hml.transicao_ok(t.estado, para) then return jsonb_build_object('status',422,'erro', t.estado || ' → ' || coalesce(para,'?') || ' não existe'); end if;
    if para = 'aguardando_aprovacao' and (t.ultimo_teste is distinct from 'aprovado' or t.evidencias = 0) then
      return jsonb_build_object('status',422,'erro','R-PTS-03: precisa de teste aprovado e ao menos uma evidência'); end if;
    -- E-M6/E-M7: com limite atingido, só a decisão do Renato destrava (ou o humano cancela)
    if t.bloqueio is not null and not (humano and para = 'cancelada') then
      return jsonb_build_object('status',423,'erro','tarefa travada: ' || t.bloqueio || ' — aguarda a decisão do Renato'); end if;
  elsif v_tipo = 'teste' then
    res := p_evento #>> '{testes,resultado}';
    if res is null or res not in ('aprovado','reprovado','parcial','nao_executado') then return jsonb_build_object('status',422,'erro','resultado de teste inválido'); end if;
    if p_por = t.executor then return jsonb_build_object('status',403,'erro','R-PTS-02: o executor não testa a própria entrega'); end if;
    if not (p_por = t.revisor or auditor) then return jsonb_build_object('status',403,'erro','só o revisor ou a auditoria independente registram teste'); end if;
    if (p_evento #>> '{testes,origem}') = 'auditoria_independente' and not auditor then
      return jsonb_build_object('status',403,'erro','R-PTS-10: origem auditoria_independente é só da auditoria'); end if;
    if auditor and coalesce(p_evento #>> '{testes,origem}','') <> 'auditoria_independente' then
      return jsonb_build_object('status',422,'erro','R-PTS-10: teste da auditoria precisa de origem auditoria_independente'); end if;
    if auditor and (coalesce(p_evento #>> '{testes,suite,commit}','') !~ '^[0-9a-f]{7,40}$' or coalesce(p_evento #>> '{testes,suite,repositorio}','') = '') then
      return jsonb_build_object('status',422,'erro','R-PTS-10: auditoria independente precisa de testes.suite com repositório e commit'); end if;
    if t.bloqueio is not null then return jsonb_build_object('status',423,'erro','tarefa travada: ' || t.bloqueio); end if;
  elsif v_tipo = 'custo' then
    usd := pts_hml.num_ou_nulo(p_evento #>> '{custo,usd}');
    if usd is null or usd < 0 or usd > 1000 then return jsonb_build_object('status',422,'erro','custo.usd precisa ser número entre 0 e 1000'); end if;
    if not (p_por in (t.executor, coalesce(t.revisor,'')) or orq) then return jsonb_build_object('status',403,'erro','custo só do executor, do revisor ou do orquestrador'); end if;
  elsif v_tipo = 'evidencia' then
    if coalesce(p_evento #>> '{evidencia,sha256}','') !~ '^[0-9a-f]{64}$' or coalesce(p_evento #>> '{evidencia,ref}','') = '' then
      return jsonb_build_object('status',422,'erro','evidência precisa de ref e sha256'); end if;
    if not (p_por in (t.executor, coalesce(t.revisor,'')) or auditor) then return jsonb_build_object('status',403,'erro','evidência só do executor, do revisor ou da auditoria'); end if;
  elsif v_tipo = 'modelos' then
    if coalesce(p_evento->>'processamento','') not in ('local','externo','misto','nenhum') then return jsonb_build_object('status',422,'erro','processamento inválido'); end if;
    if jsonb_typeof(coalesce(p_evento->'modelos','[]')) <> 'array' then return jsonb_build_object('status',422,'erro','modelos precisa ser lista'); end if;
    if p_por <> t.executor then return jsonb_build_object('status',403,'erro','modelos só do executor'); end if;
    if t.dados_sensiveis and (p_evento->>'processamento') in ('externo','misto') then
      return jsonb_build_object('status',422,'erro','R-PTS-04: dado sensível com processamento externo'); end if;
  elsif v_tipo = 'nota' then
    if coalesce(p_evento->>'texto','') = '' then return jsonb_build_object('status',422,'erro','nota sem texto'); end if;
  else
    return jsonb_build_object('status',422,'erro','tipo de evento desconhecido');
  end if;
  -- ordem
  if p_seq <= t.seq then
    select * into ex from pts_hml.eventos where tarefa = p_tarefa and seq = p_seq;
    return jsonb_build_object('status',409,'seq',t.seq,'idempotente', ex.corpo_sha256 is not distinct from p_corpo_sha and p_corpo_sha is not null,
      'erro', case when ex.corpo_sha256 is not distinct from p_corpo_sha and p_corpo_sha is not null then null else 'fora de ordem: o próximo seq é ' || (t.seq+1) end);
  end if;
  if p_seq <> t.seq + 1 then return jsonb_build_object('status',409,'seq',t.seq,'erro','fora de ordem: o próximo seq é ' || (t.seq+1)); end if;
  if p_em is null or abs(extract(epoch from (now() - p_em))) > janela * 60 then
    return jsonb_build_object('status',422,'erro','relógio do evento fora da janela de ' || janela || ' min'); end if;
  -- gravação e orquestração
  if v_tipo = 'estado' then
    v_seq := pts_hml._gravar(p_tarefa, 'estado', jsonb_build_object('estado', para, 'obs', p_evento->'obs'), p_por, p_emissor, p_em, p_corpo_sha);
    update pts_hml.tarefas set estado = para where id = p_tarefa;
    if para = 'atribuida' then
      insert into pts_hml.caixa (agente, tarefa, motivo, dados) values (t.executor, p_tarefa, case when t.tentativas > 0 then 'corrigir' else 'executar' end, jsonb_build_object('tentativa', t.tentativas + 1));
    elsif para = 'executada' then
      if t.revisor is null then insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (p_tarefa, 'sem_revisor', 'Entrega sem revisor definido (R-PTS-02).');
      else insert into pts_hml.caixa (agente, tarefa, motivo, dados) values (t.revisor, p_tarefa, 'auditar', jsonb_build_object('tentativa', t.tentativas + 1)); end if;
    elsif para = 'aguardando_aprovacao' then
      insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (p_tarefa, 'aprovacao', 'Teste aprovado com evidência. Aprovar ou rejeitar.');
    elsif para = 'erro' then
      perform pts_hml._apos_falha(p_tarefa, jsonb_build_object('motivo', coalesce(p_evento->>'obs','erro registrado por ' || p_por)));
    end if;
  elsif v_tipo = 'teste' then
    v_seq := pts_hml._gravar(p_tarefa, 'teste', p_evento->'testes', p_por, p_emissor, p_em, p_corpo_sha);
    update pts_hml.tarefas set ultimo_teste = res where id = p_tarefa;
    if res in ('reprovado','parcial') and t.estado in ('em_teste','executada') then
      perform pts_hml._gravar(p_tarefa, 'estado', jsonb_build_object('estado','erro','obs','teste ' || res || ' por ' || p_por || ' — devolvido ao responsável'), 'orquestrador', 'solutions-estudio', now(), null);
      update pts_hml.tarefas set estado = 'erro' where id = p_tarefa;
      perform pts_hml._apos_falha(p_tarefa, p_evento->'testes');
    end if;
  elsif v_tipo = 'custo' then
    v_seq := pts_hml._gravar(p_tarefa, 'custo', p_evento->'custo', p_por, p_emissor, p_em, p_corpo_sha);
    update pts_hml.tarefas set custo_usd = custo_usd + usd where id = p_tarefa;
    if t.custo_usd + usd > teto and t.bloqueio is null then          -- E-M7: o teto trava a tarefa
      update pts_hml.tarefas set bloqueio = 'limite_custo' where id = p_tarefa;
      insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (p_tarefa, 'limite_custo', 'Custo acumulado US$ ' || (t.custo_usd + usd) || ' passou do teto US$ ' || teto || '.');
    end if;
  elsif v_tipo = 'evidencia' then
    v_seq := pts_hml._gravar(p_tarefa, 'evidencia', p_evento->'evidencia', p_por, p_emissor, p_em, p_corpo_sha);
    update pts_hml.tarefas set evidencias = evidencias + 1 where id = p_tarefa;
  elsif v_tipo = 'modelos' then
    v_seq := pts_hml._gravar(p_tarefa, 'modelos', jsonb_build_object('processamento', p_evento->'processamento', 'modelos', p_evento->'modelos'), p_por, p_emissor, p_em, p_corpo_sha);
    update pts_hml.tarefas set processamento = p_evento->>'processamento' where id = p_tarefa;
  else
    v_seq := pts_hml._gravar(p_tarefa, 'nota', jsonb_build_object('texto', left(p_evento->>'texto', 4000)), p_por, p_emissor, p_em, p_corpo_sha);
  end if;
  select * into t from pts_hml.tarefas where id = p_tarefa;
  return jsonb_build_object('status',201,'seq',v_seq,'seq_atual',t.seq,'estado',t.estado);
end $$;

-- depois de uma falha (tarefa em erro): conta a tentativa; dentro do limite e do teto devolve ao executor, senão trava e chama o Renato (E-M6)
create or replace function pts_hml._apos_falha(p_tarefa text, p_falhas jsonb) returns void language plpgsql as $$
declare t pts_hml.tarefas; lim int := (pts_hml.cfg('limite_tentativas'))::text::int; teto numeric := (pts_hml.cfg('teto_usd_tarefa'))::text::numeric;
begin
  update pts_hml.tarefas set tentativas = tentativas + 1 where id = p_tarefa returning * into t;
  if t.tentativas >= lim then
    update pts_hml.tarefas set bloqueio = 'limite_tentativas' where id = p_tarefa and bloqueio is null;
    insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (p_tarefa, 'limite_tentativas', 'Falhou ' || t.tentativas || ' vezes (limite ' || lim || ').');
  elsif t.bloqueio is not null or t.custo_usd > teto then
    null;   -- já travada: a decisão aberta continua valendo
  else
    perform pts_hml._gravar(p_tarefa, 'estado', jsonb_build_object('estado','atribuida','obs','nova tentativa ' || (t.tentativas+1) || ' de ' || lim), 'orquestrador', 'solutions-estudio', now(), null);
    update pts_hml.tarefas set estado = 'atribuida' where id = p_tarefa;
    insert into pts_hml.caixa (agente, tarefa, motivo, dados) values (t.executor, p_tarefa, 'corrigir',
      jsonb_build_object('tentativa', t.tentativas + 1, 'limite', lim, 'falhas', p_falhas));
  end if;
end $$;

-- decisão humana: destrava a tarefa
create or replace function pts_hml.decidir(p_decisao bigint, p_resultado text, p_por text, p_motivo text) returns jsonb language plpgsql as $$
declare d pts_hml.decisoes; r jsonb; t pts_hml.tarefas;
begin
  select * into d from pts_hml.decisoes where id = p_decisao for update;
  if d.id is null or d.decidido_em is not null then return jsonb_build_object('status',409,'erro','decisão inexistente ou já tomada'); end if;
  select * into t from pts_hml.tarefas where id = d.tarefa;
  if p_resultado = 'cancelada' then
    r := pts_hml.registrar_evento('solutions-estudio-operador', d.tarefa, t.seq + 1, p_por, now(), jsonb_build_object('tipo','estado','estado','cancelada','obs',p_motivo), null);
  elsif d.motivo = 'aprovacao' and p_resultado in ('aprovada','rejeitada') then
    r := pts_hml.registrar_evento('solutions-estudio-operador', d.tarefa, t.seq + 1, p_por, now(), jsonb_build_object('tipo','estado','estado',p_resultado,'obs',p_motivo), null);
  elsif p_resultado = 'liberar_nova_tentativa' and d.motivo in ('limite_tentativas','limite_custo','agente_indisponivel','agente_parado','impedimento') then
    update pts_hml.tarefas set bloqueio = null, tentativas = case when d.motivo = 'limite_tentativas' then 0 else tentativas end where id = d.tarefa;
    if t.estado = 'erro' then
      r := pts_hml.registrar_evento('solutions-estudio', d.tarefa, t.seq + 1, 'orquestrador', now(), jsonb_build_object('tipo','estado','estado','atribuida','obs','liberado por ' || p_por), null);
    else
      r := pts_hml.registrar_evento('solutions-estudio', d.tarefa, t.seq + 1, 'orquestrador', now(), jsonb_build_object('tipo','nota','texto','Liberado por ' || p_por || ': ' || coalesce(p_motivo,'')), null);
    end if;
  else return jsonb_build_object('status',422,'erro','decisão não cabe neste caso'); end if;
  if (r->>'status')::int <> 201 then raise exception 'decisão não aplicada: %', r::text using errcode = 'P0001'; end if;
  update pts_hml.decisoes set decidido_em = now(), decisao = p_resultado, por = p_por where id = p_decisao;
  return r;
end $$;

-- ---------- custódia: a chave HMAC pode viver fora do banco (segredo da função) ----------
-- origem 'env': o selo é conferido com Deno.env[env_nome]; o banco e quem administra o banco não enxergam a chave.

-- projetos de cliente saem do escopo de todos os emissores da homologação (E-M8/E-M10)
update pts_hml.emissores set projetos = array(select unnest(projetos) intersect select jsonb_array_elements_text(pts_hml.cfg('projetos_hml')));

-- R-OBS-2: credenciais de agentes de terceiros geradas pelo D1 deixam de valer
select pts_hml.revogar('ia-propria', 'custódia: credencial gerada pelo D1 (R-OBS-2)');
select pts_hml.revogar('auditoria', 'custódia: credencial gerada pelo D1 e sem uso');

do $$ declare f record; begin
 for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='pts_hml' loop
   execute format('alter function %s set search_path = pts_hml, extensions, pg_catalog', f.sig);
 end loop; end $$;
revoke all on all functions in schema pts_hml from public, anon, authenticated;
revoke all on all tables in schema pts_hml from public, anon, authenticated;

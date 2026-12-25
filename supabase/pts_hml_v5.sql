-- PTS 1.2 · registro de homologação — v5 (OD 013, Segurança definitiva e integração dos programadores). 13/12/2026. Desenvolvedor 1.
-- Fecha os achados do parecer da OD 012 (D3, solutions-tests PR #6):
--   D5-02.5/02.6 — decisão humana passa a exigir uma PROVA de uso único (cadeia de hashes) que só o pts-hml sabe produzir, a partir
--                  de uma chave de âncora que NÃO é a chave de serviço e NÃO está no banco. Quem tem só a chave de serviço (ou SQL
--                  sem a chave) não consegue decidir: o gatilho do evento confere e consome a prova.
--   D5-02.3      — "publicada" vira decisão própria (motivo 'publicacao'), aberta só depois da aprovação ENCERRADA; cada decisão fecha
--                  na mesma transação em que é usada.
--   D5-04.5      — liberar 'agente_indisponivel'/'agente_parado' reentrega o item de trabalho e devolve o agente a 'disponivel'.
--   D5-04.6      — o registro recusa executor = revisor (ou do mesmo emissor) na criação, por qualquer caminho.
--   item 5       — leitura segura de arquivo (op 'arquivo_ler'), item 9 — painel de homologação (ops 'painel_*', 'mensagem_humana').
-- Só o schema pts_hml (homologação). O PTS 1.2 não muda. Nenhuma regra de produção (public) é tocada.

-- ---------- configuração ----------
insert into pts_hml.config values ('ancora_v5_desde', to_jsonb(now())) on conflict (chave) do nothing;

-- ---------- decisão de publicação ----------
alter table pts_hml.decisoes drop constraint if exists decisoes_motivo_check;
alter table pts_hml.decisoes add constraint decisoes_motivo_check check (motivo in
  ('aprovacao','publicacao','limite_tentativas','limite_custo','limite_auditoria','sem_revisor','impedimento','agente_indisponivel','agente_parado'));
alter table pts_hml.decisoes drop constraint if exists decisoes_decisao_check;
alter table pts_hml.decisoes add constraint decisoes_decisao_check check (decisao in
  ('aprovada','rejeitada','publicada','liberar_nova_tentativa','cancelada','devolvida_auditoria'));

-- ---------- cadeia de provas (D5-02.5/02.6) ----------
-- x0 = HMAC(chave de âncora, "PTS-CADEIA/1:<época>"), x(k+1) = sha256(x(k)) em hex. O banco guarda só a CABEÇA (x(N)).
-- Cada decisão revela o elemento anterior (pré-imagem da cabeça), que passa a ser a nova cabeça. Sem a chave de âncora
-- ninguém calcula a próxima pré-imagem; uma prova usada não serve de novo.
create table if not exists pts_hml.ancora_estado (
  id int primary key default 1 check (id = 1), epoca int not null, cabeca text not null check (cabeca ~ '^[0-9a-f]{64}$'),
  n int not null, usos int not null default 0, chave text not null, instalada_em timestamptz not null default now());
create table if not exists pts_hml.ancora_usos (
  n bigserial primary key, epoca int not null, prova text not null, cabeca_anterior text not null,
  tarefa text, seq int, decisao bigint, uso text not null, em timestamptz not null default now());
drop trigger if exists ancora_usos_imutavel on pts_hml.ancora_usos;
create trigger ancora_usos_imutavel before update or delete on pts_hml.ancora_usos for each row execute function pts_hml.imutavel();
drop trigger if exists ancora_usos_trunc on pts_hml.ancora_usos;
create trigger ancora_usos_trunc before truncate on pts_hml.ancora_usos for each statement execute function pts_hml.imutavel();
alter table pts_hml.ancora_estado enable row level security;
alter table pts_hml.ancora_usos enable row level security;

create or replace function pts_hml._h(p text) returns text language sql immutable as $$
  select encode(extensions.digest(convert_to(p, 'UTF8'), 'sha256'), 'hex') $$;

-- consome a prova (chamada pelo gatilho do evento, dentro da mesma transação da decisão)
create or replace function pts_hml._consumir_prova(p_prova text, p_tarefa text, p_seq int, p_decisao bigint, p_uso text) returns void language plpgsql as $$
declare a pts_hml.ancora_estado;
begin
  select * into a from pts_hml.ancora_estado where id = 1 for update;
  if a.id is null then raise exception 'PTS (OD 013): cadeia de provas não instalada' using errcode = '42501'; end if;
  if coalesce(p_prova,'') !~ '^[0-9a-f]{64}$' or pts_hml._h(p_prova) <> a.cabeca then
    raise exception 'PTS (OD 013): prova de decisão inválida ou já usada' using errcode = '42501'; end if;
  insert into pts_hml.ancora_usos (epoca, prova, cabeca_anterior, tarefa, seq, decisao, uso) values (a.epoca, p_prova, a.cabeca, p_tarefa, p_seq, p_decisao, p_uso);
  update pts_hml.ancora_estado set cabeca = p_prova, usos = usos + 1 where id = 1;
end $$;

-- instalação (1ª vez) ou troca de época (autorizada pela próxima prova da época atual)
create or replace function pts_hml.ancora_instalar(p_epoca int, p_cabeca text, p_n int, p_chave text, p_autorizacao text) returns jsonb language plpgsql as $$
declare a pts_hml.ancora_estado;
begin
  if coalesce(p_cabeca,'') !~ '^[0-9a-f]{64}$' or p_n not between 10 and 1000000 or coalesce(p_chave,'') !~ '^[a-z0-9]{2,8}-[0-9a-f]{8}$' then
    return jsonb_build_object('status',422,'erro','instalação inválida'); end if;
  select * into a from pts_hml.ancora_estado where id = 1 for update;
  if a.id is null then
    insert into pts_hml.ancora_estado (epoca, cabeca, n, chave) values (p_epoca, p_cabeca, p_n, p_chave);
    return jsonb_build_object('status',201,'epoca',p_epoca,'instalada',true);
  end if;
  if p_epoca <= a.epoca then return jsonb_build_object('status',409,'erro','época já instalada'); end if;
  perform pts_hml._consumir_prova(p_autorizacao, null, null, null, 'troca de época ' || a.epoca || ' → ' || p_epoca);
  update pts_hml.ancora_estado set epoca = p_epoca, cabeca = p_cabeca, n = p_n, usos = 0, chave = p_chave, instalada_em = now() where id = 1;
  return jsonb_build_object('status',201,'epoca',p_epoca,'instalada',true);
end $$;

-- ---------- D5-04.6: independência executor × revisor na criação, por qualquer caminho ----------
create or replace function pts_hml.tarefa_independente() returns trigger language plpgsql as $$
begin
  if new.revisor is not null and (new.revisor = new.executor or pts_hml.mesmo_emissor(new.executor, new.revisor)) then
    raise exception 'R-PTS-02: revisor não pode ser o executor nem do mesmo emissor' using errcode = '23514'; end if;
  return new;
end $$;
drop trigger if exists tarefa_independente on pts_hml.tarefas;
create trigger tarefa_independente before insert on pts_hml.tarefas for each row execute function pts_hml.tarefa_independente();

-- criar_tarefa: igual à implantada (v2) + a mesma regra com resposta 422 (sem exceção para quem chama pela API)
create or replace function pts_hml.criar_tarefa(p_emissor text, p_idem text, p_env jsonb, p_corpo_sha text)
 returns jsonb language plpgsql as $function$
declare e pts_hml.emissores; t pts_hml.tarefas; v_id text := p_env #>> '{tarefa,id}'; h jsonb; i int := 0;
  v_proj text := p_env #>> '{projeto,id}'; v_exec text := p_env #>> '{autoria,agente_responsavel,id}';
  v_rev text := p_env #>> '{autoria,revisor,id}'; v_hist jsonb := coalesce(p_env #> '{status,historico}', '[]'); v_atual text := p_env #>> '{status,atual}';
  v_exp timestamptz;
begin
  select * into e from pts_hml.emissores where id = p_emissor and ativo;
  if e.id is null then return jsonb_build_object('status',403,'erro','emissor inativo'); end if;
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
  if not v_proj = any (e.projetos) or not pts_hml.projeto_hml(v_proj) then
    return jsonb_build_object('status',403,'erro','projeto fora do escopo deste emissor ou fora da homologação'); end if;
  if pts_hml.e_auditor(v_exec) or pts_hml.e_auditor(coalesce(v_rev,'')) then
    return jsonb_build_object('status',422,'erro','R-PTS-09: auditor independente não pode ser executor nem revisor'); end if;
  -- OD 013 (D5-04.6)
  if v_rev is not null and (v_rev = v_exec or pts_hml.mesmo_emissor(v_exec, v_rev)) then
    return jsonb_build_object('status',422,'erro','R-PTS-02: revisor não pode ser o executor nem do mesmo emissor'); end if;
  begin v_exp := (p_env #>> '{permissoes,expira_em}')::timestamptz; exception when others then v_exp := null; end;
  if v_exp is not null and v_exp < now() then return jsonb_build_object('status',422,'erro','R-PTS-08: permissão do envelope já venceu'); end if;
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
end $function$;

-- ---------- gatilho do evento v5 ----------
-- Além do v4 (cadeia, transição, autoria): decisão humana exige decisão ABERTA do tipo certo + âncora + PROVA de uso único,
-- e 'publicada' exige a aprovação já ENCERRADA como 'aprovada'. Vale para qualquer caminho de gravação.
create or replace function pts_hml.evento_coerente() returns trigger language plpgsql as $$
declare ant text; ult int; t pts_hml.tarefas; prev text; para text; humano boolean := pts_hml.e_humano(new.por); d pts_hml.decisoes;
begin
  select coalesce(max(seq),0) into ult from pts_hml.eventos where tarefa = new.tarefa;
  select sha256 into ant from pts_hml.eventos where tarefa = new.tarefa and seq = ult;
  if new.seq <> ult + 1 or new.sha256_anterior is distinct from ant
     or new.sha256 <> pts_hml.hash_evento(new.sha256_anterior, new.tarefa, new.seq, new.tipo, new.dados, new.por, new.emissor) then
    raise exception 'PTS: evento fora da cadeia (seq % depois de %)', new.seq, ult using errcode = '42501'; end if;
  select * into t from pts_hml.tarefas where id = new.tarefa;
  if new.tipo = 'estado' then
    para := new.dados->>'estado';
    select dados->>'estado' into prev from pts_hml.eventos where tarefa = new.tarefa and tipo = 'estado' order by seq desc limit 1;
    if (prev is null and para is distinct from 'criada')
       or (prev is not null and not pts_hml.transicao_ok(prev, para)
           and not (prev = 'aguardando_aprovacao' and para = 'erro' and new.por = 'orquestrador')) then
      raise exception 'PTS (E-N10): transição % → % não existe', coalesce(prev,'—'), coalesce(para,'?') using errcode = '42501'; end if;
    if t.id is not null then
      if para in ('em_execucao','executada') and new.por is distinct from t.executor then
        raise exception 'PTS (E-N10): % só pelo executor', para using errcode = '42501'; end if;
      if para in ('em_teste','aguardando_aprovacao') and (new.por is distinct from t.revisor or t.revisor = t.executor or pts_hml.mesmo_emissor(t.executor, t.revisor)) then
        raise exception 'PTS (E-N10): % só pelo revisor independente', para using errcode = '42501'; end if;
    end if;
    if para in ('aprovada','rejeitada','publicada','cancelada') and not humano then
      raise exception 'PTS (E-N10): % só por humano', para using errcode = '42501'; end if;
  end if;
  if humano and ((new.tipo = 'estado' and para in ('aprovada','rejeitada','publicada','cancelada')) or new.dados ? 'decisao') then
    if new.emissor <> 'solutions-estudio-operador' or coalesce(new.dados #>> '{ancora,assinatura}','') !~ '^[0-9a-f]{64}$' then
      raise exception 'PTS (E-N10): evento de humano sem decisão aberta ou sem âncora' using errcode = '42501'; end if;
    select * into d from pts_hml.decisoes where id = pts_hml.num_ou_nulo(new.dados->>'decisao')::bigint and tarefa = new.tarefa and decidido_em is null;
    if d.id is null then raise exception 'PTS (E-N10): evento de humano sem decisão aberta ou sem âncora' using errcode = '42501'; end if;
    -- OD 013: o tipo da decisão tem de casar com o que ela autoriza
    if (new.tipo = 'estado' and para in ('aprovada','rejeitada') and d.motivo <> 'aprovacao')
       or (new.tipo = 'estado' and para = 'publicada' and d.motivo <> 'publicacao')
       or (new.tipo <> 'estado' and d.motivo in ('aprovacao','publicacao')) then
      raise exception 'PTS (OD 013): a decisão % (%) não autoriza este evento', d.id, d.motivo using errcode = '42501'; end if;
    if new.tipo = 'estado' and para = 'publicada' and not exists (select 1 from pts_hml.decisoes a where a.tarefa = new.tarefa
         and a.motivo = 'aprovacao' and a.decisao = 'aprovada' and a.decidido_em is not null) then
      raise exception 'PTS (OD 013): publicação sem aprovação humana encerrada' using errcode = '42501'; end if;
    -- OD 013 (D5-02.5/02.6): prova de uso único, que só o pts-hml produz com a chave de âncora
    perform pts_hml._consumir_prova(new.dados #>> '{ancora,prova}', new.tarefa, new.seq, d.id, coalesce(para, 'nota'));
  end if;
  return new;
end $$;
drop trigger if exists evento_coerente on pts_hml.eventos;
create trigger evento_coerente before insert on pts_hml.eventos for each row execute function pts_hml.evento_coerente();

-- ---------- conferência v5 (banco): também cruza cada decisão humana desde a v5 com a cadeia de provas ----------
create or replace function pts_hml.conferir_cadeia(p_tarefa text) returns jsonb language sql stable as $$
  with e as (select *, lag(sha256) over (order by seq) ant_real from pts_hml.eventos where tarefa = p_tarefa),
  s as (select seq, por, dados->>'estado' para, lag(dados->>'estado') over (order by seq) de from e where tipo = 'estado'),
  hd as (select * from e where pts_hml.e_humano(por) and (dados ? 'decisao' or (tipo = 'estado' and dados->>'estado' in ('aprovada','rejeitada','publicada','cancelada')))),
  c as (select count(*) n, bool_and(sha256_anterior is not distinct from ant_real
               and sha256 = pts_hml.hash_evento(sha256_anterior, tarefa, seq, tipo, dados, por, emissor)) ok,
               coalesce(max(seq),0) = count(*) cont, coalesce(max(seq),0) mx,
               (select dados->>'estado' from e e2 where e2.tipo = 'estado' order by seq desc limit 1) est,
               coalesce(sum(case when tipo = 'custo' then pts_hml.num_ou_nulo(dados->>'usd') end),0) usd,
               count(*) filter (where tipo = 'evidencia') ev from e)
  select jsonb_build_object('eventos', c.n, 'cadeia_ok', c.ok, 'seq_continua', c.cont,
    'materializado_ok', t.seq = c.mx and t.estado = coalesce(c.est,'criada') and t.custo_usd = c.usd and t.evidencias = c.ev,
    'transicoes_ok', coalesce((select bool_and(case when de is null then para = 'criada' else pts_hml.transicao_ok(de, para) or (de = 'aguardando_aprovacao' and para = 'erro' and por = 'orquestrador') end) from s), true),
    'humanos_sem_ancora', (select count(*) from hd where gravado_em >= (pts_hml.cfg('ancora_desde') #>> '{}')::timestamptz
                                  and coalesce(dados #>> '{ancora,assinatura}','') !~ '^[0-9a-f]{64}$'),
    'decisoes_sem_prova', (select count(*) from hd where gravado_em >= (pts_hml.cfg('ancora_v5_desde') #>> '{}')::timestamptz
                                  and not exists (select 1 from pts_hml.ancora_usos u where u.tarefa = hd.tarefa and u.seq = hd.seq and u.prova = hd.dados #>> '{ancora,prova}')),
    'publicada_sem_aprovacao', exists (select 1 from s where para = 'publicada') and not exists (select 1 from pts_hml.decisoes a where a.tarefa = p_tarefa
                                  and a.motivo = 'aprovacao' and a.decisao = 'aprovada'))
  from c, pts_hml.tarefas t where t.id = p_tarefa $$;

-- ---------- decisão humana v5 ----------
create or replace function pts_hml.decidir(p_decisao bigint, p_resultado text, p_por text, p_motivo text, p_ancora jsonb) returns jsonb language plpgsql as $$
declare d pts_hml.decisoes; r jsonb; t pts_hml.tarefas; v_seq int; a pts_hml.ancora_estado; quem text; it pts_hml.caixa;
begin
  if not pts_hml.e_humano(p_por) then return jsonb_build_object('status',403,'erro','E-N6: ' || coalesce(p_por,'?') || ' não está na lista de humanos que decidem'); end if;
  if coalesce(p_ancora->>'assinatura','') !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('status',403,'erro','E-N10: decisão sem âncora — só pela rota de decisão do pts-hml com o login do Renato'); end if;
  -- OD 013: a prova de uso único é conferida aqui (resposta limpa) e de novo no gatilho, que a consome
  select * into a from pts_hml.ancora_estado where id = 1;
  if a.id is null or coalesce(p_ancora->>'prova','') !~ '^[0-9a-f]{64}$' or pts_hml._h(p_ancora->>'prova') <> a.cabeca then
    return jsonb_build_object('status',403,'erro','OD 013: decisão sem prova válida — só a rota de decisão do pts-hml, com o login do Renato, produz a prova'); end if;
  select * into d from pts_hml.decisoes where id = p_decisao for update;
  if d.id is null or d.decidido_em is not null then return jsonb_build_object('status',409,'erro','decisão inexistente ou já tomada'); end if;
  select * into t from pts_hml.tarefas where id = d.tarefa for update;
  if p_resultado = 'cancelada' or (d.motivo = 'aprovacao' and p_resultado in ('aprovada','rejeitada')) or (d.motivo = 'publicacao' and p_resultado = 'publicada') then
    r := pts_hml.registrar_evento('solutions-estudio-operador', d.tarefa, t.seq + 1, p_por, now(),
      jsonb_build_object('tipo','estado','estado',p_resultado,'obs',p_motivo,'decisao',d.id,'motivo',p_motivo,'ancora',p_ancora), null);
  elsif p_resultado = 'liberar_nova_tentativa' and d.motivo in ('limite_tentativas','limite_custo','limite_auditoria','agente_indisponivel','agente_parado','impedimento') then
    v_seq := pts_hml._gravar(d.tarefa, 'nota', jsonb_build_object('texto', 'Decisão ' || d.id || ' (' || d.motivo || '): liberado por ' || p_por || ' — ' || coalesce(p_motivo,''),
                             'decisao', d.id, 'resultado', p_resultado, 'motivo', p_motivo, 'ancora', p_ancora),
                             p_por, 'solutions-estudio-operador', now(), null);
    update pts_hml.tarefas set bloqueio = null,
      tentativas = case when d.motivo = 'limite_tentativas' then 0 else tentativas end,
      reprovacoes_auditoria = case when d.motivo = 'limite_auditoria' then 0 else reprovacoes_auditoria end
     where id = d.tarefa;
    if t.estado = 'erro' then
      r := pts_hml.registrar_evento('solutions-estudio', d.tarefa, v_seq + 1, 'orquestrador', now(), jsonb_build_object('tipo','estado','estado','atribuida','obs','liberado por ' || p_por), null);
    else
      -- OD 013 (D5-04.5): agente indisponível/parado — reentrega o item de trabalho do responsável pelo estado atual,
      -- com contagem de acionamentos zerada (item novo), e devolve o agente a 'disponivel'
      if d.motivo in ('agente_indisponivel','agente_parado') and t.estado in ('atribuida','em_execucao','executada','em_teste') then
        quem := case when t.estado in ('executada','em_teste') then t.revisor else t.executor end;
        select * into it from pts_hml.caixa where tarefa = d.tarefa and agente = quem and motivo in ('executar','corrigir','auditar') order by id desc limit 1;
        update pts_hml.agentes set situacao = 'disponivel' where id = quem;
        insert into pts_hml.caixa (agente, tarefa, motivo, dados) values (quem, d.tarefa,
          coalesce(it.motivo, case when t.estado in ('executada','em_teste') then 'auditar' else 'executar' end),
          coalesce(it.dados, '{}'::jsonb) || jsonb_build_object('reentrega_decisao', d.id));
      end if;
      r := jsonb_build_object('status',201,'seq',v_seq,'seq_atual',v_seq,'estado',t.estado);
    end if;
  else return jsonb_build_object('status',422,'erro','decisão não cabe neste caso'); end if;
  if (r->>'status')::int <> 201 then raise exception 'decisão não aplicada: %', r::text using errcode = 'P0001'; end if;
  update pts_hml.decisoes set decidido_em = now(), decisao = p_resultado, por = p_por where id = p_decisao;
  -- OD 013 (D5-02.3): aprovar abre a decisão de publicação; nenhuma outra decisão da tarefa fica aberta para reaproveitar
  if p_resultado = 'aprovada' then
    insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (d.tarefa, 'publicacao', 'Aprovada por ' || p_por || ' (decisão ' || d.id || '). Registrar a publicação ou cancelar.');
  end if;
  if p_resultado in ('rejeitada','publicada','cancelada') then
    update pts_hml.decisoes set decidido_em = now(), decisao = 'cancelada', por = p_por where tarefa = d.tarefa and decidido_em is null and id <> d.id;
  end if;
  return r;
end $$;

-- ---------- mensagem do Renato pelo painel (item 9): nota assinada para um participante, entregue como 'informar' ----------
create or replace function pts_hml.mensagem_humana(p_tarefa text, p_por text, p_para text, p_texto text, p_assinatura jsonb) returns jsonb language plpgsql as $$
declare t pts_hml.tarefas; v_seq int;
begin
  if not pts_hml.e_humano(p_por) then return jsonb_build_object('status',403,'erro','só humano que decide envia mensagem pelo painel'); end if;
  if coalesce(p_assinatura->>'assinatura','') !~ '^[0-9a-f]{64}$' then return jsonb_build_object('status',403,'erro','mensagem sem assinatura do pts-hml'); end if;
  if coalesce(trim(p_texto),'') = '' or length(p_texto) > 4000 then return jsonb_build_object('status',422,'erro','texto vazio ou maior que 4000'); end if;
  select * into t from pts_hml.tarefas where id = p_tarefa for update;
  if t.id is null then return jsonb_build_object('status',404,'erro','tarefa não encontrada'); end if;
  if t.estado in ('publicada','rejeitada','cancelada') then return jsonb_build_object('status',409,'erro','tarefa encerrada'); end if;
  if p_para is null or p_para not in (t.executor, coalesce(t.revisor,'')) then return jsonb_build_object('status',422,'erro','destinatário tem de ser o executor ou o revisor da tarefa'); end if;
  v_seq := pts_hml._gravar(p_tarefa, 'nota', jsonb_build_object('texto', p_texto, 'para', p_para, 'canal', 'painel', 'assinatura', p_assinatura),
                           p_por, 'solutions-estudio-operador', now(), null);
  insert into pts_hml.caixa (agente, tarefa, motivo, dados) values (p_para, p_tarefa, 'informar', jsonb_build_object('de', p_por, 'seq', v_seq, 'texto', p_texto, 'canal', 'painel'));
  return jsonb_build_object('status',201,'seq',v_seq);
end $$;

-- ---------- API (pool do PostgREST, só service_role) ----------
create or replace function public.pts_api(op text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, extensions, pg_catalog as $$
declare r jsonb; e record; t pts_hml.tarefas; c record; v_tarefa text;
begin
  if op = 'inicio' then
    select id, agentes, projetos into e from pts_hml.emissores
      where token_sha256 = p->>'token_sha256' and ativo and (expira_em is null or expira_em > now());
    return jsonb_build_object(
      'emissor', case when e.id is null then null else jsonb_build_object('id', e.id, 'agentes', to_jsonb(e.agentes), 'projetos', to_jsonb(e.projetos)) end,
      'n', pts_hml.consumir_taxa(case when e.id is null then 'anon:' || coalesce(p->>'ip','?') else 'em:' || e.id end,
                                 case when e.id is null then (pts_hml.cfg('taxa_min_anonimo'))::text::int else (pts_hml.cfg('taxa_min_emissor'))::text::int end),
      'limite', case when e.id is null then pts_hml.cfg('taxa_min_anonimo') else pts_hml.cfg('taxa_min_emissor') end);
  elsif op = 'chave' then
    select k.origem, k.env_nome, s.decrypted_secret seg into c from pts_hml.chaves k left join vault.decrypted_secrets s on s.name = k.vault_nome
     where k.emissor = p->>'emissor' and k.chave_id = p->>'chave_id' and k.ativa;
    if c.origem is null then return null; end if;
    return jsonb_build_object('origem', c.origem, 'env_nome', c.env_nome, 'seg', case when c.origem = 'vault' then c.seg end);
  elsif op = 'criar' then
    return pts_hml.criar_tarefa(p->>'emissor', p->>'idem', p->'envelope', p->>'corpo_sha');
  elsif op = 'evento' then
    return pts_hml.registrar_evento(p->>'emissor', p->>'tarefa', (p->>'seq')::int, p->>'por', (p->>'em')::timestamptz, p->'evento', p->>'corpo_sha');
  elsif op = 'tarefa' then
    select * into t from pts_hml.tarefas where id = p->>'tarefa' and projeto in (select jsonb_array_elements_text(p->'projetos'));
    if t.id is null then return null; end if;
    return jsonb_build_object('tarefa', t.id, 'estado', t.estado, 'seq', t.seq, 'proximo_seq', t.seq + 1, 'executor', t.executor, 'revisor', t.revisor,
      'tentativas', t.tentativas, 'reprovacoes_auditoria', t.reprovacoes_auditoria, 'custo_usd', t.custo_usd, 'bloqueio', t.bloqueio, 'envelope', t.envelope,
      'eventos', (select coalesce(jsonb_agg(jsonb_build_object('seq',v.seq,'tipo',v.tipo,'dados',v.dados,'por',v.por,'emissor',v.emissor,
                   'em_cliente',v.em_cliente,'gravado_em',v.gravado_em,'sha256',v.sha256) order by v.seq), '[]') from pts_hml.eventos v where v.tarefa = t.id),
      'cadeia', pts_hml.conferir_cadeia(t.id));
  elsif op = 'listar' then
    return jsonb_build_object('tarefas', coalesce((select jsonb_agg(to_jsonb(x) order by x.atualizado_em desc) from (
      select id, projeto, estado, seq, executor, revisor, camada, processamento, peso, tentativas, reprovacoes_auditoria, custo_usd, bloqueio, atualizado_em
        from pts_hml.tarefas where projeto in (select jsonb_array_elements_text(p->'projetos'))
         and (coalesce(p->>'estado','') = '' or estado = p->>'estado') and (coalesce(p->>'projeto','') = '' or projeto = p->>'projeto')
       order by atualizado_em desc limit 200) x), '[]'));
  elsif op = 'caixa' then
    return jsonb_build_object('itens', coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (
      select c2.id, c2.agente, c2.tarefa, c2.motivo, c2.dados, c2.criado_em, t2.estado, t2.seq as seq_atual
        from pts_hml.caixa c2 join pts_hml.tarefas t2 on t2.id = c2.tarefa
       where c2.recebido_em is null and c2.agente in (select jsonb_array_elements_text(p->'agentes'))
         and t2.projeto in (select jsonb_array_elements_text(p->'projetos')) order by c2.id limit 100) x), '[]'));
  elsif op = 'recebido' then
    update pts_hml.caixa set recebido_em = now(), encerrado = 'recebido pelo agente'
     where id = (p->>'id')::bigint and recebido_em is null and agente in (select jsonb_array_elements_text(p->'agentes')) returning jsonb_build_object('ok', true, 'id', id) into r;
    return r;
  elsif op = 'batimento' then
    with u as (update pts_hml.agentes set ultimo_batimento = now(), situacao = 'disponivel' where emissor = p->>'emissor' returning id)
    select coalesce(jsonb_agg(id), '[]') into r from u;
    return jsonb_build_object('ok', true, 'agentes', r);
  elsif op = 'agentes' then
    return jsonb_build_object('agentes', coalesce((select jsonb_agg(jsonb_build_object('id',id,'modo',modo,'ativo',ativo,'situacao',situacao,'ultimo_batimento',ultimo_batimento) order by id)
      from pts_hml.agentes where emissor = p->>'emissor'), '[]'));
  elsif op = 'arquivo_pre' then
    if not exists (select 1 from pts_hml.tarefas where id = p->>'tarefa' and projeto in (select jsonb_array_elements_text(p->'projetos'))) then return null; end if;
    return jsonb_build_object('max', pts_hml.cfg('arquivo_max_bytes'),
      'caminho', (select caminho from pts_hml.arquivos where tarefa = p->>'tarefa' and sha256 = p->>'sha256'));
  elsif op = 'arquivo' then
    insert into pts_hml.arquivos (sha256, tarefa, nome, caminho, bytes, emissor)
      values (p->>'sha256', p->>'tarefa', p->>'nome', p->>'caminho', (p->>'bytes')::int, p->>'emissor') on conflict do nothing;
    return jsonb_build_object('ok', true);
  elsif op = 'arquivo_ler' then
    -- OD 013 (item 5, D5-05.1): leitura só por participante da tarefa (executor ou revisor) ou pela auditoria independente,
    -- dentro dos projetos do emissor e só de arquivo registrado. Qualquer outro caso = null (404, sem revelar existência).
    select a.sha256, a.bytes, a.caminho, a.tarefa into c from pts_hml.arquivos a join pts_hml.tarefas t2 on t2.id = a.tarefa
     where a.caminho = p->>'caminho' and t2.projeto in (select jsonb_array_elements_text(p->'projetos'))
       and (t2.executor in (select jsonb_array_elements_text(p->'agentes')) or t2.revisor in (select jsonb_array_elements_text(p->'agentes'))
            or exists (select 1 from jsonb_array_elements_text(p->'agentes') x where pts_hml.e_auditor(x)));
    if c.sha256 is null then return null; end if;
    return jsonb_build_object('sha256', c.sha256, 'bytes', c.bytes, 'caminho', c.caminho, 'tarefa', c.tarefa, 'max', pts_hml.cfg('arquivo_max_bytes'));
  elsif op = 'log' then
    insert into pts_hml.api_log (emissor, metodo, rota, status, ms, erro)
      values (p->>'emissor', p->>'metodo', left(p->>'rota', 200), (p->>'status')::int, (p->>'ms')::int, left(p->>'erro', 300));
    return null;
  elsif op = 'segredo_agente_teste' then
    if p->>'nome' not in ('pts_hml_token:teste-executor','pts_hml_hmac:teste-executor:k1','pts_hml_token:teste-revisor',
                          'pts_hml_hmac:teste-revisor:k1','pts_hml_token:revisor-auto','pts_hml_hmac:revisor-auto:k1') then return null; end if;
    return to_jsonb((select decrypted_secret from vault.decrypted_secrets where name = p->>'nome'));
  elsif op = 'decidir' then
    -- OD 013: sem a prova de uso único (que só o pts-hml produz, com a chave de âncora) a decisão é recusada (403)
    return pts_hml.decidir((p->>'decisao')::bigint, p->>'resultado', p->>'por', p->>'motivo', p->'ancora');
  elsif op = 'ancora_estado' then
    return jsonb_build_object('v5_desde', pts_hml.cfg('ancora_v5_desde'),
      'estado', (select jsonb_build_object('epoca', epoca, 'cabeca', cabeca, 'n', n, 'usos', usos, 'chave', chave) from pts_hml.ancora_estado where id = 1));
  elsif op = 'ancora_instalar' then
    return pts_hml.ancora_instalar((p->>'epoca')::int, p->>'cabeca', (p->>'n')::int, p->>'chave', p->>'autorizacao');
  elsif op = 'humano_por_email' then
    return (select to_jsonb(h.key) from jsonb_each_text(pts_hml.cfg('humanos_email')) h
             where lower(h.value) = lower(p->>'email') and pts_hml.e_humano(h.key)
               and exists (select 1 from public.operadores o where o.ativo and lower(o.email) = lower(p->>'email')) limit 1);
  elsif op = 'decisao' then
    return (select jsonb_build_object('id', d.id, 'tarefa', d.tarefa, 'motivo', d.motivo, 'aberta', d.decidido_em is null) from pts_hml.decisoes d where d.id = (p->>'id')::bigint);
  elsif op = 'cadeia' then
    return pts_hml.conferir_cadeia(p->>'tarefa');
  elsif op = 'eventos_humanos' then
    return coalesce((select jsonb_agg(jsonb_build_object('seq',seq,'tipo',tipo,'por',por,'dados',dados,'gravado_em',gravado_em) order by seq)
      from pts_hml.eventos where tarefa = p->>'tarefa' and pts_hml.e_humano(por)), '[]'::jsonb);
  elsif op = 'conferir_selo_estudio' then
    return to_jsonb(pts_hml.conferir_selo_estudio(p->'mensagem'));
  -- ---- OD 013, item 9: painel de homologação (só depois do login do Renato no pts-hml) ----
  elsif op = 'painel_resumo' then
    return jsonb_build_object(
      'tarefas', coalesce((select jsonb_agg(to_jsonb(x) order by x.atualizado_em desc) from (
         select id, projeto, estado, seq, executor, revisor, tentativas, custo_usd, bloqueio, atualizado_em, envelope #>> '{tarefa,titulo}' titulo
           from pts_hml.tarefas order by atualizado_em desc limit 100) x), '[]'),
      'decisoes', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'tarefa', d.tarefa, 'motivo', d.motivo, 'detalhe', d.detalhe, 'criado_em', d.criado_em,
         'titulo', t2.envelope #>> '{tarefa,titulo}', 'estado', t2.estado) order by d.id desc)
         from pts_hml.decisoes d join pts_hml.tarefas t2 on t2.id = d.tarefa where d.decidido_em is null), '[]'),
      'agentes', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'emissor', emissor, 'modo', modo, 'ativo', ativo, 'situacao', situacao, 'ultimo_batimento', ultimo_batimento) order by id)
         from pts_hml.agentes), '[]'),
      'ancora', (select jsonb_build_object('epoca', epoca, 'usos', usos, 'n', n, 'chave', chave) from pts_hml.ancora_estado where id = 1));
  elsif op = 'painel_tarefa' then
    select * into t from pts_hml.tarefas where id = p->>'tarefa';
    if t.id is null then return null; end if;
    return jsonb_build_object('tarefa', t.id, 'projeto', t.projeto, 'estado', t.estado, 'seq', t.seq, 'executor', t.executor, 'revisor', t.revisor,
      'tentativas', t.tentativas, 'custo_usd', t.custo_usd, 'bloqueio', t.bloqueio,
      'titulo', t.envelope #>> '{tarefa,titulo}', 'descricao', t.envelope #>> '{tarefa,descricao}',
      'eventos', (select coalesce(jsonb_agg(jsonb_build_object('seq',v.seq,'tipo',v.tipo,'dados',v.dados - 'ancora' - 'assinatura','por',v.por,'gravado_em',v.gravado_em) order by v.seq), '[]')
                    from pts_hml.eventos v where v.tarefa = t.id),
      'arquivos', (select coalesce(jsonb_agg(jsonb_build_object('nome', a.nome, 'caminho', a.caminho, 'sha256', a.sha256, 'bytes', a.bytes, 'emissor', a.emissor, 'em', a.em) order by a.em), '[]')
                    from pts_hml.arquivos a where a.tarefa = t.id),
      'decisoes', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'motivo', d.motivo, 'detalhe', d.detalhe, 'aberta', d.decidido_em is null, 'decisao', d.decisao, 'por', d.por, 'decidido_em', d.decidido_em) order by d.id), '[]')
                    from pts_hml.decisoes d where d.tarefa = t.id));
  elsif op = 'painel_arquivo' then
    -- o Renato lê qualquer arquivo registrado de tarefa de homologação
    return (select jsonb_build_object('sha256', a.sha256, 'bytes', a.bytes, 'caminho', a.caminho, 'tarefa', a.tarefa, 'nome', a.nome) from pts_hml.arquivos a where a.caminho = p->>'caminho');
  elsif op = 'mensagem_humana' then
    return pts_hml.mensagem_humana(p->>'tarefa', p->>'por', p->>'para', p->>'texto', p->'assinatura');
  end if;
  raise exception 'pts_api: operação desconhecida' using errcode = '22023';
end $$;
revoke all on function public.pts_api(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_api(text, jsonb) to service_role;

-- ---------- fecho: search_path fixo e permissões ----------
do $$ declare f record; begin
 for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='pts_hml' loop
   execute format('alter function %s set search_path = pts_hml, extensions, pg_catalog', f.sig);
 end loop; end $$;
revoke all on all functions in schema pts_hml from public, anon, authenticated;
revoke all on all tables in schema pts_hml from public, anon, authenticated;
revoke all on all sequences in schema pts_hml from public, anon, authenticated;

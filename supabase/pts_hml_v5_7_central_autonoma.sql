-- PTS registro v5.7 (OD 016 · parecer D3 GWT7AE ev. 37 — despertar autônomo). Só homologação; canais continuam DESLIGADOS.
--  (1) fila única: ordens assinadas também de AGENTE (origem 'agente'), com teto diário e sem pingue-pongue (sem cadeia automática).
--  (2) acionamento por API: segue na função (segredo da função); aqui só a cancela e a lista do que reacionar.
--  (3) vigia universal: ordem pendente sem canal, ordem acionada sem "recebida" e recado (caixa) parado para agente sem canal viram ALERTA.
--  (4) retomada automática limitada: ordem acionada sem sessão no prazo → 1 reacionamento automático → se falhar de novo, impedimento
--      + decisão 'agente_parado' para o Renato.
--  (5) registro verificável: cada fase leva o hash da anterior (cadeia por ordem); pts_central('conferir_fases') recalcula.
--  (6) credencial: pts_hml.gerar_credencial(emissor) gera token + segredo no banco e devolve UMA vez à função, que cifra para a chave
--      pública do agente; no banco ficam só o hash do token e o segredo no cofre; o emissor continua DESLIGADO.

alter table pts_hml.ordens add column if not exists reacionamentos int not null default 0, add column if not exists reacionar boolean not null default false;
alter table pts_hml.ordens drop constraint if exists ordens_origem_check;
alter table pts_hml.ordens add constraint ordens_origem_check check (origem in ('painel','joana_mcp','agente'));

create or replace function pts_hml._origem_ok(o text) returns boolean language sql immutable as $$ select o in ('painel','joana_mcp','agente') $$;

-- (5) cadeia de hash das fases
alter table pts_hml.ordem_atividade add column if not exists hash text, add column if not exists hash_anterior text;
create or replace function pts_hml._fase_hash() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
begin
  select hash into new.hash_anterior from pts_hml.ordem_atividade where ordem = new.ordem order by id desc limit 1;
  new.em := coalesce(new.em, now());
  new.hash := encode(extensions.digest(coalesce(new.hash_anterior, 'PTS-FASE/1') || '|' || new.ordem || '|' || new.agente || '|' || new.fase || '|' ||
    coalesce(new.detalhe, '') || '|' || coalesce(new.sessao, '') || '|' || new.por || '|' || to_char(new.em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'sha256'), 'hex');
  return new;
end $$;
drop trigger if exists ordem_atividade_hash on pts_hml.ordem_atividade;
create trigger ordem_atividade_hash before insert on pts_hml.ordem_atividade for each row execute function pts_hml._fase_hash();

-- (3) alertas do vigia universal (histórico imutável; um alerta por chave)
create table if not exists pts_hml.alertas (id bigserial primary key, chave text unique not null, tipo text not null, agente text, ordem bigint, caixa bigint,
  detalhe text not null, em timestamptz not null default now());
alter table pts_hml.alertas enable row level security;
revoke all on pts_hml.alertas from public, anon, authenticated;
drop trigger if exists alertas_imutavel on pts_hml.alertas;
create trigger alertas_imutavel before update or delete on pts_hml.alertas for each row execute function pts_hml.ordem_atividade_imutavel();
insert into pts_hml.config (chave, valor) values ('vigia_universal_min', '{"pendente_sem_canal": 30, "sem_recebida": 5, "recado_parado": 30}'::jsonb) on conflict (chave) do nothing;

-- (6) credencial gerada no banco, devolvida uma vez à função (service_role), que cifra para o agente
create or replace function pts_hml.gerar_credencial(p_emissor text) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare tok text := encode(extensions.gen_random_bytes(32), 'hex'); seg text := encode(extensions.gen_random_bytes(32), 'hex'); n int; cid text; vn text;
begin
  if not exists (select 1 from pts_hml.emissores where id = p_emissor) then return jsonb_build_object('status',404,'erro','emissor inexistente'); end if;
  if p_emissor in (select id from pts_hml.emissores where pode_humano or pode_orquestrar) then return jsonb_build_object('status',403,'erro','emissor privilegiado não recebe credencial por aqui'); end if;
  select count(*) + 1 into n from pts_hml.chaves where emissor = p_emissor; cid := 'k' || n; vn := 'pts_hml_hmac:' || p_emissor || ':' || cid;
  perform vault.create_secret(seg, vn, 'OD 016: credencial entregue cifrada ao agente');
  update pts_hml.chaves set ativa = false where emissor = p_emissor;
  insert into pts_hml.chaves (emissor, chave_id, vault_nome, ativa) values (p_emissor, cid, vn, true);
  update pts_hml.emissores set token_sha256 = encode(extensions.digest(tok, 'sha256'), 'hex') where id = p_emissor;   -- continua DESLIGADO (ativo inalterado)
  return jsonb_build_object('status',201,'emissor',p_emissor,'token',tok,'chave_id',cid,'segredo',seg);
end $$;
revoke all on function pts_hml.gerar_credencial(text) from public, anon, authenticated;

create or replace function pts_hml.central_ciclo() returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare r record; n_imp int := 0; n_rea int := 0; n_falha int := 0; n_al int := 0; prazo int := coalesce((pts_hml.cfg('central_prazo_sessao_min'))::text::int, 20);
  v jsonb := coalesce(pts_hml.cfg('vigia_universal_min'), '{}'::jsonb);
begin
  for r in select * from pts_hml.acionamentos_central where resultado = 'pendente' and em < now() - interval '2 minutes' loop
    update pts_hml.acionamentos_central set resultado = 'falhou', resposta = 'sem resultado registrado em 2 min', concluido_em = now() where id = r.id;
    perform pts_hml._fase(r.ordem, r.agente, 'acionamento_falhou', 'sem resultado do acionamento em 2 min', null, 'central');
    n_falha := n_falha + 1;
  end loop;
  -- (4) retomada automática limitada a 1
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
  -- (3) vigia universal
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
  return jsonb_build_object('impedidas', n_imp, 'reacionar', n_rea, 'acionamentos_sem_resultado', n_falha, 'alertas', n_al);
end $$;

-- novas operações da porta única (o resto da v5.6 continua igual)
create or replace function public.pts_central_v57(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare n int; q jsonb := p->'ord'; r record; ok boolean := true; h text;
begin
  if op = 'agente_emitir_checar' then   -- (6) agente → agente: teto diário do emissor e sem pingue-pongue
    -- a ordem é assinada pelo AGENTE (id = emissor da ordem) e chega pelo emissor de registro DONO do canal dele (C-04)
    if not exists (select 1 from pts_hml.canais where agente = q->>'emissor' and emissor = p->>'emissor_registro') then
      return jsonb_build_object('status',403,'erro','a ordem precisa ser assinada pelo próprio agente deste emissor'); end if;
    if q->>'para' = q->>'emissor' then return jsonb_build_object('status',409,'erro','ordem para si mesmo'); end if;
    select count(*) into n from pts_hml.ordens where origem = 'agente' and emissor_ord = q->>'emissor' and criada_em > now() - interval '1 day';
    if n >= coalesce((p->>'max_dia')::int, 6) then return jsonb_build_object('status',429,'erro','teto diário de ordens deste agente atingido'); end if;
    if exists (select 1 from pts_hml.ordens where origem = 'agente' and emissor_ord = q->>'para' and para = q->>'emissor'
                 and estado in ('pendente','acionada','recebida','em_execucao') and criada_em > now() - interval '2 hours') then
      return jsonb_build_object('status',409,'erro','sem cadeia: o destino tem ordem aberta para você; responda pela fase/nota, não por nova ordem'); end if;
    return jsonb_build_object('status',200);
  elsif op = 'reacionar_lista' then
    return coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'ordem_id',o.ordem_id,'ord',o.ord,'assinatura',o.assinatura)) from pts_hml.ordens o where o.reacionar and o.estado = 'pendente'), '[]'::jsonb);
  elsif op = 'reacionado' then
    update pts_hml.ordens set reacionar = false where id = (p->>'id')::bigint; return jsonb_build_object('status',200);
  elsif op = 'conferir_fases' then   -- (5) recalcula a cadeia de uma ordem
    h := null;
    for r in select * from pts_hml.ordem_atividade where ordem = (select id from pts_hml.ordens where ordem_id = p->>'codigo') order by id loop
      if r.hash is null then continue; end if;
      if coalesce(r.hash_anterior, '') <> coalesce(h, '') or r.hash <> encode(extensions.digest(coalesce(r.hash_anterior, 'PTS-FASE/1') || '|' || r.ordem || '|' || r.agente || '|' || r.fase || '|' ||
          coalesce(r.detalhe, '') || '|' || coalesce(r.sessao, '') || '|' || r.por || '|' || to_char(r.em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'sha256'), 'hex') then ok := false; end if;
      h := r.hash;
    end loop;
    return jsonb_build_object('codigo', p->>'codigo', 'integra', ok, 'ultimo_hash', h);
  elsif op = 'alertas' then
    return coalesce((select jsonb_agg(jsonb_build_object('tipo',a.tipo,'agente',a.agente,'detalhe',a.detalhe,'em',a.em) order by a.id desc) from (select * from pts_hml.alertas order by id desc limit 50) a), '[]'::jsonb);
  elsif op = 'credencial_gerar' then
    return pts_hml.gerar_credencial(p->>'emissor');
  elsif op = 'credencial_registrar' then   -- guarda a CIFRA (só o agente abre) junto da ordem
    perform pts_hml._fase((select id from pts_hml.ordens where ordem_id = p->>'codigo'), p->>'para', 'conclusao',
      'credencial do ' || (p->>'emissor') || ' (' || (p->>'chave_id') || ') entregue CIFRADA para a chave do agente: ' || (p->>'cifra'), null, 'central');
    return jsonb_build_object('status',201);
  end if;
  return jsonb_build_object('status',400,'erro','operação desconhecida');
end $$;
revoke all on function public.pts_central_v57(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_central_v57(text, jsonb) to service_role;


-- pts_central da v5.6 com a origem 'agente' e a ordem de credencial (que não aciona ninguém)
create or replace function public.pts_central(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare o pts_hml.ordens; ref pts_hml.ordens; c pts_hml.canais; n_dia int; ult timestamptz; ac bigint; q jsonb := p->'ord';
begin
  if op = 'emitir' then
    -- só entra ordem ORD/1 com assinatura CONFERIDA pela função (o agente confere de novo antes de agir)
    if coalesce(p->>'conferida','') <> 'true' or q is null or p->'assinatura' is null then return jsonb_build_object('status',403,'erro','ordem sem assinatura conferida não entra na central'); end if;
    if not pts_hml._origem_ok(coalesce(p->>'origem','')) then return jsonb_build_object('status',403,'erro','origem não autorizada'); end if;
    if exists (select 1 from pts_hml.ordens where ordem_id = q->>'ordem_id') then return jsonb_build_object('status',409,'erro','ordem já registrada'); end if;
    if q->>'classe' in ('reabrir','cancelar') then
      select * into ref from pts_hml.ordens where ordem_id = q->>'referencia';
      if ref.id is null then return jsonb_build_object('status',404,'erro','ordem referida inexistente'); end if;
      if q->>'emissor' <> 'renato.couto' and coalesce(ref.emissor_ord,'') <> q->>'emissor' then return jsonb_build_object('status',403,'erro','só o Renato mexe em ordem de outro emissor'); end if;
      if q->>'classe' = 'reabrir' and ref.estado <> 'impedida' then return jsonb_build_object('status',409,'erro','reabrir só ordem impedida (está ' || ref.estado || ')'); end if;
      if q->>'classe' = 'cancelar' and ref.estado in ('concluida','cancelada','recusada') then return jsonb_build_object('status',409,'erro','ordem já encerrada (' || ref.estado || ')'); end if;
      insert into pts_hml.ordens (ordem_id, codigo, para, tarefa, tipo, texto, prioridade, origem, humano, cliente_oauth, selo, ord, assinatura, emissor_ord, classe, referencia, expira_em, estado)
        values (q->>'ordem_id', q->>'ordem_id', ref.para, ref.tarefa, 'controle', q->>'texto', 'normal', p->>'origem', p->>'humano', p->>'cliente_oauth', '-', q, p->'assinatura',
                q->>'emissor', q->>'classe', q->>'referencia', (q->>'expira_em')::timestamptz, 'concluida') returning * into o;
      perform pts_hml._fase(ref.id, ref.para, case q->>'classe' when 'reabrir' then 'retomada' else 'cancelada' end,
        left(q->>'texto', 1500) || ' (ordem ' || o.ordem_id || ', por ' || (q->>'emissor') || ')', null, q->>'emissor');
      return jsonb_build_object('status',201,'codigo',o.ordem_id,'referida',ref.ordem_id,'acionar', q->>'classe' = 'reabrir', 'id_referida', ref.id);
    end if;
    if not exists (select 1 from pts_hml.agentes where id = q->>'para') then return jsonb_build_object('status',422,'erro','agente destino inexistente'); end if;
    if not exists (select 1 from pts_hml.tarefas where id = q->>'tarefa') then return jsonb_build_object('status',422,'erro','tarefa inexistente'); end if;
    insert into pts_hml.ordens (ordem_id, codigo, para, tarefa, tipo, texto, prioridade, origem, humano, cliente_oauth, selo, ord, assinatura, emissor_ord, classe, expira_em)
      values (q->>'ordem_id', q->>'ordem_id', q->>'para', q->>'tarefa', coalesce(q->>'tipo','executar'), q->>'texto', coalesce(p->>'prioridade','normal'),
              p->>'origem', p->>'humano', p->>'cliente_oauth', '-', q, p->'assinatura', q->>'emissor', q->>'classe', (q->>'expira_em')::timestamptz) returning * into o;
    update pts_hml.ordens set selo = pts_hml._selo_ordem(o) where id = o.id;
    perform pts_hml._fase(o.id, o.para, 'emitida', 'assinada por ' || o.emissor_ord || case o.origem when 'joana_mcp' then ' (MCP)' when 'agente' then ' (agente, ponte)' else ' (painel, passkey)' end, null, o.emissor_ord);
    return jsonb_build_object('status',201,'codigo',o.ordem_id,'id',o.id,'acionar', o.classe is distinct from 'credencial');
  elsif op = 'acionar_checar' then   -- a cancela; o /fire quem faz é a função
    select * into o from pts_hml.ordens where id = (p->>'id')::bigint;
    select * into c from pts_hml.canais where agente = o.para;
    if c.agente is null or not c.ativo or c.tipo = 'consulta' then return jsonb_build_object('acionar', false, 'motivo', 'canal desligado ou de consulta'); end if;
    select count(*), max(em) into n_dia, ult from pts_hml.acionamentos_central where agente = o.para and em > now() - interval '1 day';
    if n_dia >= c.limite_dia then perform pts_hml._fase(o.id, o.para, 'acionamento_falhou', 'teto diário de acionamentos (' || c.limite_dia || ')', null, 'central'); return jsonb_build_object('acionar', false, 'motivo', 'teto diário'); end if;
    if ult is not null and ult > now() - make_interval(mins => c.intervalo_min) then return jsonb_build_object('acionar', false, 'motivo', 'intervalo mínimo'); end if;
    insert into pts_hml.acionamentos_central (ordem, agente) values (o.id, o.para) returning id into ac;
    perform pts_hml._fase(o.id, o.para, 'acionamento', 'canal ' || c.tipo || ' chamado pela função (acionamento ' || ac || ')', null, 'central');
    return jsonb_build_object('acionar', true, 'acionamento', ac, 'agente', o.para, 'tipo', c.tipo, 'codigo', o.ordem_id);
  elsif op = 'acionamento_resultado' then
    update pts_hml.acionamentos_central set status_http = (p->>'status_http')::int, resposta = left(p->>'resposta', 300), concluido_em = now(),
      resultado = case when (p->>'status_http')::int between 200 and 299 then 'aceito' else 'falhou' end where id = (p->>'acionamento')::bigint and resultado = 'pendente' returning ordem into ac;
    if ac is not null and not ((p->>'status_http')::int between 200 and 299) then
      perform pts_hml._fase(ac, (select para from pts_hml.ordens where id = ac), 'acionamento_falhou', 'canal respondeu ' || coalesce(p->>'status_http','erro') || ': ' || left(coalesce(p->>'resposta',''), 160), null, 'central');
    end if;
    return jsonb_build_object('status',200);
  elsif op = 'ordem_ref' then
    return coalesce((select jsonb_build_object('ordem_id',ordem_id,'para',para,'tarefa',tarefa,'estado',estado,'emissor_ord',emissor_ord) from pts_hml.ordens where ordem_id = p->>'ordem_id'), '{}'::jsonb);
  elsif op = 'minhas' then   -- C-04: só o emissor DONO do agente (canais.emissor)
    return jsonb_build_object('ordens', coalesce((select jsonb_agg(jsonb_build_object('codigo',oo.ordem_id,'ord',oo.ord,'assinatura',oo.assinatura,'tarefa',oo.tarefa,'tipo',oo.tipo,
      'prioridade',oo.prioridade,'origem',oo.origem,'estado',oo.estado,'criada_em',oo.criada_em) order by oo.id)
      from pts_hml.ordens oo join pts_hml.canais cc on cc.agente = oo.para and cc.emissor = p->>'emissor' join pts_hml.emissores e on e.id = cc.emissor and e.ativo
      where oo.ord is not null and oo.tipo <> 'controle' and oo.estado in ('pendente','acionada','recebida','em_execucao')), '[]'::jsonb),
      'aviso', 'confira cada ordem com custodia/ordens-core.mjs (chaves do GitHub) antes de agir; o banco não é prova');
  elsif op = 'fase' then
    select o2.* into o from pts_hml.ordens o2 join pts_hml.canais cc on cc.agente = o2.para and cc.emissor = p->>'emissor' join pts_hml.emissores e on e.id = cc.emissor and e.ativo
     where o2.ordem_id = p->>'codigo' and o2.tipo <> 'controle';
    if o.id is null then return jsonb_build_object('status',404,'erro','ordem inexistente ou de outro agente'); end if;
    if coalesce(p->>'fase','') not in ('recebida','sessao_iniciada','execucao','impedimento','conclusao') then return jsonb_build_object('status',422,'erro','fase inválida'); end if;
    if o.estado in ('concluida','cancelada','recusada') then return jsonb_build_object('status',409,'erro','ordem já encerrada (' || o.estado || ')'); end if;
    if p->>'fase' in ('impedimento','conclusao') and coalesce(p->>'detalhe','') = '' then return jsonb_build_object('status',422,'erro','impedimento e conclusão precisam de detalhe'); end if;
    perform pts_hml._fase(o.id, o.para, p->>'fase', p->>'detalhe', p->>'sessao', p->>'emissor');
    return jsonb_build_object('status',201,'codigo',o.ordem_id);
  elsif op = 'autorizacao_registrar' then
    insert into pts_hml.delegacao_autorizacoes (humano, conteudo_sha256, autorizacao) values (p->>'humano', p->>'conteudo_sha256', p->'autorizacao');
    return jsonb_build_object('status',201);
  elsif op in ('retomar','cancelar') then
    return jsonb_build_object('status',410,'erro','retomar e cancelar agora são ordens assinadas (classes reabrir e cancelar)');
  elsif op = 'painel' then
    return jsonb_build_object(
      'ordens', coalesce((select jsonb_agg(x order by x.id desc) from (select oo.id, oo.ordem_id codigo, oo.para, oo.tarefa, oo.tipo, oo.classe, oo.referencia, oo.emissor_ord, left(oo.texto, 300) texto, oo.prioridade, oo.origem, oo.estado, oo.criada_em, oo.atualizada_em, oo.expira_em,
          (select jsonb_agg(jsonb_build_object('fase',a.fase,'detalhe',a.detalhe,'sessao',a.sessao,'por',a.por,'em',a.em) order by a.id) from pts_hml.ordem_atividade a where a.ordem = oo.id) atividade
        from pts_hml.ordens oo where oo.criada_em > now() - make_interval(days => coalesce((p->>'dias')::int, 7)) order by oo.id desc limit 200) x), '[]'::jsonb),
      'canais', coalesce((select jsonb_agg(jsonb_build_object('agente',cc.agente,'tipo',cc.tipo,'emissor',cc.emissor,'ativo',cc.ativo,'limite_dia',cc.limite_dia,'intervalo_min',cc.intervalo_min,
          'acionamentos_24h', (select count(*) from pts_hml.acionamentos_central a where a.agente = cc.agente and a.em > now() - interval '1 day'))) from pts_hml.canais cc), '[]'::jsonb));
  end if;
  return jsonb_build_object('status',400,'erro','operação desconhecida');
end $$;
revoke all on function public.pts_central(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_central(text, jsonb) to service_role;

-- o ciclo da FUNÇÃO (reacionamento automático e pendentes): o banco só chama a rota; quem confere a assinatura e faz o /fire é a função
select cron.unschedule(jobid) from cron.job where jobname = 'pts-hml-central-funcao';
select cron.schedule('pts-hml-central-funcao', '1-59/2 * * * *', $c$select net.http_post(url := 'https://lxotkjkthjviuectamtl.supabase.co/functions/v1/pts-hml/pts/v1/central/ciclo', body := '{}'::jsonb, headers := '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds := 30000)$c$);

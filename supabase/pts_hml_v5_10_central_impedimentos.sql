-- PTS registro v5.10 (OD 016 · plano do D3, liderança técnica temporária, nota 77):
-- C1 reacionamento recusado (teto, intervalo, janela) vira IMPEDIMENTO registrado na ordem + nota à Joana, nunca pendência silenciosa (J-02/J-08);
-- C2 a retomada automática (1 por ordem) é isenta do intervalo mínimo e continua contando no teto (J-08);
-- C3 a central não aciona ordem com menos de 25 min de validade (registra impedimento "validade insuficiente").
-- Na janela aberta, recusa de teto/intervalo/validade também vira impedimento para ordem nova (não fica parada sem registro).
-- Só homologação. Não liga canal nenhum, não muda permissão. Volta: reaplicar pts_hml_v5_9_janela_correcoes.sql (pts_central) e drop da função nova.

insert into pts_hml.config (chave, valor) values ('central_validade_min_min', '25'::jsonb) on conflict (chave) do nothing;

-- registra o impedimento na ordem (fase com hash na cadeia), um alerta para o painel e uma nota na tarefa, que a Joana lê em "novidades"
create or replace function pts_hml._central_impedir(o pts_hml.ordens, p_motivo text, p_detalhe text) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare t pts_hml.tarefas; nota boolean := false;
begin
  perform pts_hml._fase(o.id, o.para, 'impedimento', 'central: ' || p_detalhe, null, 'central');
  update pts_hml.ordens set reacionar = false where id = o.id;
  insert into pts_hml.alertas (chave, tipo, agente, ordem, detalhe) values ('impedida:' || o.id || ':' || p_motivo || ':' || o.reacionamentos, 'ordem_impedida', o.para, o.id,
    'ordem ' || o.ordem_id || ' impedida pela central (' || p_motivo || '): ' || p_detalhe) on conflict (chave) do nothing;
  begin   -- a nota não pode derrubar a central: se o registro recusar, o impedimento e o alerta já ficaram gravados
    select * into t from pts_hml.tarefas where id = o.tarefa;
    if t.id is not null then
      perform pts_hml.registrar_evento('solutions-estudio', t.id, t.seq + 1, 'orquestrador', now(), jsonb_build_object('tipo','nota','texto',
        'Central → Joana: a ordem ' || o.ordem_id || ' para ' || o.para || ' foi IMPEDIDA (' || p_motivo || '): ' || p_detalhe ||
        '. Não houve acionamento. Para tentar de novo: nova ordem assinada dentro de uma janela aberta.'), null);
      nota := true;
    end if;
  exception when others then nota := false;
  end;
  return jsonb_build_object('acionar', false, 'motivo', p_motivo, 'impedida', true, 'nota_joana', nota);
end $$;
revoke all on function pts_hml._central_impedir(pts_hml.ordens, text, text) from public, anon, authenticated;

create or replace function public.pts_central(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare o pts_hml.ordens; ref pts_hml.ordens; c pts_hml.canais; n_dia int; ult timestamptz; ini timestamptz; ac bigint; reac boolean; q jsonb := p->'ord';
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
    reac := coalesce(p->>'reacionamento','') = 'true';                 -- chamado pelo ciclo (fila de reacionamento ou retomada)
    -- J-04: canal só aciona com JANELA aberta que liste o agente; J-03: teto contado desde o início da janela
    select jn.inicio into ini from pts_hml.janelas jn where jn.encerrada_em is null and jn.fim > now() and jn.agentes ? o.para;
    if ini is null or c.agente is null or not c.ativo or c.tipo = 'consulta' then
      -- sem janela: a ordem nova espera a janela (J-01 a põe na fila); reacionamento recusado NÃO fica silencioso (C1)
      if reac then return pts_hml._central_impedir(o, 'janela', 'sem janela aberta para o agente'); end if;
      return jsonb_build_object('acionar', false, 'motivo', case when ini is null then 'sem janela aberta para o agente' else 'canal desligado ou de consulta' end);
    end if;
    -- C3: não aciona ordem que vence antes de a sessão poder concluir
    if o.expira_em is not null and o.expira_em < now() + make_interval(mins => coalesce((pts_hml.cfg('central_validade_min_min'))::text::int, 25)) then
      return pts_hml._central_impedir(o, 'validade', 'validade insuficiente: a ordem vence às ' || to_char(o.expira_em at time zone 'UTC', 'HH24:MI"Z"') ||
        ', menos de ' || coalesce((pts_hml.cfg('central_validade_min_min'))::text::int, 25) || ' min; peça nova ordem com validade até o fim da janela');
    end if;
    select count(*), max(em) into n_dia, ult from pts_hml.acionamentos_central where agente = o.para and em >= ini;
    if n_dia >= c.limite_dia then return pts_hml._central_impedir(o, 'teto', 'teto da janela atingido (' || c.limite_dia || ' acionamentos)'); end if;
    -- C2: a retomada automática (1 por ordem) é isenta do intervalo mínimo; continua contando no teto
    if ult is not null and ult > now() - make_interval(mins => c.intervalo_min) and not (reac and o.reacionamentos >= 1) then
      return pts_hml._central_impedir(o, 'intervalo', 'intervalo mínimo do canal (' || c.intervalo_min || ' min) desde o último acionamento');
    end if;
    insert into pts_hml.acionamentos_central (ordem, agente) values (o.id, o.para) returning id into ac;
    perform pts_hml._fase(o.id, o.para, 'acionamento', 'canal ' || c.tipo || ' chamado pela função (acionamento ' || ac || case when reac and o.reacionamentos >= 1 then ', retomada' else '' end || ')', null, 'central');
    return jsonb_build_object('acionar', true, 'acionamento', ac, 'agente', o.para, 'tipo', c.tipo, 'codigo', o.ordem_id);
  elsif op = 'impedir_reacionamento' then   -- C1: a função recusou o reacionamento (assinatura não confere, vencida, custódia indisponível)
    select * into o from pts_hml.ordens where id = (p->>'id')::bigint;
    if o.id is null then return jsonb_build_object('status',404); end if;
    return pts_hml._central_impedir(o, 'assinatura', 'reacionamento recusado pela função: ' || left(coalesce(p->>'detalhe','sem detalhe'), 300));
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

-- reacionamento pela fila: a função passa "reacionamento": true (ciclo da central)

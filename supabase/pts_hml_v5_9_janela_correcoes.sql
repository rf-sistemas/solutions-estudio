-- PTS registro v5.9 (OD 016 · auditoria D3 da v5.7/v5.8, nota GWT7AE 41): J-01 ordens pendentes entram na fila quando a janela abre;
-- J-02 a janela não fecha com reacionamento pendente; J-03 teto contado desde o início da janela; J-04 canal só aciona com janela aberta.
-- Só homologação. Não liga nada.

create or replace function public.pts_central_janela(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare j pts_hml.janelas; a text; ant jsonb := '{}'::jsonb; r record; n int; feitas jsonb := '[]'::jsonb;
begin
  if op = 'abrir' then   -- a função já conferiu a assinatura (passkey do Renato) e leu os agentes/tetos do texto assinado
    if exists (select 1 from pts_hml.janelas where encerrada_em is null) then return jsonb_build_object('status',409,'erro','já há uma janela aberta; encerre antes'); end if;
    if (p->>'fim')::timestamptz <= now() then return jsonb_build_object('status',409,'erro','fim da janela já passou'); end if;
    for a in select jsonb_object_keys(p->'agentes') loop
      select * into r from pts_hml.canais where agente = a;
      if r.agente is null then return jsonb_build_object('status',422,'erro','canal inexistente: ' || a); end if;
      if r.tipo <> 'claude_code_api' then return jsonb_build_object('status',422,'erro','canal ' || a || ' não é rotina por API'); end if;
      ant := ant || jsonb_build_object(a, jsonb_build_object('ativo', r.ativo, 'limite_dia', r.limite_dia));
    end loop;
    insert into pts_hml.janelas (ordem_id, ord, assinatura, humano, agentes, anterior, fim)
      values (p->'ord'->>'ordem_id', p->'ord', p->'assinatura', p->>'humano', p->'agentes', ant, (p->>'fim')::timestamptz) returning * into j;
    for a in select jsonb_object_keys(j.agentes) loop
      update pts_hml.canais set ativo = true, limite_dia = (j.agentes->>a)::int where agente = a;
      -- J-01: ordens já pendentes (assinadas, não vencidas) do agente entram na fila de acionamento; a função reconfere a assinatura antes do /fire
      update pts_hml.ordens set reacionar = true where para = a and estado = 'pendente' and tipo <> 'controle' and ord is not null and coalesce(expira_em, now() + interval '1 day') > now();
    end loop;
    return jsonb_build_object('status',201,'janela',j.ordem_id,'agentes',j.agentes,'fim',j.fim);
  elsif op = 'encerrar' then
    select * into j from pts_hml.janelas where encerrada_em is null;
    if j.id is null then return jsonb_build_object('status',404,'erro','nenhuma janela aberta'); end if;
    return pts_hml.janela_fechar(j.id, coalesce(p->>'motivo','encerrada pelo Renato'));
  elsif op = 'ciclo' then   -- chamado pelo ciclo da central: fecha no fim ou quando o trabalho da janela terminou
    for j in select * from pts_hml.janelas where encerrada_em is null loop
      if j.fim <= now() then feitas := feitas || pts_hml.janela_fechar(j.id, 'fim do prazo assinado');
      else
        n := 0;
        for a in select jsonb_object_keys(j.agentes) loop
          if (select count(*) from pts_hml.acionamentos_central x where x.agente = a and x.em >= j.inicio) < (j.agentes->>a)::int
             or exists (select 1 from pts_hml.ordens o where o.para = a and (o.estado in ('acionada','recebida','em_execucao') or (o.estado = 'pendente' and o.reacionar))) then n := n + 1; end if;   -- J-02
        end loop;
        if n = 0 then feitas := feitas || pts_hml.janela_fechar(j.id, 'trabalho da janela concluído (teto atingido e nada em andamento)'); end if;
      end if;
    end loop;
    return jsonb_build_object('fechadas', feitas);
  elsif op = 'situacao' then
    return jsonb_build_object('aberta', (select jsonb_build_object('janela',ordem_id,'agentes',agentes,'inicio',inicio,'fim',fim) from pts_hml.janelas where encerrada_em is null),
      'ultimas', coalesce((select jsonb_agg(jsonb_build_object('janela',x.ordem_id,'agentes',x.agentes,'inicio',x.inicio,'fim',x.fim,'encerrada_em',x.encerrada_em,'motivo',x.motivo_fim) order by x.id desc)
                           from (select * from pts_hml.janelas order by id desc limit 5) x), '[]'::jsonb));
  end if;
  return jsonb_build_object('status',400,'erro','operação desconhecida');
end $$;
revoke all on function public.pts_central_janela(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_central_janela(text, jsonb) to service_role;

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
    -- J-04: canal só aciona com JANELA aberta que liste o agente (ligar por SQL fora de janela não basta); J-03: teto contado desde o início da janela
    select jn.inicio into ult from pts_hml.janelas jn where jn.encerrada_em is null and jn.fim > now() and jn.agentes ? o.para;
    if ult is null then return jsonb_build_object('acionar', false, 'motivo', 'sem janela aberta para o agente'); end if;
    select count(*), max(em) into n_dia, ult from pts_hml.acionamentos_central where agente = o.para and em >= ult;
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
revoke all on function public.pts_central(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_central(text, jsonb) to service_role;

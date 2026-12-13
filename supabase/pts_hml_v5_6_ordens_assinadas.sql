-- PTS registro v5.6 (OD 016 · correções C-01 a C-05 do parecer D3, GWT7AE ev. 34). Só homologação.
--  C-01 a ordem passa a ser ORD/1 ASSINADA pelo autor (Renato: passkey; Joana: Ed25519), conferida pela pts-hml/MCP com o núcleo
--       custodia/ordens-core.mjs e chaves FORA do banco (GitHub). O banco guarda a ordem e a assinatura para o AGENTE conferir de novo;
--       linha gravada direto no banco não tem assinatura válida e é recusada pelo agente.
--       O banco NÃO aciona mais ninguém: o /fire sai do cofre do banco e passa à função (segredo da função), que só aciona depois de
--       conferir a assinatura (fecha o equivalente ao R-02 na central).
--  C-02/C-03 retomar e cancelar viram ORDENS ASSINADAS (classes reabrir/cancelar com referência): só o Renato mexe em ordem de outro
--       emissor; reabrir só ordem impedida; cancelar só ordem aberta. Conferido na função e de novo aqui.
--  C-04 cada agente tem UM emissor dono (canais.emissor): só ele lê e registra as fases (a IAP automática não fala pelo D2).
--  C-05 papel do login no MCP (mcp_acessos.papel): só o login da Joana emite como Joana.

alter table pts_hml.ordens add column if not exists ordem_id text, add column if not exists ord jsonb, add column if not exists assinatura jsonb,
  add column if not exists emissor_ord text, add column if not exists classe text, add column if not exists referencia text, add column if not exists expira_em timestamptz;
create unique index if not exists ordens_ordem_id on pts_hml.ordens (ordem_id);
alter table pts_hml.ordens drop constraint if exists ordens_tipo_check;
alter table pts_hml.ordens add constraint ordens_tipo_check check (tipo in ('executar','revisar','auditar','informar','parar','credencial','controle'));

alter table pts_hml.canais add column if not exists emissor text references pts_hml.emissores(id);
update pts_hml.canais set emissor = case agente when 'dev1-claude' then 'dev1-claude' when 'desenvolvedor-2' then 'd2-hml' when 'desenvolvedor-3' then 'd3-hml' else emissor end where emissor is null;
-- o /fire não fica mais no cofre do banco (segredo da função CENTRAL_FIRE_URL_* / CENTRAL_FIRE_TOKEN_*)
update pts_hml.canais set vault_url = null, vault_token = null;

do $$ begin
  if to_regclass('public.mcp_acessos') is not null then
    alter table public.mcp_acessos add column if not exists papel text not null default 'renato';
    alter table public.mcp_acessos drop constraint if exists mcp_acessos_papel_check;
    alter table public.mcp_acessos add constraint mcp_acessos_papel_check check (papel in ('renato','joana'));
  end if; end $$;

-- autorizações da delegação pela passkey do Renato (histórico imutável; o D1 fixa no GitHub a última conferida)
create table if not exists pts_hml.delegacao_autorizacoes (id bigserial primary key, humano text not null, conteudo_sha256 text not null, autorizacao jsonb not null, em timestamptz not null default now());
alter table pts_hml.delegacao_autorizacoes enable row level security;
revoke all on pts_hml.delegacao_autorizacoes from public, anon, authenticated;
drop trigger if exists delegacao_autorizacoes_imutavel on pts_hml.delegacao_autorizacoes;
create trigger delegacao_autorizacoes_imutavel before update or delete on pts_hml.delegacao_autorizacoes for each row execute function pts_hml.ordem_atividade_imutavel();

-- o banco não dispara mais: a função faz o /fire. Aqui só a cancela (canal ligado, teto e intervalo) e o registro.
drop function if exists pts_hml.central_acionar(bigint);
create or replace function pts_hml.central_ciclo() returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare r record; n_imp int := 0; n_falha int := 0; prazo int := coalesce((pts_hml.cfg('central_prazo_sessao_min'))::text::int, 20);
begin
  for r in select * from pts_hml.acionamentos_central where resultado = 'pendente' and em < now() - interval '2 minutes' loop
    update pts_hml.acionamentos_central set resultado = 'falhou', resposta = 'sem resultado registrado em 2 min', concluido_em = now() where id = r.id;
    perform pts_hml._fase(r.ordem, r.agente, 'acionamento_falhou', 'sem resultado do acionamento em 2 min', null, 'central');
    n_falha := n_falha + 1;
  end loop;
  for r in select o.* from pts_hml.ordens o where o.estado = 'acionada' and o.atualizada_em < now() - make_interval(mins => prazo) loop
    perform pts_hml._fase(r.id, r.para, 'impedimento', 'acionada há mais de ' || prazo || ' min sem sessão do agente', null, 'central');
    n_imp := n_imp + 1;
  end loop;
  return jsonb_build_object('impedidas', n_imp, 'acionamentos_sem_resultado', n_falha);
end $$;

create or replace function public.pts_central(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare o pts_hml.ordens; ref pts_hml.ordens; c pts_hml.canais; n_dia int; ult timestamptz; ac bigint; q jsonb := p->'ord';
begin
  if op = 'emitir' then
    -- só entra ordem ORD/1 com assinatura CONFERIDA pela função (o agente confere de novo antes de agir)
    if coalesce(p->>'conferida','') <> 'true' or q is null or p->'assinatura' is null then return jsonb_build_object('status',403,'erro','ordem sem assinatura conferida não entra na central'); end if;
    if coalesce(p->>'origem','') not in ('painel','joana_mcp') then return jsonb_build_object('status',403,'erro','origem não autorizada'); end if;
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
    perform pts_hml._fase(o.id, o.para, 'emitida', 'assinada por ' || o.emissor_ord || case when o.origem = 'joana_mcp' then ' (MCP)' else ' (painel, passkey)' end, null, o.emissor_ord);
    return jsonb_build_object('status',201,'codigo',o.ordem_id,'id',o.id,'acionar',true);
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
-- a delegação agora vive no GitHub (custodia/chaves-ordens.json, autorizada pela passkey do Renato); a do banco fica só como histórico
update pts_hml.config set valor = valor || jsonb_build_object('obsoleta', 'substituída por custodia/chaves-ordens.json (OD 016, C-01/C-02)') where chave = 'delegacao_joana';

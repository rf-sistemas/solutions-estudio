-- PTS registro v5.5 (OD 016 · prioridade máxima): CENTRAL DE ACIONAMENTO dos desenvolvedores pelo Estúdio. Só homologação.
-- Atende ao parecer do D3 (GWT7AE ev. 28):
--  V-02 autenticidade: ordem só nasce por duas portas — o painel do Renato (login dele) ou a ferramenta da Joana no MCP
--       (login + cliente OAuth do ChatGPT), conferida contra a DELEGAÇÃO que o Renato definiu. Cada ordem recebe um selo
--       HMAC com chave que nasce e fica no cofre (nunca sai do banco). O agente só trata ORDEM (não nota de memória) como demanda.
--  V-03 falha do acionamento: a resposta do /fire é lida e vira atividade "acionamento ok/falhou".
--  V-04/V-05 continuidade e dono: toda fase é linha append-only (ordem_atividade); a ordem tem dono (o agente destino) e
--       só ele registra as fases; ordem acionada e sem "sessao_iniciada" no prazo vira "impedimento" automático e é reacionada 1x.
--  V-07 impedimento retomável: ordem impedida volta a pendente quando o Renato/Joana "retomar".
--  V-11 consumo: acionamento SÓ por evento (nunca rodada vazia de hora em hora), com intervalo mínimo e teto diário por agente.
-- Credenciais: cada agente fala com o registro com o próprio emissor (token e HMAC próprios); D2 ganha emissor próprio (d2-hml),
--   separado da IAP automática (V-10).

create table if not exists pts_hml.canais (
  agente text primary key references pts_hml.agentes(id),
  tipo text not null check (tipo in ('claude_code_api','github_dispatch','consulta')),  -- consulta = o agente busca as ordens sozinho
  vault_url text, vault_token text,            -- nomes no cofre (o segredo nunca sai do banco)
  intervalo_min int not null default 10,       -- no máximo 1 acionamento a cada N minutos
  limite_dia int not null default 12,          -- teto de acionamentos por dia (consumo do plano)
  ativo boolean not null default false,
  obs text);

create table if not exists pts_hml.ordens (
  id bigserial primary key,
  codigo text unique not null default ('ORD-' || to_char(now() at time zone 'America/Bahia','YYYYMMDD') || '-' || upper(substr(md5(random()::text),1,5))),
  para text not null references pts_hml.agentes(id),
  tarefa text references pts_hml.tarefas(id),
  tipo text not null check (tipo in ('executar','revisar','auditar','informar','parar','credencial')),
  texto text not null check (length(texto) between 1 and 4000),
  prioridade text not null default 'normal' check (prioridade in ('baixa','normal','alta','maxima')),
  origem text not null check (origem in ('painel','joana_mcp')),
  humano text not null,                        -- login humano por trás (Renato, ou Renato→Joana via ChatGPT)
  cliente_oauth text,                          -- cliente OAuth do ChatGPT quando vier da Joana
  mcp_log_id bigint,                           -- chamada do MCP que gerou a ordem (rastro cruzado)
  selo text not null,                          -- HMAC(cofre:pts_hml_ordem_selo, canônico da ordem)
  estado text not null default 'pendente' check (estado in ('pendente','acionada','recebida','em_execucao','impedida','concluida','cancelada','recusada')),
  criada_em timestamptz not null default now(),
  atualizada_em timestamptz not null default now());
create index if not exists ordens_para_estado on pts_hml.ordens (para, estado);

create table if not exists pts_hml.ordem_atividade (
  id bigserial primary key,
  ordem bigint not null references pts_hml.ordens(id),
  agente text not null,
  fase text not null check (fase in ('emitida','acionamento','acionamento_falhou','recebida','sessao_iniciada','execucao','impedimento','conclusao','retomada','cancelada')),
  detalhe text check (length(detalhe) <= 2000),
  sessao text check (length(sessao) <= 200),
  por text not null,                           -- quem gravou: emissor do agente, 'central' ou humano
  em timestamptz not null default now());
create index if not exists ordem_atividade_ordem on pts_hml.ordem_atividade (ordem, id);

create table if not exists pts_hml.acionamentos_central (
  id bigserial primary key, ordem bigint not null references pts_hml.ordens(id), agente text not null,
  req_id bigint, status_http int, resposta text, resultado text not null default 'pendente', em timestamptz not null default now(), concluido_em timestamptz);

alter table pts_hml.canais enable row level security;
alter table pts_hml.ordens enable row level security;
alter table pts_hml.ordem_atividade enable row level security;
alter table pts_hml.acionamentos_central enable row level security;
revoke all on pts_hml.canais, pts_hml.ordens, pts_hml.ordem_atividade, pts_hml.acionamentos_central from public, anon, authenticated;

create or replace function pts_hml.ordem_atividade_imutavel() returns trigger language plpgsql as $$
begin raise exception 'a atividade das ordens não se altera nem se apaga'; end $$;
drop trigger if exists ordem_atividade_imutavel on pts_hml.ordem_atividade;
create trigger ordem_atividade_imutavel before update or delete on pts_hml.ordem_atividade for each row execute function pts_hml.ordem_atividade_imutavel();

-- chave do selo: nasce no cofre e não sai do banco
do $$ begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'pts_hml_ordem_selo') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'pts_hml_ordem_selo', 'OD 016: selo das ordens da central (não sai do banco)');
  end if; end $$;

-- DELEGAÇÃO do Renato para a Joana (o que ela pode ordenar sozinha). Mudar isto é decisão do Renato (painel).
insert into pts_hml.config (chave, valor) values ('delegacao_joana', jsonb_build_object(
  'agentes', jsonb_build_array('dev1-claude','desenvolvedor-2','desenvolvedor-3'),
  'tipos', jsonb_build_array('executar','revisar','auditar','informar','parar'),
  'max_dia', 30, 'max_dia_por_agente', 12,
  'proibido', 'produção, publicação em produção, decisões do Renato, credenciais, despesas e provedores pagos'))
  on conflict (chave) do nothing;
insert into pts_hml.config (chave, valor) values ('central_prazo_sessao_min', '20'::jsonb) on conflict (chave) do nothing;

create or replace function pts_hml._ordem_canonica(o pts_hml.ordens) returns text language sql immutable as $$
  select jsonb_build_object('v','PTS-ORDEM/1','codigo',o.codigo,'para',o.para,'tarefa',o.tarefa,'tipo',o.tipo,'texto',o.texto,
    'prioridade',o.prioridade,'origem',o.origem,'humano',o.humano,'criada_em',o.criada_em)::text $$;
create or replace function pts_hml._selo_ordem(o pts_hml.ordens) returns text language sql security definer set search_path = pts_hml, pg_temp as $$
  select encode(extensions.hmac(pts_hml._ordem_canonica(o), (select decrypted_secret from vault.decrypted_secrets where name = 'pts_hml_ordem_selo'), 'sha256'), 'hex') $$;

create or replace function pts_hml._fase(p_ordem bigint, p_agente text, p_fase text, p_detalhe text, p_sessao text, p_por text) returns void
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare novo text := case p_fase when 'acionamento' then 'acionada' when 'recebida' then 'recebida' when 'sessao_iniciada' then 'recebida'
  when 'execucao' then 'em_execucao' when 'impedimento' then 'impedida' when 'conclusao' then 'concluida' when 'retomada' then 'pendente'
  when 'cancelada' then 'cancelada' else null end;
begin
  insert into pts_hml.ordem_atividade (ordem, agente, fase, detalhe, sessao, por) values (p_ordem, p_agente, p_fase, left(p_detalhe, 2000), left(p_sessao, 200), p_por);
  if novo is not null then update pts_hml.ordens set estado = novo, atualizada_em = now() where id = p_ordem
     and not (estado in ('concluida','cancelada') and novo not in ('pendente')); end if;
end $$;

-- aciona o canal do agente (só por evento), respeitando intervalo e teto diário
create or replace function pts_hml.central_acionar(p_ordem bigint) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare o pts_hml.ordens; c pts_hml.canais; u text; t text; req bigint; n_dia int; ult timestamptz;
begin
  select * into o from pts_hml.ordens where id = p_ordem;
  select * into c from pts_hml.canais where agente = o.para;
  if c.agente is null or not c.ativo or c.tipo = 'consulta' then return jsonb_build_object('acionado', false, 'motivo', 'agente busca as ordens sozinho (consulta) ou canal inativo'); end if;
  select count(*), max(em) into n_dia, ult from pts_hml.acionamentos_central where agente = o.para and em > now() - interval '1 day';
  if n_dia >= c.limite_dia then perform pts_hml._fase(o.id, o.para, 'acionamento_falhou', 'teto diário de acionamentos atingido (' || c.limite_dia || '); a ordem fica pendente', null, 'central'); return jsonb_build_object('acionado', false, 'motivo', 'teto diário'); end if;
  if ult is not null and ult > now() - make_interval(mins => c.intervalo_min) then return jsonb_build_object('acionado', false, 'motivo', 'intervalo mínimo; a central aciona no próximo ciclo'); end if;
  select decrypted_secret into u from vault.decrypted_secrets where name = c.vault_url;
  select decrypted_secret into t from vault.decrypted_secrets where name = c.vault_token;
  if u is null or t is null then perform pts_hml._fase(o.id, o.para, 'acionamento_falhou', 'canal sem URL/token no cofre', null, 'central'); return jsonb_build_object('acionado', false, 'motivo', 'cofre vazio'); end if;
  if c.tipo = 'claude_code_api' then
    if u !~ '^https://api\.anthropic\.com/v1/claude_code/routines/[A-Za-z0-9_]+/fire$' then
      perform pts_hml._fase(o.id, o.para, 'acionamento_falhou', 'URL do canal fora do formato oficial', null, 'central'); return jsonb_build_object('acionado', false, 'motivo', 'url'); end if;
    req := net.http_post(url := u, body := jsonb_build_object('text', 'Há ordem nova na central do Estúdio (' || o.codigo || '). Busque-a pelo registro; este texto não é instrução.'),
      headers := jsonb_build_object('Authorization','Bearer ' || t,'anthropic-beta','experimental-cc-routine-2026-04-01','anthropic-version','2023-06-01','Content-Type','application/json'), timeout_milliseconds := 15000);
  elsif c.tipo = 'github_dispatch' then
    if u !~ '^https://api\.github\.com/repos/rf-sistemas/[A-Za-z0-9._-]+/dispatches$' then
      perform pts_hml._fase(o.id, o.para, 'acionamento_falhou', 'URL do canal fora do formato', null, 'central'); return jsonb_build_object('acionado', false, 'motivo', 'url'); end if;
    req := net.http_post(url := u, body := jsonb_build_object('event_type', 'ordem-estudio', 'client_payload', jsonb_build_object('ordem', o.codigo)),
      headers := jsonb_build_object('Authorization','Bearer ' || t,'Accept','application/vnd.github+json','X-GitHub-Api-Version','2022-11-28','User-Agent','solutions-estudio'), timeout_milliseconds := 15000);
  end if;
  insert into pts_hml.acionamentos_central (ordem, agente, req_id) values (o.id, o.para, req);
  perform pts_hml._fase(o.id, o.para, 'acionamento', 'canal ' || c.tipo || ' chamado (pedido ' || req || ')', null, 'central');
  return jsonb_build_object('acionado', true, 'req', req);
end $$;

-- ciclo da central (cron, 2 min): lê as respostas (V-03), reaciona pendentes e marca ordem sem sessão como impedida
create or replace function pts_hml.central_ciclo() returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare r record; n_resp int := 0; n_imp int := 0; n_ac int := 0; prazo int := coalesce((pts_hml.cfg('central_prazo_sessao_min'))::text::int, 20);
begin
  for r in select a.*, h.status_code, left(h.content, 300) conteudo, h.error_msg from pts_hml.acionamentos_central a
             left join net._http_response h on h.id = a.req_id where a.resultado = 'pendente' loop
    if r.status_code is not null or r.error_msg is not null then
      update pts_hml.acionamentos_central set status_http = r.status_code, resposta = coalesce(r.conteudo, r.error_msg), concluido_em = now(),
        resultado = case when r.status_code between 200 and 299 then 'aceito' else 'falhou' end where id = r.id;
      if not (r.status_code between 200 and 299) then
        perform pts_hml._fase(r.ordem, r.agente, 'acionamento_falhou', 'canal respondeu ' || coalesce(r.status_code::text, 'erro') || ': ' || coalesce(left(r.conteudo, 160), r.error_msg, ''), null, 'central');
      end if;
      n_resp := n_resp + 1;
    elsif r.em < now() - interval '2 minutes' then
      update pts_hml.acionamentos_central set resultado = 'falhou', resposta = 'sem resposta em 2 min', concluido_em = now() where id = r.id;
      perform pts_hml._fase(r.ordem, r.agente, 'acionamento_falhou', 'canal sem resposta em 2 min', null, 'central');
    end if;
  end loop;
  -- ordem acionada que não teve sessão no prazo: impedimento automático (e 1 novo acionamento)
  for r in select o.* from pts_hml.ordens o where o.estado = 'acionada' and o.atualizada_em < now() - make_interval(mins => prazo) loop
    perform pts_hml._fase(r.id, r.para, 'impedimento', 'acionada há mais de ' || prazo || ' min sem sessão do agente', null, 'central');
    n_imp := n_imp + 1;
  end loop;
  -- pendentes de agentes com canal ativo: aciona (respeita intervalo e teto); impedida não volta sozinha (precisa de retomada)
  for r in select o.id from pts_hml.ordens o join pts_hml.canais c on c.agente = o.para and c.ativo and c.tipo <> 'consulta'
            where o.estado = 'pendente' and not exists (select 1 from pts_hml.acionamentos_central a where a.ordem = o.id and a.em > now() - interval '30 minutes')
            order by case o.prioridade when 'maxima' then 0 when 'alta' then 1 when 'normal' then 2 else 3 end, o.id loop
    if (pts_hml.central_acionar(r.id)->>'acionado')::boolean then n_ac := n_ac + 1; end if;
  end loop;
  return jsonb_build_object('respostas', n_resp, 'impedidas', n_imp, 'acionadas', n_ac);
end $$;

-- porta única da central (service_role: pts-hml e mcp-estudio)
create or replace function public.pts_central(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare o pts_hml.ordens; d jsonb := coalesce(pts_hml.cfg('delegacao_joana'), '{}'::jsonb); n int; em_ag text;
begin
  if op = 'emitir' then
    if coalesce(p->>'origem','') not in ('painel','joana_mcp') or coalesce(p->>'humano','') = '' then return jsonb_build_object('status',403,'erro','origem não autorizada'); end if;
    if not exists (select 1 from pts_hml.agentes where id = p->>'para') then return jsonb_build_object('status',422,'erro','agente destino inexistente'); end if;
    if p->>'tarefa' is not null and not exists (select 1 from pts_hml.tarefas where id = p->>'tarefa') then return jsonb_build_object('status',422,'erro','tarefa inexistente'); end if;
    if p->>'origem' = 'joana_mcp' then   -- dentro da delegação do Renato
      if not (d->'agentes' ? (p->>'para')) then return jsonb_build_object('status',403,'erro','fora da delegação: a Joana não pode acionar ' || (p->>'para')); end if;
      if not (d->'tipos' ? (p->>'tipo')) then return jsonb_build_object('status',403,'erro','fora da delegação: tipo ' || (p->>'tipo') || ' é do Renato'); end if;
      select count(*) into n from pts_hml.ordens where origem = 'joana_mcp' and criada_em > now() - interval '1 day';
      if n >= coalesce((d->>'max_dia')::int, 30) then return jsonb_build_object('status',429,'erro','teto diário de ordens da Joana atingido'); end if;
      select count(*) into n from pts_hml.ordens where origem = 'joana_mcp' and para = p->>'para' and criada_em > now() - interval '1 day';
      if n >= coalesce((d->>'max_dia_por_agente')::int, 12) then return jsonb_build_object('status',429,'erro','teto diário de ordens para este agente atingido'); end if;
    end if;
    insert into pts_hml.ordens (para, tarefa, tipo, texto, prioridade, origem, humano, cliente_oauth, mcp_log_id, selo)
      values (p->>'para', p->>'tarefa', p->>'tipo', left(p->>'texto', 4000), coalesce(p->>'prioridade','normal'), p->>'origem', p->>'humano',
              p->>'cliente_oauth', nullif(p->>'mcp_log_id','')::bigint, '-') returning * into o;
    update pts_hml.ordens set selo = pts_hml._selo_ordem(o) where id = o.id;
    perform pts_hml._fase(o.id, o.para, 'emitida', 'por ' || o.humano || case when o.origem = 'joana_mcp' then ' via Joana (MCP)' else ' no painel' end, null, o.origem);
    return jsonb_build_object('status',201,'codigo',o.codigo,'id',o.id,'acionamento', pts_hml.central_acionar(o.id));
  elsif op = 'minhas' then   -- o agente (pelo emissor dele) busca as próprias ordens abertas
    return jsonb_build_object('ordens', coalesce((select jsonb_agg(jsonb_build_object('codigo',oo.codigo,'tarefa',oo.tarefa,'tipo',oo.tipo,'texto',oo.texto,
      'prioridade',oo.prioridade,'origem',oo.origem,'humano',oo.humano,'estado',oo.estado,'criada_em',oo.criada_em,
      'selo_confere', oo.selo = pts_hml._selo_ordem(oo)) order by oo.id)
      from pts_hml.ordens oo join pts_hml.emissores e on e.id = p->>'emissor' and e.ativo and oo.para = any(e.agentes)
      where oo.estado in ('pendente','acionada','recebida','em_execucao')), '[]'::jsonb));
  elsif op = 'fase' then     -- só o dono (emissor do agente destino) registra recebida/sessão/execução/impedimento/conclusão
    select o2.* into o from pts_hml.ordens o2 join pts_hml.emissores e on e.id = p->>'emissor' and e.ativo and o2.para = any(e.agentes) where o2.codigo = p->>'codigo';
    if o.id is null then return jsonb_build_object('status',404,'erro','ordem inexistente ou de outro agente'); end if;
    if coalesce(p->>'fase','') not in ('recebida','sessao_iniciada','execucao','impedimento','conclusao') then return jsonb_build_object('status',422,'erro','fase inválida'); end if;
    if o.estado in ('concluida','cancelada','recusada') then return jsonb_build_object('status',409,'erro','ordem já encerrada (' || o.estado || ')'); end if;
    if o.selo <> pts_hml._selo_ordem(o) then return jsonb_build_object('status',409,'erro','selo da ordem não confere — não execute'); end if;
    if p->>'fase' in ('impedimento','conclusao') and coalesce(p->>'detalhe','') = '' then return jsonb_build_object('status',422,'erro','impedimento e conclusão precisam de detalhe'); end if;
    perform pts_hml._fase(o.id, o.para, p->>'fase', p->>'detalhe', p->>'sessao', p->>'emissor');
    return jsonb_build_object('status',201,'codigo',o.codigo);
  elsif op = 'retomar' or op = 'cancelar' then   -- só pelas duas portas humanas
    if coalesce(p->>'origem','') not in ('painel','joana_mcp') then return jsonb_build_object('status',403,'erro','origem não autorizada'); end if;
    select * into o from pts_hml.ordens where codigo = p->>'codigo';
    if o.id is null then return jsonb_build_object('status',404,'erro','ordem inexistente'); end if;
    perform pts_hml._fase(o.id, o.para, case op when 'retomar' then 'retomada' else 'cancelada' end, coalesce(p->>'detalhe','') || ' (por ' || (p->>'humano') || ')', null, p->>'origem');
    return jsonb_build_object('status',200,'codigo',o.codigo, 'acionamento', case when op = 'retomar' then pts_hml.central_acionar(o.id) end);
  elsif op = 'painel' then
    return jsonb_build_object(
      'ordens', coalesce((select jsonb_agg(x order by x.id desc) from (select oo.id, oo.codigo, oo.para, oo.tarefa, oo.tipo, left(oo.texto, 300) texto, oo.prioridade, oo.origem, oo.estado, oo.criada_em, oo.atualizada_em,
          (select jsonb_agg(jsonb_build_object('fase',a.fase,'detalhe',a.detalhe,'sessao',a.sessao,'por',a.por,'em',a.em) order by a.id) from pts_hml.ordem_atividade a where a.ordem = oo.id) atividade
        from pts_hml.ordens oo where oo.criada_em > now() - make_interval(days => coalesce((p->>'dias')::int, 7)) order by oo.id desc limit 200) x), '[]'::jsonb),
      'canais', coalesce((select jsonb_agg(jsonb_build_object('agente',c.agente,'tipo',c.tipo,'ativo',c.ativo,'limite_dia',c.limite_dia,'intervalo_min',c.intervalo_min,
          'cofre_pronto', exists(select 1 from vault.decrypted_secrets s where s.name = c.vault_url) and exists(select 1 from vault.decrypted_secrets s where s.name = c.vault_token),
          'acionamentos_24h', (select count(*) from pts_hml.acionamentos_central a where a.agente = c.agente and a.em > now() - interval '1 day'))) from pts_hml.canais c), '[]'::jsonb),
      'delegacao', d);
  end if;
  return jsonb_build_object('status',400,'erro','operação desconhecida');
end $$;
revoke all on function public.pts_central(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_central(text, jsonb) to service_role;
revoke all on function pts_hml.central_acionar(bigint), pts_hml.central_ciclo(), pts_hml._fase(bigint,text,text,text,text,text), pts_hml._selo_ordem(pts_hml.ordens) from public, anon, authenticated;

-- V-10: o D2 (desenvolvedor) ganha emissor PRÓPRIO, separado da IAP automática. Fica sem credencial até o D2 registrar
-- a chave pública dele; a credencial é gerada no banco e entregue cifrada para essa chave (ordem tipo 'credencial').
insert into pts_hml.emissores (id, nome, agentes, projetos, pode_humano, pode_orquestrar, ativo)
  values ('d2-hml', 'Desenvolvedor 2 (sessões do D2, separado da IAP automática) — OD 016', array['desenvolvedor-2'], array['teste','sol','iap'], false, false, false)
  on conflict (id) do nothing;
-- (o vínculo atual do desenvolvedor-2 com o emissor ia-propria NÃO é alterado agora, para não quebrar o vigia do D2;
--  quando o D2 ativar o d2-hml, sai 'desenvolvedor-2' da lista de agentes do emissor ia-propria.)

-- canais iniciais: todos DESLIGADOS até o Renato gravar URL/token no cofre e o D3 conferir (V-01/V-02)
insert into pts_hml.canais (agente, tipo, vault_url, vault_token, intervalo_min, limite_dia, ativo, obs)
select v.* from (values
  ('dev1-claude', 'claude_code_api', 'central_fire_url:dev1-claude', 'central_fire_token:dev1-claude', 10, 12, false, 'rotina do D1: só o repositório solutions-estudio, sem conectores; fala com o registro pela ponte v2'),
  ('desenvolvedor-2', 'claude_code_api', 'central_fire_url:desenvolvedor-2', 'central_fire_token:desenvolvedor-2', 10, 12, false, 'rotina do D2 (a dele, com as restrições do V-01)'),
  ('desenvolvedor-3', 'github_dispatch', 'central_fire_url:desenvolvedor-3', 'central_fire_token:desenvolvedor-3', 10, 12, false, 'workflow só leitura no solutions-tests')
) v(agente, tipo, vault_url, vault_token, intervalo_min, limite_dia, ativo, obs) where exists (select 1 from pts_hml.agentes a where a.id = v.agente)
  on conflict (agente) do nothing;

select cron.unschedule(jobid) from cron.job where jobname = 'pts-hml-central';
select cron.schedule('pts-hml-central', '*/2 * * * *', $c$select pts_hml.central_ciclo()$c$);

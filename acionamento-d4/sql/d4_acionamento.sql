-- D4 · SOL20-BOTAO-01 (22/12/2026) — PROPOSTA, NÃO APLICADA. Acionamento automático dos desenvolvedores D4 a D8 pela Central.
-- Depende de: Central v5.10 + JANELA/2 (pts_hml_janela2_g1eb1t.sql) + autonomia-d4/sql/d4_fila_classificada.sql + d4_central_seguro.sql.
-- ADITIVO: tabelas, funções e gatilhos novos, todos com prefixo d4_ac_. Não redefine nenhuma função existente, não cadastra agente,
-- não cria credencial, não liga canal. Quem não está em d4_ac_perfis (D1, D2, D3) passa pelos gatilhos sem nenhuma mudança.
--
-- O que acrescenta à Central
--   disponibilidade  perfil por agente (tipos permitidos, dias e horário individuais, pausa), vindo do Registro do D7;
--   distribuição     emissão amarrada à demanda na mesma transação: uma demanda gera no máximo uma ordem, mesmo com queda no meio;
--   recebimento      a sessão TOMA a ordem (receber): só a primeira consegue; a segunda recebe 409;
--   acompanhamento   sinal de vida com progresso e ponto de retomada, que renova o prazo da sessão;
--   recuperação      prazo vencido → a MESMA ordem volta à fila (limite por perfil) e a sessão antiga perde o direito (geração);
--   conclusão        só a sessão vigente conclui, uma vez; repetir a mesma conclusão é inofensivo.
-- Execução única: d4_ac_execucoes tem a ordem como chave primária; os gatilhos valem para QUALQUER caminho (Edge, MCP, RPC direto).
-- Falha fechada: interruptor ausente, perfil ausente ou inativo, política inválida = não aciona.
-- Volta: sql/d4_acionamento_volta.sql
begin;

-- CD-A (parecer D3 778992e): com uma coordenação anterior ao R1-A instalada, D1 a D3 ficariam sem a conferência da credencial, e sem aviso.
do $$ begin
  if to_regprocedure('public.pts_d4_coordenacao(text,jsonb)') is not null
     and not coalesce((select prosrc like '%d4_ac_credencial(%' from pg_proc where oid = to_regprocedure('pts_hml.d4_co_bloqueio(text,text,text,boolean)')), false) then
    raise exception 'INCOMPATÍVEL: a coordenação instalada é anterior ao R1-A. Rode antes coordenacao-d4/sql/d4_coordenacao_volta.sql (guarda as assinaturas) e instale os dois arquivos deste mesmo commit; nada foi aplicado' using errcode = 'P0001'; end if;
end $$;

create table if not exists pts_hml.d4_ac_perfis (
  agente text primary key check (agente in ('desenvolvedor-4','desenvolvedor-5','desenvolvedor-6','desenvolvedor-7','desenvolvedor-8')),
  apelido text not null, papel text not null, tipos text[] not null default '{}',
  dias int[] not null default '{}', hora_ini time not null default '00:00', hora_fim time not null default '00:00', fuso text not null default 'America/Bahia',
  prazo_sinal_min int not null default 30 check (prazo_sinal_min between 5 and 120), max_retomadas int not null default 1 check (max_retomadas between 0 and 3),
  ativo boolean not null default false, pausado boolean not null default false, pausa_motivo text, registro_commit text not null, atualizado_em timestamptz not null default now(),
  check (dias <@ array[1,2,3,4,5,6,7]), check (tipos <@ array['executar','revisar','auditar','informar','parar']));

create table if not exists pts_hml.d4_ac_demandas (
  id text primary key, dados jsonb not null, codigo text unique, para text, criada_em timestamptz not null default now(), emitida_em timestamptz);

create table if not exists pts_hml.d4_ac_execucoes (
  ordem bigint primary key references pts_hml.ordens(id), agente text not null,
  estado text not null check (estado in ('aguardando','em_curso','concluida','impedida','cancelada')),
  geracao int not null default 0, sessao text, prazo_ate timestamptz, ultimo_sinal timestamptz, progresso text, ponto jsonb,
  retomadas int not null default 0, acionamentos int not null default 0, conclusao_sha256 text, aberta_em timestamptz not null default now(), encerrada_em timestamptz);
create unique index if not exists d4_ac_uma_por_agente on pts_hml.d4_ac_execucoes (agente) where estado = 'em_curso';   -- uma sessão por agente

create table if not exists pts_hml.d4_ac_eventos (
  id bigserial primary key, ordem bigint, agente text, tipo text not null, geracao int, sessao text, detalhe text, em timestamptz not null default clock_timestamp());
drop trigger if exists d4_ac_eventos_imutavel on pts_hml.d4_ac_eventos;
create trigger d4_ac_eventos_imutavel before update or delete on pts_hml.d4_ac_eventos for each row execute function pts_hml.ordem_atividade_imutavel();

create table if not exists pts_hml.d4_ac_vez (id int primary key check (id = 1), dono text, ate timestamptz);
create table if not exists pts_hml.d4_ac_estado (versao int primary key, texto text not null, em timestamptz not null default now());
insert into pts_hml.d4_ac_vez (id) values (1) on conflict do nothing;

do $$ declare t text; begin
  foreach t in array array['d4_ac_perfis','d4_ac_demandas','d4_ac_execucoes','d4_ac_eventos','d4_ac_vez','d4_ac_estado'] loop
    execute format('alter table pts_hml.%I enable row level security', t);
    execute format('revoke all on pts_hml.%I from public, anon, authenticated', t);
  end loop; end $$;

create or replace function pts_hml.d4_ac_evento(p_ordem bigint, p_agente text, p_tipo text, p_geracao int, p_sessao text, p_detalhe text) returns void
language sql security definer set search_path = pts_hml, pg_temp as $$
  insert into pts_hml.d4_ac_eventos (ordem, agente, tipo, geracao, sessao, detalhe) values (p_ordem, p_agente, p_tipo, p_geracao, left(p_sessao, 200), left(p_detalhe, 1000)) $$;

-- janela INDIVIDUAL: dias (1 = segunda) e horário no fuso do perfil; hora_ini = hora_fim → fechada; hora_fim < hora_ini → vira a meia-noite.
-- Devolve quando fecha (null = fechada agora). Fim exclusivo.
-- 00:00 a 24:00 = dia inteiro, sem parada na meia-noite: regra do D7 (82e2bf1, dia_inteiro.sql), letra por letra. Volta só dela: sql/dia_inteiro_volta.sql,
-- que confere a soma do corpo abaixo: mudar uma letra aqui exige refazer aquele arquivo.
create or replace function pts_hml.d4_ac_janela(p pts_hml.d4_ac_perfis, p_agora timestamptz) returns timestamptz
language plpgsql stable set search_path = pts_hml, pg_temp as $$
declare l timestamp := p_agora at time zone p.fuso; d date := l::date; h time := l::time; dia int := extract(isodow from l); ontem int := extract(isodow from l - interval '1 day'); n int := 1;
begin
  if p.hora_ini = time '00:00' and p.hora_fim = time '24:00' then   -- D7: dia inteiro. O fim só chega na meia-noite que antecede um dia não permitido
    if not dia = any(p.dias) then return null; end if;
    while n < 7 and extract(isodow from d + n)::int = any(p.dias) loop n := n + 1; end loop;
    return (d + n)::timestamp at time zone p.fuso;
  end if;
  if p.hora_ini = p.hora_fim then return null; end if;
  if p.hora_ini < p.hora_fim then
    return case when dia = any(p.dias) and h >= p.hora_ini and h < p.hora_fim then (d + p.hora_fim) at time zone p.fuso end;
  end if;
  if dia = any(p.dias) and h >= p.hora_ini then return ((d + 1) + p.hora_fim) at time zone p.fuso; end if;
  if ontem = any(p.dias) and h < p.hora_fim then return (d + p.hora_fim) at time zone p.fuso; end if;
  return null;
end $$;

create or replace function pts_hml.d4_ac_ligado() returns boolean language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select coalesce(pts_hml.cfg('d4_acionamento')->'ligado' = 'true'::jsonb, false) $$;

-- R1-A (parecer D3 85fc406): a credencial com que o agente responde vale agora? (null = vale) Mesma regra da porta da API (pts_api): sem data =
-- não vence. Quem não consegue responder não recebe ordem nem acionamento. É espera, nunca impedimento: renovada, a próxima rodada segue.
-- O D3 tem dois cadastros, canais.emissor e d3_direto.emissor (por onde sai o parecer): os dois têm de valer.
-- Só a situação sai daqui: nome do emissor, data e token ficam no banco. Volta só desta regra: sql/r1a_credencial_volta.sql
create or replace function pts_hml.d4_ac_credencial(p_agente text) returns text language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select 'credencial: emissor do ' || case p_agente when 'dev1-claude' then 'D1' else regexp_replace(p_agente, '^desenvolvedor-', 'D') end || ' ' || q.s || '. Espera a regularização pelo Renato e retoma sozinha'
    from (select case when e.id is null then 'ausente' when e.expira_em <= now() then 'vencido' when e.ativo then null else 'desligado' end s, z.k
            from (select 1 k, (select c.emissor from canais c where c.agente = p_agente) em
                  union all select 2, cfg('d3_direto')->>'emissor' where p_agente = 'desenvolvedor-3' and cfg('d3_direto') is not null) z left join emissores e on e.id = z.em) q
   where q.s is not null order by q.k limit 1 $$;

-- por que o agente NÃO pode agora (null = pode). p_novo = vai gastar um acionamento (confere saldo e folga da janela individual)
create or replace function pts_hml.d4_ac_bloqueio(p_agente text, p_tipo text, p_tarefa text, p_novo boolean) returns text
language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare f pts_hml.d4_ac_perfis; fecha timestamptz; s jsonb; j pts_hml.janelas; folga int := coalesce((pts_hml.cfg('central_validade_min_min'))::text::int, 25);
begin
  if not pts_hml.d4_ac_ligado() then return 'interruptor: acionamento automático desligado'; end if;
  select * into f from pts_hml.d4_ac_perfis where agente = p_agente;
  if f.agente is null then return 'perfil: agente sem perfil de acionamento'; end if;
  if not f.ativo then return 'registro: agente não está ativo e desbloqueado no Registro'; end if;
  if f.pausado then return 'pausa: ' || coalesce(f.pausa_motivo, 'sem motivo'); end if;
  if p_tipo is not null and not (p_tipo = any(f.tipos)) then return 'permissao: ordem do tipo ' || p_tipo || ' não permitida para ' || f.apelido; end if;
  if coalesce((pts_hml._central_politica(p_agente)->>'bloqueado')::boolean, true) then return 'politica: agente bloqueado ou sem política na Central'; end if;
  if p_novo and pts_hml.d4_ac_credencial(p_agente) is not null then return pts_hml.d4_ac_credencial(p_agente); end if;   -- R1-A. No recebimento quem confere é a porta da API
  fecha := pts_hml.d4_ac_janela(f, now());
  if fecha is null then return 'janela_individual: fora do horário de ' || f.apelido; end if;
  if p_novo and fecha < now() + make_interval(mins => folga) then return 'janela_individual: fecha em menos de ' || folga || ' min'; end if;
  select * into j from pts_hml.janelas where encerrada_em is null and fim > now() and agentes ? p_agente;
  if j.id is null then return 'janela_central: sem JANELA/2 aberta que liste o agente'; end if;
  if p_tarefa is not null and j.escopo is not null and not (j.escopo ? p_tarefa) then return 'escopo: tarefa fora do escopo assinado da janela'; end if;
  if p_novo then
    s := pts_hml._central_saldo(p_agente);
    if not coalesce((s->>'pode')::boolean, false) then return 'saldo: ' || coalesce(s->>'detalhe', 'sem saldo'); end if;
  end if;
  return null;
end $$;

-- 1ª trava: nenhum acionamento de D4–D8 entra fora das permissões, por caminho nenhum; e só ordem PENDENTE é acionada (nunca duas vezes)
create or replace function pts_hml.d4_ac_guarda_acionamento() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare o pts_hml.ordens; m text;
begin
  if new.agente not in ('desenvolvedor-4','desenvolvedor-5','desenvolvedor-6','desenvolvedor-7','desenvolvedor-8') then return new; end if;
  perform pg_advisory_xact_lock(hashtext('central-acionamento:' || new.agente));
  select * into o from pts_hml.ordens where id = new.ordem;
  if o.para is distinct from new.agente then raise exception 'central: acionamento recusado: a ordem é de outro agente' using errcode = 'P0001'; end if;
  if o.estado <> 'pendente' then raise exception 'central: acionamento de % recusado (execucao_unica): a ordem % está %', new.agente, o.ordem_id, o.estado using errcode = 'P0001'; end if;
  m := pts_hml.d4_ac_bloqueio(new.agente, o.tipo, o.tarefa, true);
  if m is not null then raise exception 'central: acionamento de % recusado (%)', new.agente, m using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists d4_ac_guarda_acionamento on pts_hml.acionamentos_central;
create trigger d4_ac_guarda_acionamento before insert on pts_hml.acionamentos_central for each row execute function pts_hml.d4_ac_guarda_acionamento();

create or replace function pts_hml.d4_ac_abrir_execucao() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
begin
  if not exists (select 1 from pts_hml.d4_ac_perfis where agente = new.agente) then return null; end if;
  insert into pts_hml.d4_ac_execucoes as e (ordem, agente, estado, acionamentos) values (new.ordem, new.agente, 'aguardando', 1)
    on conflict (ordem) do update set acionamentos = e.acionamentos + 1, sessao = null, prazo_ate = null, encerrada_em = null,
      retomadas = case when e.estado = 'impedida' then 0 else e.retomadas end, estado = 'aguardando';   -- impedida só volta por ordem assinada (reabrir)
  update pts_hml.ordens set reacionar = false where id = new.ordem and reacionar;   -- a retomada foi atendida: o ciclo da Edge não aciona de novo
  perform pts_hml.d4_ac_evento(new.ordem, new.agente, 'acionada', null, null, 'acionamento ' || new.id);
  return null;
end $$;
drop trigger if exists d4_ac_abrir_execucao on pts_hml.acionamentos_central;
create trigger d4_ac_abrir_execucao after insert on pts_hml.acionamentos_central for each row execute function pts_hml.d4_ac_abrir_execucao();

-- 2ª trava: fase de D4–D8 só entra se vier da sessão que detém a execução (fecha a rota antiga, que não confere a sessão)
create or replace function pts_hml.d4_ac_guarda_fase() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
begin
  if new.por = 'central' or new.fase not in ('recebida','sessao_iniciada','execucao','impedimento','conclusao') then return new; end if;
  if new.agente not in ('desenvolvedor-4','desenvolvedor-5','desenvolvedor-6','desenvolvedor-7','desenvolvedor-8') then return new; end if;
  if not exists (select 1 from pts_hml.d4_ac_execucoes e where e.ordem = new.ordem and e.estado = 'em_curso' and e.sessao = new.sessao) then
    raise exception 'central: fase % recusada: a sessão não detém a execução desta ordem (use pts_d4_acionamento)', new.fase using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists d4_ac_guarda_fase on pts_hml.ordem_atividade;
create trigger d4_ac_guarda_fase before insert on pts_hml.ordem_atividade for each row execute function pts_hml.d4_ac_guarda_fase();

create or replace function public.pts_d4_acionamento(op text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare o pts_hml.ordens; e pts_hml.d4_ac_execucoes; f pts_hml.d4_ac_perfis; d pts_hml.d4_ac_demandas; r jsonb; m text; ag text; q jsonb := p->'ord'; h text; n int; x record;
  voltaram int := 0; impedidas int := 0; canceladas int := 0;
begin
  -- ---------- disponibilidade ----------
  if op = 'disponibilidade' then
    return jsonb_build_object('lido_em', now(), 'ligado', pts_hml.d4_ac_ligado(), 'agentes', coalesce((select jsonb_object_agg(z.agente, z.v) from (
      select pf.agente, jsonb_build_object('apelido', pf.apelido, 'papel', pf.papel, 'tipos', pf.tipos, 'ativo', pf.ativo, 'pausado', pf.pausado, 'pausa_motivo', pf.pausa_motivo,
        'janela_individual', jsonb_build_object('dias', pf.dias, 'de', to_char(pf.hora_ini,'HH24:MI'), 'ate', to_char(pf.hora_fim,'HH24:MI'), 'fuso', pf.fuso, 'fecha_em', pts_hml.d4_ac_janela(pf, now())),
        'bloqueio', b.m, 'em_curso', (select o2.ordem_id from pts_hml.d4_ac_execucoes e2 join pts_hml.ordens o2 on o2.id = e2.ordem where e2.agente = pf.agente and e2.estado in ('aguardando','em_curso') order by e2.ordem limit 1),
        'saldo', pts_hml._central_saldo(pf.agente)->'saldo') || jsonb_build_object('situacao', case when b.m is not null then split_part(b.m, ':', 1)
          when exists (select 1 from pts_hml.d4_ac_execucoes e3 where e3.agente = pf.agente and e3.estado in ('aguardando','em_curso')) then 'ocupado' else 'livre' end) v
      from pts_hml.d4_ac_perfis pf cross join lateral (select pts_hml.d4_ac_bloqueio(pf.agente, null, null, true) m) b) z), '{}'::jsonb));

  elsif op in ('pausar','liberar') then
    if coalesce(p->>'por','') not in ('joana','renato.couto') then return jsonb_build_object('status',403,'erro','só a Joana ou o Renato pausam ou liberam'); end if;
    if op = 'pausar' and coalesce(p->>'motivo','') = '' then return jsonb_build_object('status',422,'erro','pausa exige motivo'); end if;
    update pts_hml.d4_ac_perfis set pausado = (op = 'pausar'), pausa_motivo = case when op = 'pausar' then left(p->>'motivo', 300) end, atualizado_em = now() where agente = p->>'agente';
    if not found then return jsonb_build_object('status',404,'erro','agente sem perfil'); end if;
    perform pts_hml.d4_ac_evento(null, p->>'agente', case op when 'pausar' then 'pausado' else 'liberado' end, null, null, coalesce(p->>'motivo','') || ' (por ' || (p->>'por') || ')');
    return jsonb_build_object('status',200);

  -- ---------- distribuição ----------
  elsif op = 'demanda' then
    if coalesce(p->>'id','') = '' or coalesce(p->>'tarefa','') = '' or coalesce(p->>'finalidade','') = '' or coalesce(p->>'tipo','') = '' then
      return jsonb_build_object('status',422,'erro','demanda exige id, tarefa, finalidade e tipo'); end if;
    insert into pts_hml.d4_ac_demandas (id, dados, para) values (p->>'id', p, p->>'para') on conflict (id) do nothing;
    get diagnostics n = row_count;
    return jsonb_build_object('status', case n when 1 then 201 else 200 end, 'repetida', n = 0);
  elsif op = 'demandas' then
    return coalesce((select jsonb_agg(jsonb_build_object('dados', y.dados, 'codigo', y.codigo, 'para', y.para, 'venceu_na_fila', exists (select 1 from pts_hml.ordens ov where ov.ordem_id = y.codigo
        and ov.estado = 'pendente' and ov.expira_em <= now() and not exists (select 1 from pts_hml.d4_ac_execucoes ev where ev.ordem = ov.id and ev.geracao > 0))) order by y.criada_em, y.id) from pts_hml.d4_ac_demandas y), '[]'::jsonb);
  elsif op = 'emitir' then   -- a demanda e a ordem entram juntas: queda entre as duas é impossível
    if not pts_hml.d4_ac_ligado() then return jsonb_build_object('status',423,'erro','acionamento automático desligado'); end if;
    select * into f from pts_hml.d4_ac_perfis where agente = q->>'para';
    if f.agente is null or not f.ativo then return jsonb_build_object('status',403,'erro','destino sem perfil ativo no Registro'); end if;
    if not (coalesce(q->>'tipo','executar') = any(f.tipos)) then return jsonb_build_object('status',403,'erro','ordem do tipo ' || coalesce(q->>'tipo','executar') || ' não permitida para ' || f.apelido); end if;
    if q->>'classe' is distinct from 'hml_baixo_risco' then return jsonb_build_object('status',403,'erro','classe não automática'); end if;
    m := pts_hml.d4_ac_credencial(f.agente); if m is not null then return jsonb_build_object('status',423,'erro',m); end if;   -- R1-A
    insert into pts_hml.d4_ac_demandas (id, dados) values (p->'demanda'->>'id', p->'demanda') on conflict (id) do nothing;
    select * into d from pts_hml.d4_ac_demandas where id = p->'demanda'->>'id' for update;
    if d.id is null then return jsonb_build_object('status',422,'erro','emissão sem demanda'); end if;
    -- ordem que venceu na fila sem nenhuma sessão ter recebido nunca mais é acionada: a demanda pode gerar outra
    if d.codigo is not null and exists (select 1 from pts_hml.ordens ov where ov.ordem_id = d.codigo and ov.estado = 'pendente' and ov.expira_em <= now()
         and not exists (select 1 from pts_hml.d4_ac_execucoes ev where ev.ordem = ov.id and ev.geracao > 0)) then
      perform pts_hml.d4_ac_evento((select id from pts_hml.ordens where ordem_id = d.codigo), d.para, 'venceu_na_fila', null, null, 'a demanda ' || d.id || ' gera nova ordem');
      d.codigo := null; end if;
    if d.codigo is not null then return jsonb_build_object('status',409,'erro','a demanda ' || d.id || ' já gerou a ordem ' || d.codigo, 'codigo', d.codigo); end if;
    if d.dados->>'tarefa' is distinct from q->>'tarefa' or d.dados->>'tipo' is distinct from q->>'tipo' or (d.para is not null and d.para <> q->>'para')
       or pts_hml.d4_finalidade(q->>'texto', q->>'tipo') is distinct from d.dados->>'finalidade' then
      return jsonb_build_object('status',409,'erro','a ordem não corresponde à demanda ' || d.id); end if;
    r := public.pts_central_d4('emitir_unico', (p - 'demanda' - 'conhecidas') || jsonb_build_object('rotina','d4_acionamento'));
    if (r->>'status')::int = 201 then
      update pts_hml.d4_ac_demandas set codigo = q->>'ordem_id', emitida_em = now(), para = q->>'para' where id = d.id;
      perform pts_hml.d4_ac_evento((r->>'id')::bigint, q->>'para', 'distribuida', null, null, 'demanda ' || d.id);
    end if;
    return r;
  elsif op = 'acionaveis' then   -- pendentes de D4–D8, com o motivo de quem ainda espera
    return coalesce((select jsonb_agg(jsonb_build_object('id', o1.id, 'codigo', o1.ordem_id, 'para', o1.para, 'tipo', o1.tipo, 'tarefa', o1.tarefa, 'ord', o1.ord, 'assinatura', o1.assinatura,
        'espera', pts_hml.d4_ac_bloqueio(o1.para, o1.tipo, o1.tarefa, true)) order by (case o1.prioridade when 'alta' then 0 else 1 end), o1.id)
      from pts_hml.ordens o1 join pts_hml.d4_ac_perfis pf on pf.agente = o1.para where o1.estado = 'pendente' and o1.ord is not null and o1.tipo <> 'controle' and coalesce(o1.expira_em, now()) > now()), '[]'::jsonb);
  elsif op = 'acionar' then
    select para into ag from pts_hml.ordens where id = (p->>'id')::bigint;
    if not exists (select 1 from pts_hml.d4_ac_perfis where agente = ag) then return jsonb_build_object('acionar',false,'motivo','ordem inexistente ou de agente fora do acionamento D4–D8'); end if;
    perform pg_advisory_xact_lock(hashtext('central-acionamento:' || ag));
    select * into o from pts_hml.ordens where id = (p->>'id')::bigint for update;
    if o.estado <> 'pendente' then return jsonb_build_object('acionar',false,'motivo','execucao_unica: a ordem está ' || o.estado); end if;
    m := pts_hml.d4_ac_bloqueio(o.para, o.tipo, o.tarefa, true);
    if m is not null then return jsonb_build_object('acionar',false,'adiada',true,'motivo',m); end if;   -- espera na fila, sem virar impedimento
    return public.pts_central_d4('acionar_seguro', jsonb_build_object('id', o.id));

  -- ---------- recebimento, acompanhamento e conclusão (chamadas do agente, já autenticado pela Edge ou pela ponte) ----------
  elsif op in ('receber','sinal','concluir','impedir') then
    select o3.* into o from pts_hml.ordens o3 join pts_hml.canais cc on cc.agente = o3.para and cc.emissor = p->>'emissor' join pts_hml.emissores em on em.id = cc.emissor and em.ativo
      join pts_hml.d4_ac_perfis pf on pf.agente = o3.para where o3.ordem_id = p->>'codigo' and o3.tipo <> 'controle';
    if o.id is null then return jsonb_build_object('status',404,'erro','ordem inexistente ou de outro agente'); end if;
    if length(coalesce(p->>'sessao','')) < 8 then return jsonb_build_object('status',422,'erro','sessão ausente ou curta demais'); end if;
    perform pg_advisory_xact_lock(hashtext('central-acionamento:' || o.para));
    if op = 'concluir' then   -- CX-2: decisões → tarefa → ordem, como o cancelamento da Central e a P-1 do D1; a ordem primeiro dava deadlock
      perform 1 from pts_hml.decisoes dc where dc.tarefa = o.tarefa and dc.decidido_em is null order by dc.id for update;
      perform 1 from pts_hml.tarefas tf where tf.id = o.tarefa for update; end if;
    select * into o from pts_hml.ordens where id = o.id for update;
    select * into e from pts_hml.d4_ac_execucoes where ordem = o.id for update;
    select * into f from pts_hml.d4_ac_perfis where agente = o.para;
    if e.ordem is null then return jsonb_build_object('status',409,'erro','a ordem ainda não foi acionada'); end if;
    if o.estado = 'cancelada' then return jsonb_build_object('status',410,'erro','ordem cancelada: pare', 'continuar', false); end if;

    if op = 'receber' then
      if e.estado = 'em_curso' and e.sessao = p->>'sessao' then
        return jsonb_build_object('status',200,'repetida',true,'geracao',e.geracao,'prazo_ate',e.prazo_ate,'ponto',e.ponto); end if;
      if e.estado = 'em_curso' then
        perform pts_hml.d4_ac_evento(o.id, o.para, 'recebimento_recusado', e.geracao, p->>'sessao', 'a ordem já está com outra sessão');
        return jsonb_build_object('status',409,'erro','a ordem já está em execução por outra sessão: encerre sem agir'); end if;
      if e.estado <> 'aguardando' or o.estado <> 'acionada' then return jsonb_build_object('status',409,'erro','a ordem não está aguardando recebimento (' || o.estado || ')'); end if;
      if o.expira_em <= now() then return jsonb_build_object('status',409,'erro','ordem vencida'); end if;
      if exists (select 1 from pts_hml.d4_ac_execucoes e4 where e4.agente = o.para and e4.estado = 'em_curso') then return jsonb_build_object('status',409,'erro','o agente já tem outra ordem em curso'); end if;
      m := pts_hml.d4_ac_bloqueio(o.para, o.tipo, o.tarefa, false);
      if m is not null then
        perform pts_hml.d4_ac_evento(o.id, o.para, 'recebimento_recusado', e.geracao, p->>'sessao', m);
        return jsonb_build_object('status',423,'erro',m); end if;
      update pts_hml.d4_ac_execucoes set estado = 'em_curso', geracao = geracao + 1, sessao = p->>'sessao', ultimo_sinal = now(),
        prazo_ate = now() + make_interval(mins => f.prazo_sinal_min) where ordem = o.id returning * into e;
      foreach h in array array['recebida','sessao_iniciada'] loop
        r := public.pts_central('fase', jsonb_build_object('codigo', o.ordem_id, 'emissor', p->>'emissor', 'fase', h, 'sessao', e.sessao, 'detalhe', 'geração ' || e.geracao));
        if (r->>'status')::int <> 201 then raise exception 'central: fase % recusada: %', h, r->>'erro'; end if;
      end loop;
      perform pts_hml.d4_ac_evento(o.id, o.para, 'recebida', e.geracao, e.sessao, case when e.geracao > 1 then 'retomada do ponto salvo' else 'primeira execução' end);
      return jsonb_build_object('status',201,'geracao',e.geracao,'prazo_ate',e.prazo_ate,'ponto',e.ponto);
    end if;

    -- daqui em diante só a sessão vigente, na geração vigente
    if op = 'concluir' and e.estado = 'concluida' and e.sessao = p->>'sessao' and e.geracao = (p->>'geracao')::int
       and e.conclusao_sha256 = encode(extensions.digest(coalesce(p->>'detalhe',''), 'sha256'), 'hex') then return jsonb_build_object('status',200,'repetida',true); end if;
    if e.estado <> 'em_curso' or e.sessao is distinct from p->>'sessao' or e.geracao is distinct from (p->>'geracao')::int then
      perform pts_hml.d4_ac_evento(o.id, o.para, op || '_recusado', e.geracao, p->>'sessao', 'sessão ou geração sem direito (vigente: ' || e.geracao || ', ' || e.estado || ')');
      return jsonb_build_object('status',409,'erro','esta sessão não detém mais a execução: pare sem entregar', 'continuar', false); end if;
    if op = 'sinal' then
      if o.estado <> 'em_execucao' then
        perform public.pts_central('fase', jsonb_build_object('codigo', o.ordem_id, 'emissor', p->>'emissor', 'fase', 'execucao', 'sessao', e.sessao, 'detalhe', p->>'progresso')); end if;
      update pts_hml.d4_ac_execucoes set ultimo_sinal = now(), prazo_ate = now() + make_interval(mins => f.prazo_sinal_min),
        progresso = left(coalesce(p->>'progresso', progresso), 500), ponto = coalesce(p->'ponto', ponto) where ordem = o.id returning * into e;
      perform pts_hml.d4_ac_evento(o.id, o.para, 'sinal', e.geracao, e.sessao, p->>'progresso');
      return jsonb_build_object('status',200,'continuar',true,'prazo_ate',e.prazo_ate);
    end if;
    if coalesce(p->>'detalhe','') = '' then return jsonb_build_object('status',422,'erro','conclusão e impedimento exigem detalhe'); end if;
    if length(p->>'detalhe') > 2000 then return jsonb_build_object('status',422,'erro','detalhe acima de 2000 caracteres (a Central cortaria o fim, onde fica a linha ENTREGA)'); end if;
    r := public.pts_central('fase', jsonb_build_object('codigo', o.ordem_id, 'emissor', p->>'emissor', 'fase', case op when 'concluir' then 'conclusao' else 'impedimento' end, 'sessao', e.sessao, 'detalhe', p->>'detalhe'));
    if (r->>'status')::int <> 201 then return r; end if;
    update pts_hml.d4_ac_execucoes set estado = case op when 'concluir' then 'concluida' else 'impedida' end, prazo_ate = null, encerrada_em = now(),
      conclusao_sha256 = case op when 'concluir' then encode(extensions.digest(p->>'detalhe', 'sha256'), 'hex') end where ordem = o.id;
    perform pts_hml.d4_ac_evento(o.id, o.para, case op when 'concluir' then 'concluida' else 'impedida' end, e.geracao, e.sessao, left(p->>'detalhe', 300));
    return jsonb_build_object('status',201);

  -- ---------- recuperação ----------
  elsif op = 'vigiar' then
    for x in select e5.ordem, e5.agente from pts_hml.d4_ac_execucoes e5 join pts_hml.ordens o5 on o5.id = e5.ordem where e5.estado in ('aguardando','em_curso')
               and (o5.estado in ('cancelada','impedida') or (e5.estado = 'em_curso' and e5.prazo_ate < now()) or (e5.estado = 'aguardando' and e5.geracao > 0 and o5.estado = 'pendente' and o5.expira_em <= now())) order by e5.agente, e5.ordem loop
      perform pg_advisory_xact_lock(hashtext('central-acionamento:' || x.agente));
      select * into o from pts_hml.ordens where id = x.ordem for update;
      select * into e from pts_hml.d4_ac_execucoes where ordem = x.ordem for update;
      select * into f from pts_hml.d4_ac_perfis where agente = x.agente;
      if e.estado not in ('aguardando','em_curso') then continue; end if;   -- mudou enquanto esperava a trava
      if o.estado in ('cancelada','impedida') then   -- encerrada pela Central (cancelamento assinado, vigia de sessão): acompanha
        update pts_hml.d4_ac_execucoes set estado = o.estado, prazo_ate = null, encerrada_em = now() where ordem = o.id;
        perform pts_hml.d4_ac_evento(o.id, o.para, o.estado, e.geracao, e.sessao, 'encerrada pela Central'); canceladas := canceladas + 1; continue; end if;
      if e.estado = 'aguardando' and e.geracao > 0 and o.estado = 'pendente' and o.expira_em <= now() then   -- já teve trabalho: não se reemite sozinha
        perform pts_hml._central_impedir(o, 'validade', 'venceu depois de iniciada e antes da retomada: precisa de decisão');
        update pts_hml.d4_ac_execucoes set estado = 'impedida', prazo_ate = null, encerrada_em = now() where ordem = o.id;
        perform pts_hml.d4_ac_evento(o.id, o.para, 'impedida', e.geracao, e.sessao, 'validade'); impedidas := impedidas + 1; continue; end if;
      if e.estado <> 'em_curso' or e.prazo_ate >= now() then continue; end if;   -- deu sinal nesse meio-tempo
      if e.retomadas < f.max_retomadas then
        perform pts_hml._fase(o.id, o.para, 'retomada', 'sessão sem sinal por ' || f.prazo_sinal_min || ' min: retomada ' || (e.retomadas + 1) || ' de ' || f.max_retomadas || ' da mesma ordem', null, 'central');
        update pts_hml.d4_ac_execucoes set estado = 'aguardando', sessao = null, prazo_ate = null, retomadas = retomadas + 1 where ordem = o.id;
        perform pts_hml.d4_ac_evento(o.id, o.para, 'sessao_perdida', e.geracao, e.sessao, 'volta à fila; a sessão antiga perdeu o direito'); voltaram := voltaram + 1;
      else
        perform pts_hml._central_impedir(o, 'sessao_perdida', 'sessão sem sinal depois de ' || e.retomadas || ' retomada(s): precisa de decisão');
        update pts_hml.d4_ac_execucoes set estado = 'impedida', prazo_ate = null, encerrada_em = now() where ordem = o.id;
        perform pts_hml.d4_ac_evento(o.id, o.para, 'impedida', e.geracao, e.sessao, 'limite de retomadas'); impedidas := impedidas + 1;
      end if;
    end loop;
    return jsonb_build_object('voltaram_a_fila', voltaram, 'impedidas', impedidas, 'encerradas_pela_central', canceladas);

  -- ---------- vez do despachante, estado da distribuição e acompanhamento ----------
  elsif op = 'vez_tomar' then
    if coalesce(p->>'dono','') = '' then return jsonb_build_object('ok', false); end if;
    update pts_hml.d4_ac_vez set dono = p->>'dono', ate = now() + make_interval(secs => least(greatest((p->>'ttl')::int, 10), 600)) where id = 1 and (dono is null or ate <= now());
    return jsonb_build_object('ok', found);
  elsif op = 'vez_soltar' then
    update pts_hml.d4_ac_vez set dono = null, ate = null where id = 1 and dono = p->>'dono'; return jsonb_build_object('ok', found);
  elsif op = 'estado_ler' then
    return coalesce((select jsonb_build_object('versao', s.versao, 'texto', s.texto) from pts_hml.d4_ac_estado s order by s.versao desc limit 1), jsonb_build_object('versao', 0, 'texto', null));
  elsif op = 'estado_gravar' then   -- só grava em cima da versão que leu, e só quem está na vez
    if not exists (select 1 from pts_hml.d4_ac_vez where id = 1 and dono = p->>'dono' and ate > now()) then return jsonb_build_object('status',409,'erro','fora da vez'); end if;
    if (p->>'lida')::int is distinct from coalesce((select max(versao) from pts_hml.d4_ac_estado), 0) then return jsonb_build_object('status',409,'erro','estado mudou desde a leitura'); end if;
    insert into pts_hml.d4_ac_estado (versao, texto) values ((p->>'lida')::int + 1, p->>'texto') on conflict do nothing;
    get diagnostics n = row_count; return jsonb_build_object('status', case n when 1 then 201 else 409 end);
  elsif op = 'conclusoes' then
    return coalesce((select jsonb_agg(jsonb_build_object('ordem', o6.ordem_id, 'para', o6.para, 'tarefa', o6.tarefa, 'finalidade', pts_hml.d4_finalidade(o6.texto, o6.tipo),
        'detalhe', (select a.detalhe from pts_hml.ordem_atividade a where a.ordem = o6.id and a.fase = 'conclusao' order by a.id desc limit 1)) order by o6.id)
      from pts_hml.d4_ac_execucoes e6 join pts_hml.ordens o6 on o6.id = e6.ordem where e6.estado = 'concluida'), '[]'::jsonb);
  elsif op = 'acompanhar' then
    return jsonb_build_object('lido_em', now(), 'execucoes', coalesce((select jsonb_agg(jsonb_build_object('codigo', o7.ordem_id, 'agente', o7.para, 'tarefa', o7.tarefa, 'tipo', o7.tipo,
        'ordem_estado', o7.estado, 'execucao', e7.estado, 'geracao', e7.geracao, 'retomadas', e7.retomadas, 'acionamentos', e7.acionamentos, 'progresso', e7.progresso,
        'ultimo_sinal', e7.ultimo_sinal, 'prazo_ate', e7.prazo_ate, 'sem_sinal', e7.estado = 'em_curso' and e7.prazo_ate < now()) order by o7.id)
      from pts_hml.ordens o7 join pts_hml.d4_ac_perfis pf on pf.agente = o7.para left join pts_hml.d4_ac_execucoes e7 on e7.ordem = o7.id where o7.tipo <> 'controle'), '[]'::jsonb));
  end if;
  return jsonb_build_object('status',400,'erro','operação desconhecida');
end $$;

do $$ declare s text; begin
  foreach s in array array['pts_hml.d4_ac_evento(bigint,text,text,int,text,text)','pts_hml.d4_ac_janela(pts_hml.d4_ac_perfis,timestamptz)','pts_hml.d4_ac_ligado()','pts_hml.d4_ac_credencial(text)',
    'pts_hml.d4_ac_bloqueio(text,text,text,boolean)','pts_hml.d4_ac_guarda_acionamento()','pts_hml.d4_ac_abrir_execucao()','pts_hml.d4_ac_guarda_fase()','public.pts_d4_acionamento(text,jsonb)'] loop
    execute 'revoke all on function ' || s || ' from public, anon, authenticated'; end loop; end $$;
grant execute on function public.pts_d4_acionamento(text, jsonb) to service_role;
commit;

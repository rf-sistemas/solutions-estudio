-- PORTAS/2 · D4 · 28/12/2026 · LABORATÓRIO. Liberação por sistema (parecer D3 9705800, L-1 a L-7), no lugar da PORTAS/1 (6fb1819, que nunca foi instalada).
-- UMA fonte: pts_hml.liberacoes. Criação de tarefa, vínculo, repositório, emissores, d4_pode e (na C3-B) retorno, despertar e registro nativo leem daqui.
-- Sem liberação em vigor = fechado, igual ao HML de 28/12. teste, sol e iap seguem pela regra antiga e não passam por aqui.
do $p$ begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'pts_hml' and p.proname in ('d4_pode', 'd4_liberacao', 'd4_executores', 'd4_projetos')) then raise exception 'PARAR: as peças de PORTAS já existem'; end if;
  if to_regprocedure('joana_memoria._renato()') is null then raise exception 'PARAR: falta joana_memoria._renato()'; end if;
end $p$;
create table if not exists pts_hml.d4_portas_original (funcao text primary key, md5_antes text not null, md5_depois text not null, definicao text not null, em timestamptz not null default clock_timestamp());

-- L-2: o que cada liberação diz. modulo nulo = o sistema inteiro (L-4: só com o aceite escrito no pedido)
create table if not exists pts_hml.liberacoes (
  id bigint generated always as identity primary key,
  projeto text not null check (projeto ~ '^[a-z0-9_-]{2,40}$' and projeto not in ('teste', 'sol', 'iap')), modulo text check (modulo ~ '^[a-z0-9_-]{2,40}$'),
  codigo text not null check (codigo ~ '^[A-Z]{3}$'), repositorio text not null check (repositorio ~ '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$'), ambiente text not null check (ambiente = 'homologacao'),
  executores text[] not null check (cardinality(executores) > 0), auditor text not null, conversas text[] not null check (cardinality(conversas) > 0),
  dados text not null check (dados in ('sem_dado_pessoal', 'ficticios', 'reais')), motivo text not null check (length(motivo) between 10 and 1000),
  liberado_por uuid not null, liberado_em timestamptz not null default clock_timestamp(), expira_em timestamptz not null,
  revogado_por uuid, revogado_em timestamptz, revogado_motivo text,
  check (not auditor = any(executores)), check (expira_em > liberado_em), check ((revogado_em is null) = (revogado_por is null)));
create unique index if not exists liberacoes_uma_em_vigor on pts_hml.liberacoes (projeto, coalesce(modulo, '')) where revogado_em is null;
-- que liberação e que etapa autorizaram cada tarefa (uma tarefa por etapa)
create table if not exists pts_hml.liberacao_tarefas (tarefa text primary key, liberacao bigint not null references pts_hml.liberacoes, protocolo text not null, missao text not null, etapa int not null, em timestamptz not null default clock_timestamp());
-- alcance que ESTE pacote deu a emissores (só isso é retirado depois)
create table if not exists pts_hml.liberacao_alcance (emissor text not null, projeto text not null, primary key (emissor, projeto));

-- R-PTS-04: dado real só com quem processa dentro: executores, auditor E revisor. A lista é pts_hml.config 'agentes_internos'; sem ela, só a IA própria.
-- Como o auditor nunca é o executor, hoje nenhum trio atende: liberação 'reais' fica recusada até existirem auditor e revisor internos
create or replace function pts_hml.d4_internos(p_agentes text[]) returns boolean language sql stable security definer set search_path to 'pts_hml', 'pg_temp' as $f$
  select p_agentes <@ coalesce((select array(select jsonb_array_elements_text(case when jsonb_typeof(c.valor) = 'array' then c.valor else '[]' end)) from pts_hml.config c where c.chave = 'agentes_internos'), array['ia-propria']) $f$;

-- L-3: só o Renato, com o login dele, cria ou revoga; o resto não muda nunca
create or replace function pts_hml.d4_liberacao_guarda() returns trigger language plpgsql security definer set search_path to 'pts_hml', 'pg_temp' as $f$
begin
  if tg_op in ('DELETE', 'TRUNCATE') then raise exception 'liberação não se apaga: revogue' using errcode = '42501'; end if;
  if not joana_memoria._renato() then raise exception 'liberação de sistema é ato do Renato, com o login dele' using errcode = '42501'; end if;
  if tg_op = 'UPDATE' and (old.revogado_em is not null or to_jsonb(new) - 'revogado_por' - 'revogado_em' - 'revogado_motivo' <> to_jsonb(old) - 'revogado_por' - 'revogado_em' - 'revogado_motivo') then
    raise exception 'liberação não se altera: revogue e libere de novo' using errcode = '42501'; end if;
  if tg_op = 'INSERT' and new.dados = 'reais' and not pts_hml.d4_internos(new.executores || new.auditor || 'revisor-auto'::text) then raise exception 'R-PTS-04: dado real só com executor, auditor e revisor internos' using errcode = '42501'; end if;
  return new;
end $f$;
drop trigger if exists liberacao_guarda on pts_hml.liberacoes; drop trigger if exists liberacao_guarda_t on pts_hml.liberacoes;
create trigger liberacao_guarda before insert or update or delete on pts_hml.liberacoes for each row execute function pts_hml.d4_liberacao_guarda();
create trigger liberacao_guarda_t before truncate on pts_hml.liberacoes for each statement execute function pts_hml.d4_liberacao_guarda();
do $p$ declare t text; begin foreach t in array array['d4_portas_original', 'liberacoes', 'liberacao_tarefas', 'liberacao_alcance'] loop
  execute format('alter table pts_hml.%I enable row level security', t); execute format('revoke all on pts_hml.%I from public, anon, authenticated, service_role', t); end loop; end $p$;

create function pts_hml.d4_liberacao_json(l pts_hml.liberacoes) returns jsonb language sql stable set search_path to 'pts_hml', 'pg_catalog' as $f$
  select case when l.id is not null then jsonb_build_object('id', l.id, 'projeto', l.projeto, 'modulo', l.modulo, 'codigo', l.codigo, 'repositorio', l.repositorio, 'ambiente', l.ambiente, 'executores', l.executores,
    'auditor', l.auditor, 'conversas', l.conversas, 'dados', l.dados, 'liberado_em', l.liberado_em, 'expira_em', l.expira_em, 'em_vigor', l.revogado_em is null and l.expira_em > now()) end $f$;

-- a liberação EM VIGOR para projeto e módulo: a do módulo vence a do sistema inteiro. Nulo = fechado
create function pts_hml.d4_liberacao(p_projeto text, p_modulo text default null) returns jsonb language sql stable security definer set search_path to 'pts_hml', 'pg_temp' as $f$
  select pts_hml.d4_liberacao_json(l) from pts_hml.liberacoes l where l.projeto = p_projeto and l.revogado_em is null and l.expira_em > now() and (l.modulo is null or l.modulo = p_modulo) order by l.modulo nulls last limit 1 $f$;

-- a liberação que autorizou uma tarefa, mesmo revogada depois: é a que a C3-B lê para entrega, auditoria e registro da que está em curso
create function pts_hml.d4_liberacao_da_tarefa(p_tarefa text) returns jsonb language sql stable security definer set search_path to 'pts_hml', 'pg_temp' as $f$
  select pts_hml.d4_liberacao_json(l) || jsonb_build_object('protocolo', x.protocolo, 'missao', x.missao, 'etapa', x.etapa) from pts_hml.liberacao_tarefas x join pts_hml.liberacoes l on l.id = x.liberacao where x.tarefa = p_tarefa $f$;

create function pts_hml.d4_tarefa_viva(p_projeto text) returns boolean language sql stable security definer set search_path to 'pts_hml', 'pg_temp' as $f$
  select exists (select 1 from pts_hml.liberacao_tarefas x join pts_hml.tarefas t on t.id = x.tarefa where t.projeto = p_projeto and t.estado not in ('publicada', 'rejeitada', 'cancelada')) $f$;

create function pts_hml.d4_projetos() returns text[] language sql stable security definer set search_path to 'pts_hml', 'pg_temp' as $f$
  select array['teste', 'sol', 'iap'] || coalesce((select array_agg(distinct l.projeto order by l.projeto) from pts_hml.liberacoes l where l.revogado_em is null and l.expira_em > now()), '{}') $f$;

create function pts_hml.d4_executores(p_projeto text) returns text[] language sql stable security definer set search_path to 'pts_hml', 'pg_temp' as $f$
  select coalesce((select array_agg(distinct v order by v) from pts_hml.liberacoes l, unnest(l.executores) v where l.projeto = p_projeto and l.revogado_em is null and l.expira_em > now()),
    array['motor-solutions', 'ia-propria', 'desenvolvedor-2', 'dev1-claude']) $f$;

-- R-PTS-09 por sistema: auditor independente não executa, salvo onde a liberação do Renato o nomeia executor (e aí o auditor é outro)
create function pts_hml.d4_r09_recusa(p_agente text, p_projeto text) returns boolean language sql stable security definer set search_path to 'pts_hml', 'pg_temp' as $f$
  select pts_hml.e_auditor(p_agente) and not (p_projeto = any(pts_hml.d4_projetos()) and p_projeto not in ('teste', 'sol', 'iap') and p_agente = any(pts_hml.d4_executores(p_projeto))) $f$;
-- quem fala como auditoria independente numa tarefa: o auditor da liberação dela; os auditores de sempre, menos quem ela nomeia executor
create function pts_hml.d4_auditor_da_tarefa(p_agente text, p_tarefa text) returns boolean language sql stable security definer set search_path to 'pts_hml', 'pg_temp' as $f$
  select coalesce((select p_agente = l.auditor or (pts_hml.e_auditor(p_agente) and not p_agente = any(l.executores)) from pts_hml.liberacao_tarefas x join pts_hml.liberacoes l on l.id = x.liberacao where x.tarefa = p_tarefa), pts_hml.e_auditor(p_agente)) $f$;

-- tarefa que já existia no sistema antes da liberação: não anda por ela. Só o Renato mexe (encerrar)
create function pts_hml.d4_tarefa_antiga(p_tarefa text) returns boolean language sql stable security definer set search_path to 'pts_hml', 'pg_temp' as $f$
  select exists (select 1 from pts_hml.tarefas t where t.id = p_tarefa and t.projeto not in ('teste', 'sol', 'iap') and not exists (select 1 from pts_hml.liberacao_tarefas x where x.tarefa = t.id)) $f$;

-- D3 (X-1): o contorno e o "retome a missão" (C4) abrem OUTRA tarefa para a mesma etapa e deixam a anterior aberta. Ela só para de ocupar a etapa quando o ciclo a encerrou no titular e nenhuma ordem dela anda na Central
create function pts_hml.d4_tentativa_encerrada(p_tarefa text) returns boolean language sql stable security definer set search_path to 'pts_hml', 'pg_temp' as $f$
  select coalesce((select r.estado = 'encerrado' and r.decisao = 'titular' from joana_memoria.retornos r join joana_memoria.intencoes i on i.id = r.intencao where i.tarefa = p_tarefa order by r.atividade desc limit 1), false)
     and not exists (select 1 from pts_hml.ordens o where o.tarefa = p_tarefa and o.tipo <> 'controle' and (o.estado in ('acionada', 'recebida', 'em_execucao') or o.reacionar or o.estado = 'pendente' and coalesce(o.expira_em > now(), true))) $f$;

-- P-1, P-3 e P-4: em sistema liberado, tarefa só nasce de ETAPA PENDENTE de missão ATIVA do titular, com executor, auditor, módulo e conversa da liberação.
-- A prova é a intenção que o banco abre dentro do registro da etapa e fecha na mesma transação: quem chama por fora, mesmo com a chave de serviço, não tem uma, então não troca o texto nem ocupa a etapa.
-- Uma regra só para a criação pela Joana (recusa com texto) e para qualquer outro caminho (gatilho da tabela). Nulo = projeto da regra antiga
create function pts_hml.d4_tarefa_avaliar(p_emissor text, p_projeto text, p_executor text, p_descricao text) returns jsonb language plpgsql stable security definer set search_path to 'pts_hml', 'pg_temp' as $f$
declare c text[]; m joana_memoria.missoes; e jsonb; i jsonb; pd estudio_joana.pedidos; l jsonb; pre text := 'liberação do sistema ' || p_projeto || ': ';
begin
  if p_projeto in ('teste', 'sol', 'iap') then return null; end if;
  if p_emissor <> 'solutions-estudio' then return jsonb_build_object('motivo', pre || 'tarefa só nasce de missão registrada pela Joana'); end if;
  c := regexp_match(coalesce(p_descricao, ''), '^Missão (MIS-[0-9]{8}-[0-9A-Z]{6}) do Solutions Estúdio (DEM-[0-9A-Z-]+) [^;]*; etapa ([0-9]{1,3}) de [0-9]+, planejada pela Joana nativa \(intenção ([0-9]{1,18})\)\.');
  if c is null then return jsonb_build_object('motivo', pre || 'tarefa sem missão do titular'); end if;
  select * into m from joana_memoria.missoes x where x.codigo = c[1] and x.protocolo = c[2] and x.estado = 'ativa'; select * into pd from estudio_joana.pedidos x where x.protocolo = c[2];
  if m.id is null or pd.solicitante is distinct from m.solicitante or m.solicitante::text is distinct from (select x.valor #>> '{}' from joana_memoria.config x where x.chave = 'renato_uid') then return jsonb_build_object('motivo', pre || 'a missão não está ativa ou não é do titular'); end if;
  if to_jsonb(m)->>'projeto_alvo' is distinct from p_projeto then return jsonb_build_object('motivo', pre || 'a missão é de outro projeto'); end if;
  select to_jsonb(x) into e from joana_memoria.missao_etapas x where x.missao = m.id and x.n = c[3]::int and x.estado = 'pendente';
  if e is null then return jsonb_build_object('motivo', pre || 'a etapa ' || c[3] || ' não está pendente na missão'); end if;
  if exists (select 1 from pts_hml.liberacao_tarefas x join pts_hml.tarefas t on t.id = x.tarefa where x.missao = m.codigo and x.etapa = c[3]::int and t.estado not in ('publicada', 'rejeitada', 'cancelada') and not pts_hml.d4_tentativa_encerrada(t.id)) then return jsonb_build_object('motivo', pre || 'a etapa ' || c[3] || ' já tem tarefa em curso'); end if;
  l := pts_hml.d4_liberacao(p_projeto, e->>'modulo');
  if l is null then return jsonb_build_object('motivo', pre || pts_hml.d4_fechado(p_projeto, e->>'modulo')); end if;
  if not l->'conversas' ? pd.projeto then return jsonb_build_object('motivo', pre || 'não vale para conversa do projeto ' || pd.projeto); end if;
  if not l->'executores' ? p_executor or e->>'executor' is distinct from p_executor then return jsonb_build_object('motivo', pre || coalesce(p_executor, '?') || ' não é o executor liberado para a etapa'); end if;
  if e->>'auditor' is distinct from l->>'auditor' then return jsonb_build_object('motivo', pre || 'o auditor da etapa (' || coalesce(e->>'auditor', 'nenhum') || ') não é o da liberação (' || (l->>'auditor') || ')'); end if;
  select to_jsonb(x) into i from joana_memoria.intencoes x where x.id = c[4]::bigint and x.protocolo = m.protocolo and x.finalidade = 'missao' and x.estado = 'registrada' and x.tarefa is null and x.objetivo like 'MISSÃO ' || m.codigo || ', etapa ' || c[3] || ' de %';
  if i is null or i->>'executor' is distinct from p_executor or position(E'\n\nOBJETIVO DA ETAPA: ' || (e->>'objetivo') || E'\n\n' in p_descricao) = 0 then return jsonb_build_object('motivo', pre || 'a tarefa não veio do registro da etapa pela Joana'); end if;
  return jsonb_build_object('liberacao', l, 'protocolo', m.protocolo, 'missao', m.codigo, 'etapa', c[3]::int);
end $f$;

create function pts_hml.d4_fechado(p_projeto text, p_modulo text) returns text language sql stable security definer set search_path to 'pts_hml', 'pg_temp' as $f$
  select coalesce('só está liberado o módulo ' || string_agg(l.modulo, ', ' order by l.modulo) || case when p_modulo is null then '; falta dizer o módulo' else '; o pedido é do módulo ' || left(p_modulo, 40) end, 'sem liberação do Renato em vigor')
    from pts_hml.liberacoes l where l.projeto = p_projeto and l.revogado_em is null and l.expira_em > now() $f$;

-- P-2: a ordem de sistema com dado de paciente sai sempre com a proibição; se o texto do D1 já traz, não repete. A cláusula nunca é cortada pelo limite
create function pts_hml.d4_descricao(p_texto text, p_lib jsonb) returns text language sql immutable set search_path to 'pg_catalog' as $f$
  select case when p_lib #>> '{liberacao,dados}' = 'ficticios' and position('DADOS DE PACIENTE: é PROIBIDO' in left(coalesce(p_texto, ''), 7600)) = 0 then left(coalesce(p_texto, ''), 7600) || c.c else left(coalesce(p_texto, ''), 8000) end
    from (select E'\n\nDADOS DE PACIENTE: é PROIBIDO ler, copiar ou consultar o banco de produção e qualquer dado real de paciente, convênio ou funcionário. Trabalhe só com dados fictícios em laboratório; o que depender de dado real volta ao titular.'::text c) c $f$;

-- rede de segurança para qualquer caminho que grave tarefa (inclusive a credencial própria do D1: P-4). Trava a liberação: revogação simultânea não deixa passar
create function pts_hml.d4_tarefa_liberada() returns trigger language plpgsql security definer set search_path to 'pts_hml', 'pg_temp' as $f$
declare a jsonb;
begin
  if new.projeto in ('teste', 'sol', 'iap') then return null; end if;
  -- uma criação por vez em cada missão: sem isto, duas simultâneas passavam na mesma etapa
  perform pg_advisory_xact_lock(hashtext('pts_hml:missao:' || coalesce(substring(new.envelope #>> '{tarefa,descricao}' from '^Missão (MIS-[0-9]{8}-[0-9A-Z]{6})'), '')));
  a := pts_hml.d4_tarefa_avaliar(new.emissor, new.projeto, new.executor, new.envelope #>> '{tarefa,descricao}');
  if a is null then return null; end if;
  if a ? 'motivo' then raise exception 'TAREFA RECUSADA: %', a->>'motivo' using errcode = '42501'; end if;
  perform 1 from pts_hml.liberacoes l where l.id = (a #>> '{liberacao,id}')::bigint and l.revogado_em is null for share;
  if not found then raise exception 'TAREFA RECUSADA: liberação revogada' using errcode = '42501'; end if;
  if new.dados_sensiveis is distinct from (a #>> '{liberacao,dados}' = 'reais') then raise exception 'TAREFA RECUSADA: dados_sensiveis diferente da liberação' using errcode = '42501'; end if;
  if not exists (select 1 from pts_hml.agentes g join pts_hml.emissores s on s.id = g.emissor where g.id = new.revisor and s.ativo and new.projeto = any(s.projetos)) then raise exception 'TAREFA RECUSADA: o revisor % não alcança o projeto %', coalesce(new.revisor, '(nenhum)'), new.projeto using errcode = '42501'; end if;
  insert into pts_hml.liberacao_tarefas (tarefa, liberacao, protocolo, missao, etapa) values (new.id, (a #>> '{liberacao,id}')::bigint, a->>'protocolo', a->>'missao', (a->>'etapa')::int);
  return null;
end $f$;
create trigger d4_tarefa_liberada after insert on pts_hml.tarefas for each row execute function pts_hml.d4_tarefa_liberada();

-- vínculo: só a tarefa que nasceu da missão ativa DESTA conversa
create function pts_hml.d4_vinculo_missao(p_protocolo text, p_tarefa text) returns boolean language sql stable security definer set search_path to 'pts_hml', 'pg_temp' as $f$
  select exists (select 1 from pts_hml.liberacao_tarefas x join joana_memoria.missoes m on m.codigo = x.missao and m.protocolo = x.protocolo and m.estado = 'ativa' where x.tarefa = p_tarefa and x.protocolo = p_protocolo) $f$;

-- projetos_hml e emissores são CÓPIAS da liberação, nunca outra fonte: entram ao liberar e saem ao revogar, ou quando a última tarefa em curso termina
create function pts_hml.d4_liberacao_refletir() returns void language plpgsql security definer set search_path to 'pts_hml', 'pg_temp' as $f$
declare r record; vivo boolean; precisa text[];
begin
  for r in select distinct l.projeto from pts_hml.liberacoes l loop
    vivo := pts_hml.d4_tarefa_viva(r.projeto) or r.projeto = any(pts_hml.d4_projetos());
    -- quem alcança o sistema: o Estúdio, o operador humano (sem ele o Renato não aprova nem cancela), o revisor das missões (sem ele a tarefa não chega à aprovação), e executores e auditor de liberação em vigor ou com tarefa em curso
    precisa := case when vivo then array(select e.id from pts_hml.emissores e where e.id = 'solutions-estudio' or (e.pode_humano and e.ativo) or e.id in (select g.emissor from pts_hml.agentes g where g.id = 'revisor-auto')
      or exists (select 1 from pts_hml.agentes g join pts_hml.liberacoes l on g.id = any(l.executores || l.auditor) where g.emissor = e.id and l.projeto = r.projeto and (l.revogado_em is null and l.expira_em > now()
        or exists (select 1 from pts_hml.liberacao_tarefas x join pts_hml.tarefas t on t.id = x.tarefa where x.liberacao = l.id and t.estado not in ('publicada', 'rejeitada', 'cancelada'))))) else '{}' end;
    if vivo then update pts_hml.config set valor = valor || to_jsonb(r.projeto) where chave = 'projetos_hml' and not valor ? r.projeto;
    else update pts_hml.config set valor = valor - r.projeto where chave = 'projetos_hml'; end if;
    with u as (update pts_hml.emissores e set projetos = e.projetos || r.projeto where e.id = any(precisa) and not r.projeto = any(e.projetos) returning e.id)
      insert into pts_hml.liberacao_alcance select id, r.projeto from u on conflict do nothing;
    update pts_hml.emissores e set projetos = array_remove(e.projetos, r.projeto) where not e.id = any(precisa) and exists (select 1 from pts_hml.liberacao_alcance x where x.emissor = e.id and x.projeto = r.projeto);
    delete from pts_hml.liberacao_alcance x where x.projeto = r.projeto and not x.emissor = any(precisa); end loop;
end $f$;
create function pts_hml.d4_tarefa_terminou() returns trigger language plpgsql security definer set search_path to 'pts_hml', 'pg_temp' as $f$
begin perform pts_hml.d4_liberacao_refletir(); return null; end $f$;
create trigger d4_tarefa_terminou after update of estado on pts_hml.tarefas for each row when (new.projeto not in ('teste', 'sol', 'iap') and new.estado in ('publicada', 'rejeitada', 'cancelada') and old.estado is distinct from new.estado) execute function pts_hml.d4_tarefa_terminou();

-- L-3: a porta do Renato. Ops: liberar, revogar, listar. Vale só com o login dele (auth.uid); chave de serviço e agentes recebem 403
create function public.central_liberacao(op text, p jsonb default '{}') returns jsonb language plpgsql security definer set search_path to 'pts_hml', 'pg_temp' as $f$
declare pr public.projetos; l pts_hml.liberacoes; ex text[]; cv text[]; md text := nullif(btrim(p->>'modulo'), ''); dias int; v text;
begin
  if not joana_memoria._renato() then return jsonb_build_object('status', 403, 'erro', 'só o Renato, com o login dele'); end if;
  if op = 'listar' then return jsonb_build_object('status', 200, 'liberacoes', coalesce((select jsonb_agg(pts_hml.d4_liberacao_json(x) || jsonb_strip_nulls(jsonb_build_object('motivo', x.motivo, 'revogado_em', x.revogado_em, 'revogado_motivo', x.revogado_motivo)) order by x.id desc) from pts_hml.liberacoes x), '[]')); end if;
  perform pg_advisory_xact_lock(hashtext('pts_hml:liberacoes'));
  if op = 'revogar' then
    update pts_hml.liberacoes x set revogado_em = clock_timestamp(), revogado_por = auth.uid(), revogado_motivo = left(p->>'motivo', 1000) where x.id::text = p->>'id' and x.revogado_em is null returning * into l;
    if l.id is null then return jsonb_build_object('status', 404, 'erro', 'liberação não encontrada ou já revogada'); end if;
    perform pts_hml.d4_liberacao_refletir();
    return jsonb_build_object('status', 200, 'liberacao', pts_hml.d4_liberacao_json(l), 'em_curso', coalesce((select jsonb_agg(t.id order by t.id) from pts_hml.liberacao_tarefas y join pts_hml.tarefas t on t.id = y.tarefa where y.liberacao = l.id and t.estado not in ('publicada', 'rejeitada', 'cancelada')), '[]'));
  elsif op is distinct from 'liberar' then return jsonb_build_object('status', 400, 'erro', 'operação desconhecida'); end if;
  if jsonb_typeof(p->'executores') is distinct from 'array' or jsonb_typeof(p->'conversas') is distinct from 'array' then return jsonb_build_object('status', 422, 'erro', 'executores e conversas são listas'); end if;
  ex := array(select distinct jsonb_array_elements_text(p->'executores') order by 1); cv := array(select distinct jsonb_array_elements_text(p->'conversas') order by 1);
  select * into pr from public.projetos x where x.id = p->>'projeto' and x.ativo; dias := case when p->>'dias' ~ '^[0-9]{1,2}$' then (p->>'dias')::int end;
  v := case when pr.id is null then 'projeto fora do cadastro' when pr.id in ('teste', 'sol', 'iap') then 'o projeto ' || pr.id || ' já é atendido sem liberação'
    when coalesce(pr.repo, '') = '' or coalesce(pr.codigo, '') !~ '^[A-Z]{3}$' then 'o sistema ainda não tem repositório e código no cadastro: criar é outra autorização'   -- L-6
    when p->>'repositorio' is distinct from pr.repo then 'o repositório informado não é o do cadastro (' || pr.repo || ')'
    when md is null and p->>'sistema_inteiro' is distinct from 'true' then 'diga o módulo, ou aceite por escrito liberar o sistema inteiro (sistema_inteiro: true)'   -- L-4
    when md !~ '^[a-z0-9_-]{2,40}$' then 'módulo: só minúsculas sem acento, números, hífen ou sublinhado (ex.: nafs)'
    when cardinality(ex) = 0 or exists (select 1 from unnest(ex || (p->>'auditor')) a where not exists (select 1 from pts_hml.agentes g join pts_hml.emissores e on e.id = g.emissor where g.id = a)) then 'executor ou auditor sem cadastro na Central'
    when exists (select 1 from unnest(ex) a where a = p->>'auditor' or pts_hml.mesmo_emissor(a, p->>'auditor')) then 'quem executa não audita a própria entrega'
    when cardinality(cv) = 0 or not cv <@ (array['teste', 'sol', 'iap'] || pr.id) then 'conversas: só teste, sol, iap ou o próprio sistema'
    when coalesce(p->>'dados', '') not in ('sem_dado_pessoal', 'ficticios', 'reais') then 'diga os dados: sem_dado_pessoal, ficticios ou reais'
    when p->>'dados' = 'reais' and not pts_hml.d4_internos(ex || (p->>'auditor') || 'revisor-auto'::text) then 'R-PTS-04: dado real só com executor, auditor e revisor que processam dentro; use ficticios'
    when dias is null or dias < 1 then 'validade de 1 a 99 dias' when length(coalesce(btrim(p->>'motivo'), '')) < 10 then 'escreva o motivo da liberação' end;
  if v is not null then return jsonb_build_object('status', 422, 'erro', v); end if;
  if p->>'piloto_concluido' is distinct from 'true' and exists (select 1 from pts_hml.liberacoes x where x.revogado_em is null and x.expira_em > now() and (x.projeto, coalesce(x.modulo, '')) is distinct from (pr.id, coalesce(md, ''))) then
    return jsonb_build_object('status', 409, 'erro', 'um sistema de cada vez: já há outra liberação em vigor; o segundo só depois do piloto (piloto_concluido: true)'); end if;   -- L-7
  update pts_hml.liberacoes x set revogado_em = clock_timestamp(), revogado_por = auth.uid(), revogado_motivo = 'vencida' where x.projeto = pr.id and x.modulo is not distinct from md and x.revogado_em is null and x.expira_em <= now();
  if exists (select 1 from pts_hml.liberacoes x where x.projeto = pr.id and x.modulo is not distinct from md and x.revogado_em is null) then return jsonb_build_object('status', 409, 'erro', 'já está liberado; para mudar, revogue e libere de novo'); end if;
  insert into pts_hml.liberacoes (projeto, modulo, codigo, repositorio, ambiente, executores, auditor, conversas, dados, motivo, liberado_por, expira_em)
    values (pr.id, md, pr.codigo, pr.repo, 'homologacao', ex, p->>'auditor', cv, p->>'dados', left(btrim(p->>'motivo'), 1000), auth.uid(), clock_timestamp() + make_interval(days => dias)) returning * into l;
  perform pts_hml.d4_liberacao_refletir();
  return jsonb_build_object('status', 201, 'liberacao', pts_hml.d4_liberacao_json(l));
end $f$;

-- o contrato que a Joana lê ANTES de perguntar. Entrada {executor, projeto, projeto_conversa, modulo}; saída como na PORTAS/1, mais "liberacao"
create function pts_hml.d4_pode(p jsonb) returns jsonb language plpgsql stable security definer set search_path to 'pts_hml', 'pg_temp' as $f$
declare ex text := p->>'executor'; pj text := p->>'projeto'; cv text := p->>'projeto_conversa'; base boolean := coalesce(p->>'projeto' in ('teste', 'sol', 'iap'), false); l jsonb; fe text; m3 text; m4 text; m6 text; em pts_hml.emissores; criar text; canal text; velha text;
begin
  select prosrc into criar from pg_proc where oid = to_regprocedure('public.pts_hml_joana(text,jsonb)'); select prosrc into canal from pg_proc where oid = to_regprocedure('public.estudio_joana(text,jsonb)');
  if not base then l := pts_hml.d4_liberacao(pj, nullif(btrim(p->>'modulo'), '')); fe := 'sistema ' || left(pj, 40) || ': ' || pts_hml.d4_fechado(pj, p->>'modulo'); end if;
  velha := case when not base and (coalesce(position('pts_hml.d4_tarefa_avaliar(' in criar), 0) = 0 or not exists (select 1 from pg_trigger g where g.tgrelid = 'pts_hml.tarefas'::regclass and g.tgname = 'd4_tarefa_liberada' and g.tgenabled in ('O', 'A'))
    or not exists (select 1 from pg_proc f where f.oid = to_regprocedure('pts_hml.criar_tarefa(text,text,jsonb,text)') and position('pts_hml.d4_r09_recusa(' in f.prosrc) > 0) or not exists (select 1 from pg_proc f where f.oid = to_regprocedure('pts_hml.registrar_evento(text,text,integer,text,timestamptz,jsonb,text)') and position('pts_hml.d4_auditor_da_tarefa(' in f.prosrc) > 0)) then 'a criação de tarefa publicada não é a de PORTAS/2' end;
  -- 3 · executor
  m3 := case when ex is null then 'executor não informado' when l is null and not ex = any(pts_hml.d4_executores('teste')) then 'a Central não aceita ' || left(ex, 40) || ' como executor'
    when l is not null and not l->'executores' ? ex then left(ex, 40) || ' não é executor na liberação do sistema ' || pj when l is not null then velha end;
  -- 4 · projeto: tudo o que a criação e o registro da entrega vão conferir
  select e.* into em from pts_hml.agentes a join pts_hml.emissores e on e.id = a.emissor and a.id = any(e.agentes) where a.id = ex;
  m4 := case when pj is null then 'projeto não informado' when not base and l is null then fe when velha is not null then velha
    when not pts_hml.projeto_hml(pj) then 'projeto ' || left(pj, 40) || ' fora da homologação da Central'
    when not exists (select 1 from pts_hml.emissores e where e.id = 'solutions-estudio' and e.ativo and pj = any(e.projetos)) then 'o emissor solutions-estudio não alcança o projeto ' || pj
    when ex is null then 'executor não informado' when em.id is null then 'nenhum emissor cadastrado para ' || left(ex, 40)
    when not em.ativo or em.expira_em <= now() then 'o emissor ' || em.id || ' está desligado ou vencido'
    when not pj = any(em.projetos) and (l is null or l->'executores' ? ex) then 'o emissor ' || em.id || ' não alcança o projeto ' || pj || ': a entrega não seria registrada'
    when l is not null and not exists (select 1 from pts_hml.agentes a join pts_hml.emissores e on e.id = a.emissor where a.id = l->>'auditor' and e.ativo and (e.expira_em is null or e.expira_em > now()) and pj = any(e.projetos)) then 'o emissor do auditor ' || (l->>'auditor') || ' está desligado, vencido ou sem alcance: a entrega ficaria sem parecer'
    when l is not null and not exists (select 1 from pts_hml.emissores e where e.pode_humano and e.ativo and pj = any(e.projetos)) then 'o operador humano não alcança o projeto ' || pj || ': o Renato não poderia aprovar nem cancelar'
    when l is not null and not exists (select 1 from pts_hml.agentes a join pts_hml.emissores e on e.id = a.emissor where a.id = 'revisor-auto' and e.ativo and (e.expira_em is null or e.expira_em > now()) and pj = any(e.projetos)) then 'o revisor-auto não alcança o projeto ' || pj || ': a tarefa não chegaria à aprovação' end;
  -- 6 · vínculo
  m6 := case when pj is null or cv is null then 'projeto ou projeto da conversa não informado' when pj = cv and base then null when base then 'conversa do projeto ' || left(cv, 40) || ' não recebe tarefa do projeto ' || pj
    when l is null then fe when not l->'conversas' ? cv then 'a liberação do sistema ' || pj || ' não vale para conversa do projeto ' || left(cv, 40)
    when pj <> cv and coalesce(position('pts_hml.d4_vinculo_missao(' in canal), 0) = 0 then 'o vínculo publicado não é o de PORTAS/2' end;
  return jsonb_strip_nulls(jsonb_build_object('contrato', 'PORTAS/2', 'executor', jsonb_build_object('aberta', m3 is null, 'motivo', m3), 'projeto', jsonb_build_object('aberta', m4 is null, 'motivo', m4),
    'vinculo', jsonb_build_object('aberta', m6 is null, 'motivo', m6), 'liberacao', l));
end $f$;
do $p$ declare r record; begin for r in select p.oid::regprocedure f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'pts_hml' and p.proname ~ '^d4_(pode|tentativa_encerrada|liberacao|liberacao_.*|tarefa_(viva|antiga|avaliar|liberada|terminou)|projetos|executores|fechado|descricao|vinculo_missao|r09_recusa|auditor_da_tarefa|internos)$' loop
  execute 'revoke all on function ' || r.f || ' from public, anon, authenticated, service_role'; end loop; end $p$;
revoke all on function public.central_liberacao(text, jsonb) from public, anon, authenticated, service_role; grant execute on function public.central_liberacao(text, jsonb) to authenticated;

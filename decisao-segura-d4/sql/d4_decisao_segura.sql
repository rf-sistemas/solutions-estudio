-- D4 · CA-1, CA-2 e CA-3 (parecer D3 9b43b2c) — PROPOSTA, NÃO APLICADA. Depende de autonomia-d4/sql/d4_central_seguro.sql (S20-1).
-- A decisão do Renato passa a valer só para o CONTEÚDO que o servidor apresentou: projeto, demanda, ordem, repositório, commit, prévia e parecer.
--   CA-2  colunas novas em pts_hml.decisoes; o texto exato (DECISAO-CONTEUDO/1) vai também no evento da cadeia e, pelo sha256 no motivo,
--         dentro da âncora e da assinatura da passkey (os formatos PTS-ANCORA/2 e PTS-DEC-PK/1 não mudam);
--   CA-3  d4_apresentacoes: selo emitido pelo servidor, vale 10 minutos, 1 uso. Conferência, decisão e custódia numa transação só;
--   CA-1  entrega ou parecer novo depois da aprovação a invalida na hora, fecha a decisão de publicação e devolve a tarefa ao ciclo.
-- "aprovada" e "publicada" sem conteúdo conferido são recusadas em QUALQUER rota (gatilho em pts_hml.eventos). Rejeitar e cancelar continuam livres.
-- ESTADOS SEPARADOS (ordem de 22/12, item 1):
--   aprovada               o Renato aprovou o conteúdo (tela ou relatório técnico);
--   publicacao_autorizada  o Renato autorizou publicar; nada foi publicado;
--   incorporada            a Central comprovou, lendo o GitHub, que o commit autorizado está no main. Ainda não é "no ar";
--   publicada              a Central comprovou, lendo o SITE, que ele entrega o conteúdo aprovado. Nenhuma das duas é decisão, e ninguém as declara.
-- INÍCIO DA PUBLICAÇÃO (ordem de 22/12, complemento): a linha em d4_inicios, gravada com a trava da tarefa, é o instante exato. Antes dela o Renato
-- pode pedir NOVO AJUSTE ou DESISTIR (d4_retiradas, com passkey); depois dela, não. Quem ganha a trava primeiro vale; o outro recebe 409.
-- pts_hml.d4_publicacao(tarefa) é a única leitura oficial desses três estados.
-- APROVAÇÃO TÉCNICA (item 3): sem tela, a prévia dá lugar ao relatório (DECISAO-CONTEUDO-TECNICO/1). Mesmo selo, mesma cadeia, mesma passkey.
-- Funções existentes que mudam: transicao_ok (reescrita) e, por troca pontual conferida, evento_coerente, registrar_evento, decidir e pts_custodia.
-- Volta: sql/d4_decisao_segura_volta.sql.
begin;
do $$ begin if to_regprocedure('pts_hml.d4_repos_do_projeto(text)') is null then raise exception 'aplique antes autonomia-d4/sql/d4_central_seguro.sql'; end if; end $$;

alter table pts_hml.decisoes add column if not exists projeto text, add column if not exists demanda text, add column if not exists ordem text,
  add column if not exists repositorio text, add column if not exists ramo text, add column if not exists commit text, add column if not exists previa text,
  add column if not exists previa_sha256 text, add column if not exists parecer_ordem text, add column if not exists parecer text,
  add column if not exists parecer_sha256 text, add column if not exists conteudo_sha256 text, add column if not exists conteudo text,
  add column if not exists relatorio text, add column if not exists relatorio_sha256 text;

create table if not exists pts_hml.d4_apresentacoes (
  id text primary key, decisao bigint not null references pts_hml.decisoes(id), tarefa text not null references pts_hml.tarefas(id), humano text not null,
  conteudo text not null, sha256 text not null, emitida_em timestamptz not null default now(), vence_em timestamptz not null,
  uso text constraint d4_uso check (uso in ('aprovada','rejeitada','publicada','publicacao_autorizada','ajuste')), uso_em timestamptz, uso_chave text unique, uso_texto text, uso_passkey jsonb);
create index if not exists d4_apresentacoes_tarefa on pts_hml.d4_apresentacoes (tarefa);
create table if not exists pts_hml.d4_invalidacoes (
  decisao bigint primary key references pts_hml.decisoes(id), tarefa text not null, motivo text not null, observado jsonb, por text not null, em timestamptz not null default now());
-- o início da publicação e, se ela não aconteceu, a interrupção
create table if not exists pts_hml.d4_inicios (
  id text primary key, tarefa text not null references pts_hml.tarefas(id), decisao bigint not null references pts_hml.decisoes(id), commit text not null, main_antes text,
  origem text not null check (origem in ('registrado','encontrado_no_main')), chave text not null unique, por text not null, em timestamptz not null default clock_timestamp());
create table if not exists pts_hml.d4_interrupcoes (inicio text primary key references pts_hml.d4_inicios(id), motivo text not null, lido jsonb not null, por text not null, em timestamptz not null default clock_timestamp());
alter table pts_hml.d4_interrupcoes add column if not exists decisao bigint;   -- preenchida quando foi o Renato que interrompeu, com assinatura (RT-2)
create table if not exists pts_hml.d4_incorporacoes (
  tarefa text primary key references pts_hml.tarefas(id), decisao bigint not null references pts_hml.decisoes(id), inicio text not null references pts_hml.d4_inicios(id), repositorio text not null, commit text not null,
  main text not null, prova jsonb not null, por text not null, em timestamptz not null default now());
create table if not exists pts_hml.d4_publicacoes (
  tarefa text primary key references pts_hml.d4_incorporacoes(tarefa), endereco text not null, sha256 text not null, prova jsonb not null, por text not null, em timestamptz not null default now());
-- novo ajuste e desistência depois da aprovação. O número da decisão é reservado aqui e só vira linha em pts_hml.decisoes quando o Renato assina
create table if not exists pts_hml.d4_retiradas (
  id text primary key, decisao bigint not null unique, tarefa text not null references pts_hml.tarefas(id), tipo text not null check (tipo in ('novo_ajuste','desistir','interromper')),
  aprovacao bigint not null references pts_hml.decisoes(id), commit text not null, humano text not null, conteudo text not null, sha256 text not null, emitida_em timestamptz not null default now(), vence_em timestamptz not null,
  uso_em timestamptz, uso_chave text unique, uso_texto text, uso_autorizacao bigint, uso_passkey jsonb, uso_leitura jsonb);   -- uso_leitura: o que o servidor conseguiu ler do main na hora (RT-3)
create index if not exists d4_retiradas_tarefa on pts_hml.d4_retiradas (tarefa);
alter table pts_hml.d4_publicacoes enable row level security;
alter table pts_hml.d4_inicios enable row level security;
alter table pts_hml.d4_interrupcoes enable row level security;
alter table pts_hml.d4_incorporacoes enable row level security;
alter table pts_hml.d4_retiradas enable row level security;
alter table pts_hml.d4_apresentacoes enable row level security;
alter table pts_hml.d4_invalidacoes enable row level security;
revoke all on pts_hml.d4_apresentacoes, pts_hml.d4_invalidacoes, pts_hml.d4_publicacoes, pts_hml.d4_inicios, pts_hml.d4_interrupcoes, pts_hml.d4_incorporacoes, pts_hml.d4_retiradas from public, anon, authenticated;

-- a apresentação só muda uma vez: quando é usada. Nada se apaga.
create or replace function pts_hml.d4_apresentacao_protegida() returns trigger language plpgsql set search_path = pts_hml, pg_temp as $$
begin
  if tg_op = 'DELETE' or old.uso is not null or new.uso is null
     or (new.id, new.decisao, new.tarefa, new.humano, new.conteudo, new.sha256, new.emitida_em, new.vence_em)
        is distinct from (old.id, old.decisao, old.tarefa, old.humano, old.conteudo, old.sha256, old.emitida_em, old.vence_em) then
    raise exception 'D4: apresentação não se altera nem se reaproveita' using errcode = '42501'; end if;
  return new;
end $$;
drop trigger if exists d4_apresentacao_protegida on pts_hml.d4_apresentacoes;
create trigger d4_apresentacao_protegida before update or delete on pts_hml.d4_apresentacoes for each row execute function pts_hml.d4_apresentacao_protegida();
drop trigger if exists d4_apresentacoes_trunc on pts_hml.d4_apresentacoes;
create trigger d4_apresentacoes_trunc before truncate on pts_hml.d4_apresentacoes for each statement execute function pts_hml.imutavel();
create or replace function pts_hml.d4_retirada_protegida() returns trigger language plpgsql set search_path = pts_hml, pg_temp as $$
begin
  if tg_op = 'DELETE' or old.uso_em is not null or new.uso_em is null or (to_jsonb(new) - array['uso_em','uso_chave','uso_texto','uso_autorizacao','uso_passkey','uso_leitura']) is distinct from (to_jsonb(old) - array['uso_em','uso_chave','uso_texto','uso_autorizacao','uso_passkey','uso_leitura']) then
    raise exception 'D4: pedido assinado não se altera nem se reaproveita' using errcode = '42501'; end if;
  return new;
end $$;
drop trigger if exists d4_retirada_protegida on pts_hml.d4_retiradas;
create trigger d4_retirada_protegida before update or delete on pts_hml.d4_retiradas for each row execute function pts_hml.d4_retirada_protegida();
drop trigger if exists d4_retiradas_trunc on pts_hml.d4_retiradas;
create trigger d4_retiradas_trunc before truncate on pts_hml.d4_retiradas for each statement execute function pts_hml.imutavel();
do $$ declare x text; begin
  foreach x in array array['d4_invalidacoes','d4_publicacoes','d4_inicios','d4_interrupcoes','d4_incorporacoes'] loop
    execute format('drop trigger if exists %1$s_imutavel on pts_hml.%1$s; create trigger %1$s_imutavel before update or delete on pts_hml.%1$s for each row execute function pts_hml.imutavel();
      drop trigger if exists %1$s_trunc on pts_hml.%1$s; create trigger %1$s_trunc before truncate on pts_hml.%1$s for each statement execute function pts_hml.imutavel()', x);
  end loop; end $$;

-- O que a Central tem HOJE para decidir nesta tarefa: a última entrega e o último parecer. Qualquer dúvida = {"erro": …}, e nada é decidido.
create or replace function pts_hml.d4_conteudo_central(p_tarefa text) returns jsonb language plpgsql stable set search_path = pts_hml, extensions, pg_temp as $$
declare t pts_hml.tarefas; o record; a record; e text[]; r text[]; n int; au jsonb;
begin
  select * into t from pts_hml.tarefas where id = p_tarefa;
  if t.id is null then return jsonb_build_object('erro', 'tarefa inexistente'); end if;
  select x.ordem_id, x.para, c.id cid, c.detalhe into o from pts_hml.ordens x join pts_hml.ordem_atividade c on c.ordem = x.id and c.fase = 'conclusao'
   where x.tarefa = p_tarefa and x.tipo = 'executar' order by c.id desc limit 1;
  if o.cid is null then return jsonb_build_object('erro', 'não há entrega registrada na Central'); end if;
  select count(distinct m), max(m) into n, e from regexp_matches(o.detalhe, '^[ \t]*ENTREGA:[ \t]*repo=([\w.-]+/[\w.-]+)[ \t]+ramo=(\S+)[ \t]+commit=([0-9a-f]{40})[ \t\r]*$', 'gn') m;
  if n <> 1 then return jsonb_build_object('erro', 'a última entrega (' || o.ordem_id || ') não traz uma única linha ENTREGA válida'); end if;
  if not (e[1] = any (pts_hml.d4_repos_do_projeto(t.projeto))) then return jsonb_build_object('erro', 'a entrega é de repositório fora do projeto ' || t.projeto); end if;
  select x.ordem_id, x.para, c.id cid, c.detalhe into a from pts_hml.ordens x join pts_hml.ordem_atividade c on c.ordem = x.id and c.fase = 'conclusao'
   where x.tarefa = p_tarefa and x.tipo = 'auditar' order by c.id desc limit 1;
  if a.cid is null then return jsonb_build_object('erro', 'não há parecer registrado na Central'); end if;
  r := regexp_match(a.detalhe, '^\s*PARECER:\s*(APROVADO|CORRIGIR)\s+ordem=(\S+)\s+commit=([0-9a-f]{40})\s+parecer=([\w.-]+/[\w.-]+@[0-9a-f]{40}/\S+)\s+sha256=([0-9a-f]{64})(?:\s|$)');
  if r is null or r[2] <> a.ordem_id then return jsonb_build_object('erro', 'o último parecer (' || a.ordem_id || ') não está vinculado à própria ordem'); end if;
  if r[1] <> 'APROVADO' then return jsonb_build_object('erro', 'o último parecer pede correção (' || a.ordem_id || ')'); end if;
  if r[3] <> e[3] or a.cid < o.cid then return jsonb_build_object('erro', 'o parecer é de outra versão: a última entrega (' || left(e[3], 7) || ') não foi aprovada pela auditoria'); end if;
  if exists (select 1 from pts_hml.ordens x where x.tarefa = p_tarefa and x.tipo = 'executar' and x.estado = 'concluida' and (x.para = a.para or pts_hml.mesmo_emissor(x.para, a.para))) then
    return jsonb_build_object('erro', 'o auditor (' || a.para || ') participou da execução'); end if;
  if a.para = 'desenvolvedor-3' and coalesce((pts_hml.cfg('d3_direto')->>'so_ed25519')::boolean, false) then
    au := public.pts_central_d4('parecer_autenticado', jsonb_build_object('codigo', a.ordem_id));
    if not coalesce((au->>'autenticado')::boolean, false) then return jsonb_build_object('erro', 'parecer do D3 sem assinatura Ed25519 válida'); end if;
  end if;
  return jsonb_build_object('tarefa', t.id, 'projeto', t.projeto, 'ordem', o.ordem_id, 'repositorio', e[1], 'ramo', e[2], 'commit', e[3],
    'parecer', jsonb_build_object('ordem', a.ordem_id, 'auditor', a.para, 'resultado', r[1], 'arquivo', r[4], 'sha256', r[5]));
end $$;

-- diferença entre o que foi decidido e o que a Central tem agora (null = igual)
create or replace function pts_hml.d4_diferenca(p_conteudo jsonb, p_central jsonb) returns text language sql immutable set search_path = pts_hml, pg_temp as $$
  select case when p_central ? 'erro' then p_central->>'erro'
    when (p_conteudo->>'tarefa', p_conteudo->>'projeto', p_conteudo->>'ordem', p_conteudo->>'repositorio', p_conteudo->>'ramo', p_conteudo->>'commit')
         is distinct from (p_central->>'tarefa', p_central->>'projeto', p_central->>'ordem', p_central->>'repositorio', p_central->>'ramo', p_central->>'commit')
      then 'o código mudou: a entrega atual é ' || (p_central->>'ordem') || ' (' || left(p_central->>'commit', 7) || ')'
    when p_conteudo->'parecer' is distinct from p_central->'parecer' then 'o parecer mudou: o atual é ' || (p_central#>>'{parecer,ordem}') end $$;

-- o que o servidor acabou de ler no GitHub × o conteúdo (null = igual)
create or replace function pts_hml.d4_diferenca_lida(c jsonb, o jsonb) returns text language sql stable set search_path = pts_hml, pg_temp as $$
  select case when o is null or jsonb_typeof(o) <> 'object' or not coalesce((o->>'em')::timestamptz between now() - interval '2 minutes' and now() + interval '1 minute', false)
      then 'sem leitura recente do servidor'
    when o->>'ponta' is distinct from c->>'commit' then 'o código mudou: o ramo está em ' || coalesce(left(o->>'ponta', 7), 'lugar nenhum')
    when c ? 'relatorio' and (o->>'relatorio_sha256' is distinct from c#>>'{relatorio,sha256}' or o->>'apresentado_sha256' is distinct from c#>>'{relatorio,apresentado_sha256}'
      or o->>'arquivos_sha256' is distinct from c#>>'{relatorio,arquivos_sha256}') then 'o relatório técnico ou os arquivos alterados mudaram'
    when not c ? 'relatorio' and (o->>'sha256' is distinct from c#>>'{previa,sha256}' or o->>'anterior_sha256' is distinct from c#>>'{previa,anterior_sha256}') then 'a prévia mudou'
    when o->>'parecer_sha256' is distinct from c#>>'{parecer,sha256}' then 'o arquivo do parecer mudou' end $$;

-- pedido de ajuste vale contra aquela versão: outra apresentação já aberta dela também não aprova mais
create or replace function pts_hml.d4_ajuste_pedido(p_tarefa text, p_commit text) returns text language sql stable set search_path = pts_hml, pg_temp as $$
  select case when exists (select 1 from pts_hml.d4_apresentacoes where tarefa = p_tarefa and uso = 'ajuste' and conteudo::jsonb->>'commit' = p_commit)
      or exists (select 1 from pts_hml.d4_retiradas where tarefa = p_tarefa and tipo = 'novo_ajuste' and uso_em is not null and commit = p_commit)
    then 'você pediu ajuste nesta versão: aguarde a nova entrega' end $$;

create or replace function pts_hml.d4_ultima_aprovacao(p_tarefa text) returns pts_hml.decisoes language sql stable set search_path = pts_hml, pg_temp as $$
  select * from pts_hml.decisoes where tarefa = p_tarefa and motivo = 'aprovacao' and decisao = 'aprovada' order by id desc limit 1 $$;

-- a publicação que já começou e não foi interrompida (null = não começou): a partir daqui não há mais volta por esta tarefa
create or replace function pts_hml.d4_inicio(p_tarefa text) returns pts_hml.d4_inicios language sql stable set search_path = pts_hml, pg_temp as $$
  select i.* from pts_hml.d4_inicios i where i.tarefa = p_tarefa and not exists (select 1 from pts_hml.d4_interrupcoes x where x.inicio = i.id) order by i.em desc limit 1 $$;

-- a aprovação ainda vale, pelo que a Central sabe AGORA? null = vale; senão, o motivo
create or replace function pts_hml.d4_vigencia_agora(p_decisao bigint) returns text language plpgsql stable set search_path = pts_hml, pg_temp as $$
declare d pts_hml.decisoes; m text;
begin
  select * into d from pts_hml.decisoes where id = p_decisao;
  if d.id is null or d.motivo <> 'aprovacao' or d.decisao is distinct from 'aprovada' then return 'não há aprovação do Renato'; end if;
  select motivo into m from pts_hml.d4_invalidacoes where decisao = d.id;
  if m is not null then return m; end if;
  if d.conteudo is null then return 'aprovação antiga, sem conteúdo registrado'; end if;
  if exists (select 1 from pts_hml.eventos v where v.tarefa = d.tarefa and v.tipo = 'teste' and v.dados->>'resultado' in ('reprovado','parcial')
       and v.seq > (select max(x.seq) from pts_hml.eventos x where x.tarefa = d.tarefa and x.dados->>'decisao' = d.id::text)) then return 'houve teste reprovado depois da aprovação'; end if;
  return pts_hml.d4_diferenca(d.conteudo::jsonb, pts_hml.d4_conteudo_central(d.tarefa));
end $$;
-- a que decide: com a publicação em curso, vale a conferência feita no início dela
create or replace function pts_hml.d4_vigencia(p_decisao bigint) returns text language sql stable set search_path = pts_hml, pg_temp as $$
  select case when (pts_hml.d4_inicio((select tarefa from pts_hml.decisoes where id = p_decisao))).id is not null and exists (select 1 from pts_hml.decisoes where id = p_decisao and motivo = 'aprovacao' and decisao = 'aprovada' and conteudo is not null)
    then (select motivo from pts_hml.d4_invalidacoes where decisao = p_decisao) else pts_hml.d4_vigencia_agora(p_decisao) end $$;
-- o que mudou DEPOIS do início (RT-9): não derruba nada, mas quem publica precisa saber
create or replace function pts_hml.d4_mudou_depois(p_tarefa text) returns text language sql stable set search_path = pts_hml, pg_temp as $$
  select case when t.estado = 'publicacao_autorizada' and (pts_hml.d4_inicio(t.id)).id is not null then coalesce(pts_hml.d4_vigencia_agora((pts_hml.d4_ultima_aprovacao(t.id)).id), 'a tarefa foi travada (' || t.bloqueio || ')') end from pts_hml.tarefas t where t.id = p_tarefa $$;
-- trava de quem decide sobre a tarefa, na MESMA ordem da rota antiga de decisão: primeiro as decisões abertas, depois a tarefa (RT-8)
create or replace function pts_hml.d4_travar(p_tarefa text) returns pts_hml.tarefas language plpgsql set search_path = pts_hml, pg_temp as $$
declare t pts_hml.tarefas;
begin
  perform 1 from pts_hml.decisoes where tarefa = p_tarefa and decidido_em is null order by id for update;
  select * into t from pts_hml.tarefas where id = p_tarefa for update;
  return t;
end $$;
-- quem publica: o Renato, ou o serviço da lista d4_publicadores, e só nas tarefas dos projetos dele (RT-5). Sem tarefa = só a lista
create or replace function pts_hml.d4_publica(p_por text, p_tarefa text) returns boolean language sql stable set search_path = pts_hml, pg_temp as $$
  select case when p_por like 'servico:%' then coalesce(pts_hml.cfg('d4_publicadores'), '[]'::jsonb) ? substr(p_por, 9)
      and exists (select 1 from pts_hml.emissores e where e.id = substr(p_por, 9) and e.ativo and (e.expira_em is null or e.expira_em > now())
                    and (p_tarefa is null or exists (select 1 from pts_hml.tarefas t where t.id = p_tarefa and t.projeto = any (e.projetos))))
    else true end $$;

-- a publicação é do MESMO conteúdo aprovado? (tela ou relatório, e a demanda)
create or replace function pts_hml.d4_mesmo_conteudo(ap pts_hml.decisoes, c jsonb) returns text language sql immutable set search_path = pts_hml, pg_temp as $$
  select case when ap.conteudo::jsonb->'previa' is distinct from c->'previa' or ap.demanda is distinct from c->>'demanda' then 'a prévia não é a aprovada'
    when ap.conteudo::jsonb->'relatorio' is distinct from c->'relatorio' then 'o relatório técnico não é o aprovado' end $$;

-- LEITURA OFICIAL dos estados de aprovação e publicação. Toda rotina deve usar esta função, nunca comparar textos por conta própria.
create or replace function pts_hml.d4_publicacao(p_tarefa text) returns jsonb language plpgsql stable set search_path = pts_hml, pg_temp as $$
declare t pts_hml.tarefas; ap pts_hml.decisoes; au pts_hml.decisoes; ini pts_hml.d4_inicios; ic pts_hml.d4_incorporacoes; pb pts_hml.d4_publicacoes; m text; e text; v_site text;
begin
  select * into t from pts_hml.tarefas where id = p_tarefa; if t.id is null then return null; end if;
  ap := pts_hml.d4_ultima_aprovacao(p_tarefa); m := pts_hml.d4_vigencia(ap.id); ini := pts_hml.d4_inicio(p_tarefa);
  select * into au from pts_hml.decisoes where tarefa = p_tarefa and motivo = 'publicacao' and decisao = 'publicacao_autorizada' and id > ap.id order by id desc limit 1;
  select * into ic from pts_hml.d4_incorporacoes where tarefa = p_tarefa; select * into pb from pts_hml.d4_publicacoes where tarefa = p_tarefa;
  v_site := pts_hml.cfg('d4_sites') ->> ap.repositorio;
  e := case when t.estado = 'publicada' then case when pb.tarefa is not null then 'publicada' else 'autorizada_antes_da_separacao' end
    when t.estado in ('incorporada','cancelada') then t.estado when t.estado not in ('aprovada','publicacao_autorizada') then 'nao_aprovada'
    when m is not null then 'invalidada' when ini.id is not null then 'publicacao_iniciada' else t.estado end;
  return jsonb_build_object('estado', e, 'aprovada_em', case when e <> 'nao_aprovada' then ap.decidido_em end, 'autorizada_em', case when e not in ('nao_aprovada','aprovada') then au.decidido_em end,
    'iniciada_em', ini.em, 'inicio_registrado', ini.origem = 'registrado', 'incorporada_em', ic.em, 'main', ic.main, 'publicada_em', pb.em,
    -- "no main" e "no site" são dois fatos, com duas provas
    'site', case when ap.id is not null then jsonb_build_object('situacao', case when pb.tarefa is not null then 'disponivel' when ap.relatorio is not null then 'nao_se_aplica' when v_site is null then 'sem_endereco' else 'nao_confirmado' end,
      'endereco', coalesce(pb.endereco, v_site), 'visto_em', pb.em) end,
    'pode_voltar', e in ('aprovada','publicacao_autorizada'), 'conteudo_no_main', ic.prova->>'conteudo_no_main', 'mudou_depois_do_inicio', pts_hml.d4_mudou_depois(p_tarefa), 'motivo_invalida', case when t.estado in ('aprovada','publicacao_autorizada') then m end);
end $$;

-- máquina de estados: aprovada → publicacao_autorizada → incorporada → publicada; as duas primeiras podem cair (→ erro) ou ser canceladas. aprovada → publicada fica
-- aqui só para a conferência de cadeias antigas; o gatilho abaixo não deixa gravar de novo
create or replace function pts_hml.transicao_ok(de text, para text) returns boolean language sql immutable set search_path = pts_hml, extensions, pg_catalog as $$
  select case
    when de in ('publicada','rejeitada','cancelada') then false
    when para = 'cancelada' then de <> 'incorporada'                                   -- só humano (conferido no registrar_evento)
    when para = 'erro' then de in ('em_execucao','executada','em_teste','aprovada','publicacao_autorizada')  -- D4 CA-1: as duas últimas só por aprovação invalidada
    when de = 'criada' then para = 'atribuida'
    when de = 'atribuida' then para = 'em_execucao'
    when de = 'em_execucao' then para = 'executada'
    when de = 'executada' then para = 'em_teste'
    when de = 'em_teste' then para = 'aguardando_aprovacao'
    when de = 'aguardando_aprovacao' then para in ('aprovada','rejeitada')
    when de = 'aprovada' then para in ('publicacao_autorizada','publicada')
    when de = 'publicacao_autorizada' then para = 'incorporada'
    when de = 'incorporada' then para = 'publicada'
    when de = 'erro' then para = 'atribuida'
    else false end $$;

-- CA-3, última barreira: vale para qualquer caminho que grave "aprovada", "publicacao_autorizada" ou "publicada"
create or replace function pts_hml.d4_decisao_exige_conteudo() returns trigger language plpgsql security definer set search_path = pts_hml, extensions, pg_temp as $$
declare para text := new.dados->>'estado'; a pts_hml.d4_apresentacoes; c jsonb; m text; ap pts_hml.decisoes; de text;
begin
  if new.tipo <> 'estado' then return new; end if;
  select estado into de from pts_hml.tarefas where id = new.tarefa;
  if para = 'erro' and de in ('aprovada','publicacao_autorizada') then
    ap := pts_hml.d4_ultima_aprovacao(new.tarefa);
    if new.por <> 'orquestrador' or not exists (select 1 from pts_hml.d4_invalidacoes where decisao = ap.id) then
      raise exception 'D4 (CA-1): tarefa aprovada só volta ao ciclo por aprovação invalidada' using errcode = '42501'; end if;
    return new;
  end if;
  if para in ('incorporada','publicada') then   -- só a comprovação do servidor, nunca uma decisão; cada uma com a sua prova
    if new.por <> 'orquestrador' or de is distinct from (case para when 'incorporada' then 'publicacao_autorizada' else 'incorporada' end) or new.dados ? 'decisao'
       or not (case para when 'incorporada' then exists (select 1 from pts_hml.d4_incorporacoes where tarefa = new.tarefa and prova = new.dados->'incorporacao')
                   else exists (select 1 from pts_hml.d4_publicacoes where tarefa = new.tarefa and prova = new.dados->'publicacao') end) then
      raise exception 'D4: "%" só comprovada pelo servidor, depois de autorizada', para using errcode = '42501'; end if;
    return new;
  end if;
  if para = 'cancelada' and (pts_hml.d4_inicio(new.tarefa)).id is not null then
    raise exception 'D4: a publicação já começou: não dá mais para cancelar por aqui' using errcode = 'P0001'; end if;
  if para not in ('aprovada','publicacao_autorizada') then return new; end if;
  if not exists (select 1 from pts_hml.decisoes where id = pts_hml.num_ou_nulo(new.dados->>'decisao')::bigint and tarefa = new.tarefa and motivo = case para when 'aprovada' then 'aprovacao' else 'publicacao' end) then
    raise exception 'D4: a decisão não autoriza "%"', para using errcode = '42501'; end if;
  select * into a from pts_hml.d4_apresentacoes where conteudo = new.dados #>> '{ancora,conteudo}' and decisao = pts_hml.num_ou_nulo(new.dados->>'decisao')::bigint
     and tarefa = new.tarefa and humano = new.por and uso is null and vence_em > now();
  if a.id is null then raise exception 'D4 (CA-3): decisão sem conteúdo apresentado e conferido; use a tela de decisão do Maestro' using errcode = 'P0001'; end if;
  if right(coalesce(new.dados->>'motivo', ''), 82) is distinct from '[conteudo sha256=' || a.sha256 || ']' or pts_hml._h(a.conteudo) <> a.sha256 then
    raise exception 'D4 (CA-3): a assinatura não cobre o conteúdo apresentado' using errcode = 'P0001'; end if;
  c := a.conteudo::jsonb;
  m := pts_hml.d4_diferenca(c, pts_hml.d4_conteudo_central(new.tarefa));
  if m is null and para = 'publicacao_autorizada' then
    ap := pts_hml.d4_ultima_aprovacao(new.tarefa); m := coalesce(pts_hml.d4_vigencia(ap.id), pts_hml.d4_mesmo_conteudo(ap, c));
  end if;
  if m is not null then raise exception 'D4 (CA-1): %', m using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists d4_decisao_exige_conteudo on pts_hml.eventos;
create trigger d4_decisao_exige_conteudo before insert on pts_hml.eventos for each row execute function pts_hml.d4_decisao_exige_conteudo();

alter table pts_hml.decisoes drop constraint if exists decisoes_decisao_check;
alter table pts_hml.decisoes add constraint decisoes_decisao_check check (decisao in ('aprovada','rejeitada','publicada','publicacao_autorizada','novo_ajuste','publicacao_interrompida','liberar_nova_tentativa','cancelada','devolvida_auditoria'));
alter table pts_hml.decisoes drop constraint if exists decisoes_motivo_check;
alter table pts_hml.decisoes add constraint decisoes_motivo_check check (motivo in ('aprovacao','publicacao','retirada','limite_tentativas','limite_custo','limite_auditoria','sem_revisor','impedimento','agente_indisponivel','agente_parado'));

-- trocas pontuais nas funções que já existem: cada trecho tem de aparecer exatamente uma vez, senão nada é aplicado
do $troca$ declare x text[]; f text; antes text; n int; begin
  foreach x slice 1 in array array[
    ['pts_hml.evento_coerente()', $a$    if para in ('aprovada','rejeitada','publicada','cancelada') and not humano then$a$, $b$    if para in ('aprovada','rejeitada','publicacao_autorizada','cancelada') and not humano then$b$],
    ['pts_hml.evento_coerente()', $a$  if humano and ((new.tipo = 'estado' and para in ('aprovada','rejeitada','publicada','cancelada'))$a$, $b$  if humano and ((new.tipo = 'estado' and para in ('aprovada','rejeitada','publicada','publicacao_autorizada','cancelada'))$b$],
    ['pts_hml.registrar_evento(text, text, int, text, timestamptz, jsonb, text)', $a$    if para in ('aprovada','rejeitada','publicada') and not humano then$a$, $b$    if para in ('aprovada','rejeitada','publicada','publicacao_autorizada') and not humano then$b$],
    ['pts_hml.decidir(bigint, text, text, text, jsonb)', $a$(d.motivo = 'publicacao' and p_resultado = 'publicada')$a$, $b$(d.motivo = 'publicacao' and p_resultado = 'publicacao_autorizada')$b$],
    ['pts_hml.decidir(bigint, text, text, text, jsonb)', $a$  if p_resultado in ('rejeitada','publicada','cancelada') then$a$, $b$  if p_resultado in ('rejeitada','publicacao_autorizada','cancelada') then$b$],
    -- a custódia guarda e devolve a palavra que a passkey assinou: no DECISAO-MAESTRO/1 ela é 'publicada', e a conferência
    -- independente precisa dela. Só esse par é aceito: assinatura de outra resposta continua acusada
    ['public.pts_custodia(text, jsonb)', $a$    if d.decisao is distinct from p->>'resultado' or$a$, $b$    if (d.decisao is distinct from p->>'resultado' and not (d.decisao = 'publicacao_autorizada' and p->>'resultado' = 'publicada')) or$b$],
    ['public.pts_custodia(text, jsonb)', $a$values (d.id, d.tarefa, d.decisao, d.por,$a$, $b$values (d.id, d.tarefa, p->>'resultado', d.por,$b$],
    ['public.pts_custodia(text, jsonb)', $a$select dd.id, dd.tarefa, dd.motivo, dd.decisao, dd.por,$a$, $b$select dd.id, dd.tarefa, dd.motivo, case when dd.decisao = 'publicacao_autorizada' and cc.resultado = 'publicada' then cc.resultado else dd.decisao end decisao, dd.decisao gravado, dd.por,$b$]
  ] loop
    f := pg_get_functiondef(x[1]::regprocedure); if position(x[3] in f) > 0 then continue; end if;
    n := (length(f) - length(replace(f, x[2], ''))) / length(x[2]); if n <> 1 then raise exception 'D4: trecho esperado aparece % vez(es) em %; a função não é a conhecida e nada foi aplicado', n, x[1]; end if;
    execute replace(f, x[2], x[3]);
  end loop;
end $troca$;

-- CA-2: as colunas da decisão são preenchidas só daqui, a partir do evento já gravado na cadeia
create or replace function pts_hml.d4_decisao_conteudo() returns trigger language plpgsql security definer set search_path = pts_hml, extensions, pg_temp as $$
declare tx text; c jsonb;
begin
  if tg_op = 'UPDATE' and old.decidido_em is null and new.decidido_em is not null then
    select dados #>> '{ancora,conteudo}' into tx from pts_hml.eventos where tarefa = new.tarefa and dados->>'decisao' = new.id::text and dados->>'resultado' = new.decisao order by seq desc limit 1;
    if new.decisao = 'publicada' then raise exception 'D4: decisão não publica; o resultado é publicacao_autorizada' using errcode = 'P0001'; end if;
    if tx is null and (new.decisao in ('aprovada','publicacao_autorizada') or new.motivo = 'retirada') then raise exception 'D4 (CA-2): decisão sem conteúdo' using errcode = 'P0001'; end if;
    c := tx::jsonb;
  end if;
  new.projeto := c->>'projeto'; new.demanda := c->>'demanda'; new.ordem := c->>'ordem'; new.repositorio := c->>'repositorio'; new.ramo := c->>'ramo'; new.commit := c->>'commit';
  new.previa := c#>>'{previa,id}'; new.previa_sha256 := c#>>'{previa,sha256}'; new.parecer_ordem := c#>>'{parecer,ordem}'; new.parecer := c#>>'{parecer,arquivo}';
  new.parecer_sha256 := c#>>'{parecer,sha256}'; new.conteudo := tx; new.conteudo_sha256 := pts_hml._h(tx);
  new.relatorio := c#>>'{relatorio,id}'; new.relatorio_sha256 := c#>>'{relatorio,sha256}';
  return new;
end $$;
drop trigger if exists d4_decisao_conteudo on pts_hml.decisoes;
create trigger d4_decisao_conteudo before insert or update on pts_hml.decisoes for each row execute function pts_hml.d4_decisao_conteudo();

-- CA-1: derruba a aprovação, fecha a decisão de publicação e devolve a tarefa ao ciclo (não é decisão humana; fica registrado quem e por quê)
create or replace function pts_hml.d4_invalidar(p_decisao bigint, p_motivo text, p_observado jsonb, p_por text) returns void language plpgsql set search_path = pts_hml, extensions, pg_temp as $$
declare d pts_hml.decisoes; t pts_hml.tarefas;
begin
  select * into d from pts_hml.decisoes where id = p_decisao;
  select * into t from pts_hml.tarefas where id = d.tarefa for update;
  if t.estado not in ('aprovada','publicacao_autorizada') or (pts_hml.d4_inicio(d.tarefa)).id is not null then return; end if;
  insert into pts_hml.d4_invalidacoes (decisao, tarefa, motivo, observado, por) values (d.id, d.tarefa, p_motivo, p_observado, p_por) on conflict do nothing;
  update pts_hml.decisoes set decidido_em = now(), decisao = 'devolvida_auditoria', por = 'orquestrador' where tarefa = d.tarefa and motivo = 'publicacao' and decidido_em is null;
  perform pts_hml._gravar(d.tarefa, 'estado', jsonb_build_object('estado','erro','obs','aprovação ' || d.id || ' invalidada: ' || p_motivo), 'orquestrador', 'solutions-estudio', now(), null);
  update pts_hml.tarefas set estado = 'erro' where id = d.tarefa;
  if t.bloqueio is null then
    perform pts_hml._gravar(d.tarefa, 'estado', jsonb_build_object('estado','atribuida','obs','nova versão precisa de teste, parecer e decisão'), 'orquestrador', 'solutions-estudio', now(), null);
    update pts_hml.tarefas set estado = 'atribuida' where id = d.tarefa;
    insert into pts_hml.caixa (agente, tarefa, motivo, dados) values (t.executor, d.tarefa, 'corrigir', jsonb_build_object('origem', 'aprovacao_invalidada', 'decisao', d.id, 'motivo', p_motivo));
  end if;
end $$;

-- entrega ou parecer novo: espera a decisão em curso (trava da tarefa) e confere se a aprovação ainda vale
create or replace function pts_hml.d4_conclusao_confere_aprovacao() returns trigger language plpgsql security definer set search_path = pts_hml, extensions, pg_temp as $$
declare o pts_hml.ordens; est text; d pts_hml.decisoes; m text;
begin
  select * into o from pts_hml.ordens where id = new.ordem;
  if o.tarefa is null or o.tipo not in ('executar','auditar') then return null; end if;
  est := (pts_hml.d4_travar(o.tarefa)).estado;
  if est in ('aprovada','publicacao_autorizada') then
    d := pts_hml.d4_ultima_aprovacao(o.tarefa); m := pts_hml.d4_vigencia(d.id);
    if m is not null then perform pts_hml.d4_invalidar(d.id, m, jsonb_build_object('ordem', o.ordem_id), 'central'); end if;
  end if;
  return null;
end $$;
drop trigger if exists d4_conclusao_confere_aprovacao on pts_hml.ordem_atividade;
create trigger d4_conclusao_confere_aprovacao after insert on pts_hml.ordem_atividade for each row when (new.fase = 'conclusao') execute function pts_hml.d4_conclusao_confere_aprovacao();

-- RT-6: o pedido do Renato acompanha o item de trabalho até sair a nova versão, mesmo que a tarefa estivesse travada na hora do pedido
create or replace function pts_hml.d4_caixa_leva_ajuste() returns trigger language plpgsql security definer set search_path = pts_hml, extensions, pg_temp as $$
declare rt pts_hml.d4_retiradas;
begin
  select * into rt from pts_hml.d4_retiradas where tarefa = new.tarefa and tipo = 'novo_ajuste' and uso_em is not null order by uso_em desc limit 1;
  if rt.id is null or new.agente is distinct from (select executor from pts_hml.tarefas where id = new.tarefa)
     or exists (select 1 from pts_hml.ordens o join pts_hml.ordem_atividade a on a.ordem = o.id where o.tarefa = new.tarefa and o.tipo = 'executar' and a.fase = 'conclusao' and a.em > rt.uso_em) then return new; end if;
  new.dados := coalesce(new.dados, '{}'::jsonb) || jsonb_build_object('ajuste_pedido', jsonb_build_object('texto', rt.uso_texto, 'commit', rt.commit, 'decisao', rt.decisao, 'em', rt.uso_em));
  return new;
end $$;
drop trigger if exists d4_caixa_leva_ajuste on pts_hml.caixa;
create trigger d4_caixa_leva_ajuste before insert on pts_hml.caixa for each row when (new.motivo in ('executar','corrigir')) execute function pts_hml.d4_caixa_leva_ajuste();

-- ---------- porta única da Edge (só service_role) ----------
-- por que não dá para voltar atrás nesta aprovação (null = dá)
create or replace function pts_hml.d4_retirada_impedida(p_tarefa text, p_aprovacao bigint, p_tipo text, p_inicio text) returns text language plpgsql stable set search_path = pts_hml, extensions, pg_temp as $$
declare t pts_hml.tarefas; m text; ini pts_hml.d4_inicios;
begin
  select * into t from pts_hml.tarefas where id = p_tarefa; ini := pts_hml.d4_inicio(p_tarefa);
  if p_tipo = 'interromper' then   -- RT-2: a saída do Renato quando quem publica parou e a chave do início se perdeu
    if ini.id is null then return 'não há publicação em curso'; end if;
    if t.estado <> 'publicacao_autorizada' then return 'a versão já foi incorporada ao main'; end if;
    if p_inicio is not null and p_inicio <> ini.id then return 'a publicação em curso não é mais a que você viu'; end if;
    return null;
  end if;
  if ini.id is not null or t.estado in ('incorporada','publicada') then return 'a publicação já começou'; end if;
  if t.estado = 'aguardando_aprovacao' then return 'ainda não há aprovação: use pedir_ajuste ou rejeitar'; end if;
  if t.estado not in ('aprovada','publicacao_autorizada') then return 'não há aprovação valendo nesta tarefa (' || t.estado || ')'; end if;
  if p_aprovacao is distinct from (pts_hml.d4_ultima_aprovacao(p_tarefa)).id then return 'esta aprovação não é a atual'; end if;
  m := pts_hml.d4_vigencia(p_aprovacao); if m is not null then return 'esta aprovação não vale mais: ' || m; end if;
  return null;
end $$;

create or replace function public.pts_decisao_d4(op text, p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path = pts_hml, extensions, pg_temp as $$
declare a pts_hml.d4_apresentacoes; d pts_hml.decisoes; ap pts_hml.decisoes; t pts_hml.tarefas; c jsonb; o jsonb := p->'observado'; r jsonb; m text; v_id text; tx text; pv jsonb; v_res text; ini pts_hml.d4_inicios; rt pts_hml.d4_retiradas; n bigint;
begin
  if op = 'atual' then
    select * into d from pts_hml.decisoes where tarefa = p->>'tarefa' and motivo in ('aprovacao','publicacao') and decidido_em is null order by id desc limit 1;
    ap := pts_hml.d4_ultima_aprovacao(p->>'tarefa');
    return jsonb_build_object('central', pts_hml.d4_conteudo_central(p->>'tarefa'), 'decisao', d.id, 'finalidade', d.motivo, 'estado', (select estado from pts_hml.tarefas where id = p->>'tarefa'), 'inicio', to_jsonb((pts_hml.d4_inicio(p->>'tarefa')).id), 'site', pts_hml.cfg('d4_sites') ->> ap.repositorio,
      'publica', case when p ? 'emissor' then pts_hml.d4_publica('servico:' || (p->>'emissor'), (select id from pts_hml.tarefas where id = p->>'tarefa')) end, 'bloqueio', (select bloqueio from pts_hml.tarefas where id = p->>'tarefa'),
      'retiradas', (select jsonb_agg(x) from (select tipo, repositorio, commit from (select rt2.tipo, rt2.conteudo::jsonb->>'repositorio' repositorio, rt2.commit, max(rt2.uso_em) em from pts_hml.d4_retiradas rt2 where rt2.tarefa = p->>'tarefa' and rt2.uso_em is not null and rt2.tipo <> 'interromper' group by 1, 2, 3) y order by em desc limit 5) x),
      'aprovacao', case when ap.id is not null then jsonb_build_object('decisao', ap.id, 'conteudo', ap.conteudo::jsonb, 'motivo_invalida', pts_hml.d4_vigencia(ap.id)) end);

  elsif op = 'apresentar' then
    t := pts_hml.d4_travar(p->>'tarefa');
    if t.id is null then return jsonb_build_object('status',404,'erro','tarefa inexistente'); end if;
    if not pts_hml.e_humano(p->>'humano') then return jsonb_build_object('status',403,'erro','só o Renato decide'); end if;
    if coalesce(p->>'demanda','') !~ '^[A-Za-z0-9][A-Za-z0-9._-]{2,79}$' then return jsonb_build_object('status',422,'erro','demanda inválida'); end if;
    c := pts_hml.d4_conteudo_central(t.id);
    if c ? 'erro' then return jsonb_build_object('status',409,'erro',c->>'erro'); end if;
    select * into d from pts_hml.decisoes where tarefa = t.id and motivo in ('aprovacao','publicacao') and decidido_em is null order by id desc limit 1;
    if d.id is null then return jsonb_build_object('status',409,'erro','não há decisão aberta para esta tarefa (' || t.estado || ')'); end if;
    if exists (select 1 from pts_hml.decisoes x where x.conteudo is not null and ((x.demanda = p->>'demanda' and x.tarefa <> t.id) or (x.tarefa = t.id and x.demanda <> p->>'demanda'))) then
      return jsonb_build_object('status',409,'erro','a demanda ' || (p->>'demanda') || ' não é a desta tarefa'); end if;
    if o ? 'relatorio' then
      pv := jsonb_build_object('arquivo', o->>'relatorio', 'sha256', o->>'relatorio_sha256', 'base', o->>'base', 'apresentado_sha256', o->>'apresentado_sha256', 'arquivos', (o->>'arquivos')::int, 'arquivos_sha256', o->>'arquivos_sha256');
      if o ? 'tela' or coalesce(pv->>'sha256','') !~ '^[0-9a-f]{64}$' or coalesce(pv->>'apresentado_sha256','') !~ '^[0-9a-f]{64}$' or coalesce(pv->>'arquivos_sha256','') !~ '^[0-9a-f]{64}$' or coalesce(pv->>'base','') !~ '^[0-9a-f]{40}$'
         or coalesce(pv->>'arquivo','') = '' or coalesce((o->>'arquivos')::int, 0) < 1 then return jsonb_build_object('status',422,'erro','relatório técnico incompleto'); end if;
      pv := pv || jsonb_build_object('id', 'REL-' || left(pts_hml._h((c->>'repositorio') || ' ' || (c->>'commit') || ' ' || pv::text), 32));
      c := c || jsonb_build_object('formato', 'DECISAO-CONTEUDO-TECNICO/1', 'relatorio', pv);
    else
    pv := jsonb_build_object('tela', o->>'tela', 'largura', (o->>'largura')::int, 'base', o->>'base', 'sha256', o->>'sha256', 'anterior_sha256', o->>'anterior_sha256');
    if coalesce(pv->>'sha256','') !~ '^[0-9a-f]{64}$' or coalesce(pv->>'base','') !~ '^[0-9a-f]{40}$' or coalesce(pv->>'tela','') = '' or pv->>'largura' is null then
      return jsonb_build_object('status',422,'erro','prévia incompleta'); end if;
    pv := pv || jsonb_build_object('id', 'PRV-' || left(pts_hml._h((c->>'repositorio') || ' ' || (c->>'commit') || ' ' || pv::text), 32));
    c := c || jsonb_build_object('formato', 'DECISAO-CONTEUDO/1', 'previa', pv);
    end if;
    c := c || jsonb_build_object('finalidade', d.motivo, 'decisao', d.id, 'demanda', p->>'demanda', 'humano', p->>'humano');
    m := pts_hml.d4_diferenca_lida(c, o);
    if m is not null then return jsonb_build_object('status',409,'erro',m); end if;
    m := case when d.motivo = 'aprovacao' then pts_hml.d4_ajuste_pedido(t.id, c->>'commit') end;
    if m is not null then return jsonb_build_object('status',409,'erro',m); end if;
    if d.motivo = 'publicacao' then
      ap := pts_hml.d4_ultima_aprovacao(t.id); m := coalesce(pts_hml.d4_vigencia(ap.id), pts_hml.d4_mesmo_conteudo(ap, c));
      if m is not null then return jsonb_build_object('status',409,'erro',m); end if;
    end if;
    v_id := 'APR-' || encode(extensions.gen_random_bytes(16), 'hex');
    tx := (c || jsonb_build_object('apresentacao', v_id, 'emitida_em', now(), 'vence_em', now() + interval '10 minutes'))::text;
    insert into pts_hml.d4_apresentacoes (id, decisao, tarefa, humano, conteudo, sha256, vence_em) values (v_id, d.id, t.id, p->>'humano', tx, pts_hml._h(tx), now() + interval '10 minutes');
    return jsonb_build_object('status',201,'apresentacao',v_id,'decisao',d.id,'finalidade',d.motivo,'conteudo',tx::jsonb,'conteudo_sha256',pts_hml._h(tx),'vence_em',now() + interval '10 minutes');

  elsif op = 'apresentacao' then   -- leitura para a Edge conferir antes de decidir; diz também se a chave já foi usada
    select * into a from pts_hml.d4_apresentacoes where id = p->>'id';
    if a.id is null then return jsonb_build_object('status',404,'erro','apresentação inexistente'); end if;
    if a.humano is distinct from p->>'humano' then return jsonb_build_object('status',403,'erro','a apresentação é de outra pessoa'); end if;
    if a.uso is not null then
      if a.uso_chave = p->>'chave' and a.uso = p->>'resultado' and a.uso_texto = p->>'texto' then return jsonb_build_object('status',200,'repetida',true,'decisao',a.decisao,'resultado',a.uso,'em',a.uso_em); end if;
      return jsonb_build_object('status',409,'erro','esta apresentação já foi usada (' || a.uso || ')'); end if;
    if a.vence_em <= now() then return jsonb_build_object('status',409,'erro','a apresentação venceu (vale 10 minutos): abra a prévia de novo'); end if;
    return jsonb_build_object('status',200,'decisao',a.decisao,'tarefa',a.tarefa,'conteudo',a.conteudo::jsonb,'conteudo_sha256',a.sha256,'executor',(select executor from pts_hml.tarefas where id = a.tarefa));

  elsif op = 'decidir' then   -- conferência + decisão + custódia na MESMA transação
    -- a palavra assinada para autorizar é 'publicada' no DECISAO-MAESTRO/1 (não muda para o D8); o que fica gravado é sempre publicacao_autorizada
    v_res := case p->>'resultado' when 'publicada' then 'publicacao_autorizada' else p->>'resultado' end;
    select x.tarefa into v_id from pts_hml.d4_apresentacoes x where x.id = p->>'apresentacao';
    t := pts_hml.d4_travar(v_id);   -- entrega, parecer e outra decisão desta tarefa esperam aqui
    r := public.pts_decisao_d4('apresentacao', jsonb_build_object('id', p->>'apresentacao', 'humano', p->>'por', 'chave', p->>'chave', 'resultado', p->>'resultado', 'texto', p->>'texto'));
    if (r->>'status')::int <> 200 or r ? 'repetida' then return r; end if;
    select * into a from pts_hml.d4_apresentacoes where id = p->>'apresentacao'; c := a.conteudo::jsonb;
    if coalesce(p->>'chave','') = '' or jsonb_typeof(p->'passkey') is distinct from 'object' then return jsonb_build_object('status',428,'erro','falta a chave do envio ou a assinatura da passkey'); end if;
    if exists (select 1 from pts_hml.d4_apresentacoes where uso_chave = p->>'chave') then return jsonb_build_object('status',409,'erro','a chave deste envio já foi usada em outra decisão'); end if;
    if not coalesce((c->>'finalidade' = 'aprovacao' and p->>'resultado' in ('aprovada','rejeitada','ajuste')) or (c->>'finalidade' = 'publicacao' and p->>'resultado' = case when c ? 'relatorio' then 'publicacao_autorizada' else 'publicada' end), false) then
      return jsonb_build_object('status',422,'erro','esta apresentação não serve para "' || coalesce(p->>'resultado','?') || '"'); end if;
    -- autorizar fecha as outras decisões abertas: com a tarefa travada, a do limite se perderia e nada mais a destravaria (RT-6)
    if c->>'finalidade' = 'publicacao' and p->>'resultado' in ('publicada','publicacao_autorizada') and (select bloqueio from pts_hml.tarefas where id = a.tarefa) is not null then return jsonb_build_object('status',409,'erro','a tarefa está travada: decida primeiro o limite que a travou'); end if;
    m := coalesce(pts_hml.d4_diferenca_lida(c, o), pts_hml.d4_diferenca(c, pts_hml.d4_conteudo_central(a.tarefa)));
    if m is null and p->>'resultado' = 'aprovada' then m := pts_hml.d4_ajuste_pedido(a.tarefa, c->>'commit'); end if;
    if m is not null then return jsonb_build_object('status',409,'erro',m); end if;
    if p->>'motivo' is distinct from ltrim(coalesce(p->>'texto','') || ' [conteudo sha256=' || a.sha256 || ']') then return jsonb_build_object('status',422,'erro','o motivo assinado não traz o conteúdo'); end if;
    if p->>'resultado' = 'ajuste' then
      if not exists (select 1 from pts_hml.decisoes where id = a.decisao and decidido_em is null) then return jsonb_build_object('status',409,'erro','decisão já tomada'); end if;
      r := pts_hml.mensagem_humana(a.tarefa, p->>'por', t.executor, p->>'mensagem', p->'mensagem_assinatura');
    else r := pts_hml.decidir(a.decisao, v_res, p->>'por', p->>'motivo', (p->'ancora') || jsonb_build_object('conteudo', a.conteudo, 'assinado', p->>'resultado')); end if;
    if (r->>'status')::int <> 201 then return r; end if;
    update pts_hml.d4_apresentacoes set uso = p->>'resultado', uso_em = now(), uso_chave = p->>'chave', uso_texto = coalesce(p->>'texto',''), uso_passkey = p->'passkey' where id = a.id;
    if p->>'resultado' <> 'ajuste' and (public.pts_custodia('gravar', jsonb_build_object('decisao', a.decisao, 'resultado', p->>'resultado', 'por', p->>'por', 'motivo', p->>'motivo',
         'em', p->>'passkey_em', 'impressao', p->>'impressao', 'passkey', p->'passkey'))->>'status')::int <> 201 then raise exception 'custódia não gravada' using errcode = 'P0001'; end if;
    return r || jsonb_build_object('decisao', a.decisao, 'resultado', p->>'resultado', 'conteudo_sha256', a.sha256);

  elsif op = 'conferir' then   -- a aprovação ainda vale? Se não, cai agora
    t := pts_hml.d4_travar(p->>'tarefa');
    ap := pts_hml.d4_ultima_aprovacao(t.id);
    if ap.id is null then return jsonb_build_object('status',404,'erro','não há aprovação nesta tarefa'); end if;
    m := pts_hml.d4_vigencia(ap.id);
    if m is null and (pts_hml.d4_inicio(t.id)).id is null then m := pts_hml.d4_diferenca_lida(ap.conteudo::jsonb, o);
      if m = 'sem leitura recente do servidor' then return jsonb_build_object('status',503,'erro',m); end if; end if;
    if m is not null then perform pts_hml.d4_invalidar(ap.id, m, o, coalesce(p->>'por','central')); end if;
    return jsonb_build_object('status',200,'decisao',ap.id,'vigente',m is null,'motivo',m,'estado',(select estado from pts_hml.tarefas where id = t.id),'publicacao',pts_hml.d4_publicacao(t.id));

  -- ---------- novo ajuste e desistência, depois da aprovação e antes do início da publicação ----------
  elsif op = 'retirada_apresentar' then
    t := pts_hml.d4_travar(p->>'tarefa');
    if t.id is null then return jsonb_build_object('status',404,'erro','tarefa inexistente'); end if;
    if not pts_hml.e_humano(p->>'humano') then return jsonb_build_object('status',403,'erro','só o Renato decide'); end if;
    if coalesce(p->>'tipo','') not in ('novo_ajuste','desistir','interromper') then return jsonb_build_object('status',422,'erro','tipo inválido'); end if;
    ap := pts_hml.d4_ultima_aprovacao(t.id); m := pts_hml.d4_retirada_impedida(t.id, ap.id, p->>'tipo', null); ini := pts_hml.d4_inicio(t.id);
    if m is not null then return jsonb_build_object('status',409,'erro',m); end if;
    c := ap.conteudo::jsonb; n := nextval(pg_get_serial_sequence('pts_hml.decisoes', 'id')); v_id := 'RET-' || encode(extensions.gen_random_bytes(16), 'hex');
    tx := jsonb_build_object('formato','RETIRADA-CONTEUDO/1','retirada',v_id,'tipo',p->>'tipo','decisao',n,'tarefa',t.id,'projeto',c->>'projeto','demanda',c->>'demanda','ordem',c->>'ordem','repositorio',c->>'repositorio','ramo',c->>'ramo','commit',c->>'commit',
      'aprovacao', ap.id, 'aprovacao_conteudo_sha256', ap.conteudo_sha256, 'autorizacao', (select max(id) from pts_hml.decisoes where tarefa = t.id and motivo = 'publicacao' and decisao = 'publicacao_autorizada' and id > ap.id), 'humano', p->>'humano',
      'inicio', case when p->>'tipo' = 'interromper' then ini.id end, 'iniciada_em', case when p->>'tipo' = 'interromper' then ini.em end, 'iniciada_por', case when p->>'tipo' = 'interromper' then ini.por end,
      'efeito', case p->>'tipo' when 'interromper' then 'Confirmo que quem publica parou e que não há junção em andamento. O início registrado deixa de valer e nada é publicado por ele. A aprovação e a autorização continuam, se nada mudou; depois disso posso desistir, pedir novo ajuste ou deixar publicar de novo.' when 'desistir' then 'A aprovação e a autorização desta versão deixam de valer, nada será publicado e a tarefa é encerrada. O histórico fica guardado.'
        else 'A aprovação e a autorização desta versão deixam de valer e ela não será publicada. O executor recebe o pedido e prepara outra. O histórico fica guardado.' end,
      'emitida_em', now(), 'vence_em', now() + interval '10 minutes')::text;
    insert into pts_hml.d4_retiradas (id, decisao, tarefa, tipo, aprovacao, commit, humano, conteudo, sha256, vence_em) values (v_id, n, t.id, p->>'tipo', ap.id, c->>'commit', p->>'humano', tx, pts_hml._h(tx), now() + interval '10 minutes');
    return jsonb_build_object('status',201,'retirada',v_id,'tipo',p->>'tipo','decisao',n,'conteudo_texto',tx,'conteudo',tx::jsonb,'conteudo_sha256',pts_hml._h(tx),'vence_em',now() + interval '10 minutes');

  elsif op = 'retirada' then   -- leitura para a Edge; diz também se este envio já foi gravado
    select * into rt from pts_hml.d4_retiradas where id = p->>'id';
    if rt.id is null then return jsonb_build_object('status',404,'erro','pedido inexistente'); end if;
    if rt.humano is distinct from p->>'humano' then return jsonb_build_object('status',403,'erro','o pedido é de outra pessoa'); end if;
    if rt.uso_em is not null then
      if rt.uso_chave = p->>'chave' and rt.uso_texto = p->>'texto' and rt.tipo = p->>'tipo' then return jsonb_build_object('status',200,'repetida',true,'tipo',rt.tipo,'decisao',rt.decisao,'em',rt.uso_em); end if;
      return jsonb_build_object('status',409,'erro','este pedido já foi registrado'); end if;
    if rt.vence_em <= now() then return jsonb_build_object('status',409,'erro','o pedido venceu (vale 10 minutos): abra de novo'); end if;
    m := pts_hml.d4_retirada_impedida(rt.tarefa, rt.aprovacao, rt.tipo, rt.conteudo::jsonb->>'inicio'); if m is not null then return jsonb_build_object('status',409,'erro',m); end if;
    return jsonb_build_object('status',200,'decisao',rt.decisao,'tarefa',rt.tarefa,'tipo',rt.tipo,'conteudo',rt.conteudo::jsonb,'conteudo_sha256',rt.sha256);

  elsif op = 'retirar' then   -- disputa a MESMA trava que 'iniciar': só um dos dois acontece
    select x.tarefa into v_id from pts_hml.d4_retiradas x where x.id = p->>'retirada';
    t := pts_hml.d4_travar(v_id);
    r := public.pts_decisao_d4('retirada', jsonb_build_object('id', p->>'retirada', 'humano', p->>'por', 'chave', p->>'chave', 'texto', p->>'texto', 'tipo', p->>'tipo'));
    if (r->>'status')::int <> 200 or r ? 'repetida' then return r; end if;
    select * into rt from pts_hml.d4_retiradas where id = p->>'retirada';
    if rt.tipo is distinct from p->>'tipo' then return jsonb_build_object('status',422,'erro','este pedido é de outro tipo'); end if;
    if coalesce(p->>'chave','') = '' or jsonb_typeof(p->'passkey') is distinct from 'object' then return jsonb_build_object('status',428,'erro','falta a chave do envio ou a assinatura da passkey'); end if;
    if exists (select 1 from pts_hml.d4_retiradas where uso_chave = p->>'chave') then return jsonb_build_object('status',409,'erro','a chave deste envio já foi usada em outro pedido'); end if;
    if rt.tipo <> 'desistir' and length(coalesce(p->>'texto','')) < 5 then return jsonb_build_object('status',422,'erro',case rt.tipo when 'novo_ajuste' then 'descreva o ajuste (5 a 1500 letras)' else 'diga por que a publicação foi interrompida (5 a 1500 letras)' end); end if;
    if p->>'motivo' is distinct from ltrim(coalesce(p->>'texto','') || ' [conteudo sha256=' || rt.sha256 || ']') then return jsonb_build_object('status',422,'erro','o motivo assinado não traz o conteúdo'); end if;
    if not coalesce((o->>'em')::timestamptz between now() - interval '2 minutes' and now() + interval '1 minute', false) then return jsonb_build_object('status',503,'erro','sem leitura recente do servidor'); end if;
    if o->'no_main' = 'true'::jsonb or o->'conteudo_no_main' = 'true'::jsonb then return jsonb_build_object('status',409,'erro','esta versão já está no main'); end if;
    if rt.tipo = 'interromper' and o->'no_main' is distinct from 'false'::jsonb then return jsonb_build_object('status',503,'erro','não consegui conferir o main: nada foi registrado'); end if;
    v_res := case rt.tipo when 'desistir' then 'cancelada' when 'interromper' then 'publicacao_interrompida' else 'novo_ajuste' end;
    m := case rt.tipo when 'desistir' then 'o Renato desistiu da alteração' when 'interromper' then 'o Renato interrompeu a publicação' else 'novo ajuste pedido pelo Renato' end || case when coalesce(p->>'texto','') <> '' then ': ' || (p->>'texto') else '' end;
    select max(id) into n from pts_hml.decisoes where tarefa = t.id and motivo = 'publicacao' and decisao = 'publicacao_autorizada' and id > rt.aprovacao;
    pv := (p->'ancora') || jsonb_build_object('conteudo', rt.conteudo, 'assinado', v_res);
    insert into pts_hml.decisoes (id, tarefa, motivo, detalhe) overriding system value values (rt.decisao, t.id, 'retirada', rt.tipo || ' da aprovação ' || rt.aprovacao);
    if rt.tipo = 'desistir' then   -- a tarefa se encerra; a aprovação e a autorização ficam no histórico, marcadas
      insert into pts_hml.d4_invalidacoes (decisao, tarefa, motivo, observado, por) values (rt.aprovacao, t.id, m, jsonb_build_object('retirada', rt.id, 'leitura', o), p->>'por');
      update pts_hml.decisoes set decidido_em = now(), decisao = 'devolvida_auditoria', por = 'orquestrador' where tarefa = t.id and id <> rt.decisao and decidido_em is null;   -- todas as abertas, em nome da Central: nenhuma pode aparecer como decisão do Renato sem assinatura
      r := pts_hml.decidir(rt.decisao, 'cancelada', p->>'por', p->>'motivo', pv);
      if (r->>'status')::int <> 201 then raise exception 'desistência não gravada: %', r->>'erro' using errcode = 'P0001'; end if;
    else   -- a assinatura do Renato entra na cadeia antes da queda que ela causa
      perform pts_hml._gravar(t.id, 'nota', jsonb_build_object('texto', m, 'decisao', rt.decisao, 'resultado', v_res, 'motivo', p->>'motivo', 'ancora', pv), p->>'por', 'solutions-estudio-operador', now(), null);
      update pts_hml.decisoes set decidido_em = now(), decisao = v_res, por = p->>'por' where id = rt.decisao;
      if rt.tipo = 'novo_ajuste' then perform pts_hml.d4_invalidar(rt.aprovacao, m, jsonb_build_object('retirada', rt.id, 'leitura', o), p->>'por');
      else
        insert into pts_hml.d4_interrupcoes (inicio, motivo, lido, por, decisao) values (rt.conteudo::jsonb->>'inicio', p->>'texto', o, p->>'por', rt.decisao);
        tx := pts_hml.d4_vigencia(rt.aprovacao);   -- o que mudou enquanto a publicação corria passa a contar agora
        if tx is not null then perform pts_hml.d4_invalidar(rt.aprovacao, tx, o, 'central'); end if;
      end if;
    end if;
    update pts_hml.d4_retiradas set uso_em = now(), uso_chave = p->>'chave', uso_texto = coalesce(p->>'texto',''), uso_autorizacao = n, uso_passkey = p->'passkey', uso_leitura = o where id = rt.id;
    if (public.pts_custodia('gravar', jsonb_build_object('decisao', rt.decisao, 'resultado', v_res, 'por', p->>'por', 'motivo', p->>'motivo', 'em', p->>'passkey_em', 'impressao', p->>'impressao', 'passkey', p->'passkey'))->>'status')::int <> 201 then
      raise exception 'custódia não gravada' using errcode = 'P0001'; end if;
    return jsonb_build_object('status',201,'tipo',rt.tipo,'decisao',rt.decisao,'aprovacao',rt.aprovacao,'autorizacao',n,'conteudo_sha256',rt.sha256,'estado',(select estado from pts_hml.tarefas where id = t.id));

  -- ---------- publicação: início, interrupção e as duas comprovações ----------
  elsif op = 'iniciar' then   -- O INSTANTE EXATO do início é esta linha gravada, com a trava da tarefa. Sem ela ninguém junta nada
    t := pts_hml.d4_travar(p->>'tarefa');
    if t.id is null then return jsonb_build_object('status',404,'erro','tarefa inexistente'); end if;
    if not pts_hml.d4_publica(p->>'por', t.id) then return jsonb_build_object('status',403,'erro','este serviço não publica tarefas deste projeto'); end if;
    if coalesce(p->>'chave','') !~ '^[A-Za-z0-9_.:-]{8,100}$' then return jsonb_build_object('status',422,'erro','chave inválida'); end if;
    ini := pts_hml.d4_inicio(t.id);
    if ini.id is not null and ini.chave = p->>'chave' and ini.por = p->>'por' then return jsonb_build_object('status',200,'repetida',true,'inicio',ini.id,'commit',ini.commit,'main_antes',ini.main_antes,'iniciada_em',ini.em) || case when pts_hml.d4_mudou_depois(t.id) is not null then jsonb_build_object('alerta','mudou depois do início: ' || pts_hml.d4_mudou_depois(t.id) || '. Se ainda não juntou, interrompa e avise a coordenação') else '{}'::jsonb end; end if;
    if ini.id is not null then return jsonb_build_object('status',409,'erro','a publicação já começou (' || ini.id || ')'); end if;
    if exists (select 1 from pts_hml.d4_inicios where chave = p->>'chave') then return jsonb_build_object('status',409,'erro','esta chave já foi usada em outro início'); end if;
    if t.estado <> 'publicacao_autorizada' then return jsonb_build_object('status',409,'erro',case t.estado when 'aprovada' then 'a publicação ainda não foi autorizada' when 'cancelada' then 'o Renato desistiu desta alteração, ou ela foi cancelada' else 'não há publicação autorizada (' || t.estado || ')' end); end if;
    if t.bloqueio is not null then return jsonb_build_object('status',409,'erro','a tarefa está travada (' || t.bloqueio || '): a publicação espera a decisão do Renato'); end if;
    ap := pts_hml.d4_ultima_aprovacao(t.id); c := ap.conteudo::jsonb; m := coalesce(pts_hml.d4_vigencia(ap.id), pts_hml.d4_diferenca_lida(c, o));
    if m = 'sem leitura recente do servidor' then return jsonb_build_object('status',503,'erro',m); end if;
    if m is not null then perform pts_hml.d4_invalidar(ap.id, m, o, 'central'); return jsonb_build_object('status',409,'erro',m); end if;
    if o->'no_main' is distinct from 'false'::jsonb or coalesce(o->>'main','') !~ '^[0-9a-f]{40}$' then return jsonb_build_object('status',409,'erro','o commit já está no main sem início registrado: confirme em /maestro/publicacao'); end if;
    if o->'main_livre' is distinct from 'true'::jsonb then return jsonb_build_object('status',409,'erro','o main mudou no que o Renato aprovou: a junção não daria a versão que ele viu. Prepare outra versão a partir do main atual (novo ajuste)'); end if;
    select * into d from pts_hml.decisoes where tarefa = t.id and motivo = 'publicacao' and decisao = 'publicacao_autorizada' order by id desc limit 1;
    v_id := 'PUB-' || encode(extensions.gen_random_bytes(16), 'hex');
    insert into pts_hml.d4_inicios (id, tarefa, decisao, commit, main_antes, origem, chave, por) values (v_id, t.id, d.id, c->>'commit', o->>'main', 'registrado', p->>'chave', p->>'por') returning * into ini;
    perform pts_hml._gravar(t.id, 'nota', jsonb_build_object('texto','publicação iniciada','publicacao_inicio',jsonb_build_object('inicio',v_id,'autorizacao',d.id,'commit',c->>'commit','main_antes',o->>'main','por',p->>'por')), 'orquestrador', 'solutions-estudio', now(), null);
    return jsonb_build_object('status',201,'inicio',v_id,'repositorio',c->>'repositorio','ramo',c->>'ramo','commit',c->>'commit','main_antes',o->>'main','iniciada_em',ini.em);

  elsif op = 'interromper' then   -- a publicação não aconteceu: quem a iniciou desiste dela e a volta do Renato é liberada
    t := pts_hml.d4_travar(p->>'tarefa'); ini := pts_hml.d4_inicio(t.id);
    if not pts_hml.d4_publica(p->>'por', t.id) then return jsonb_build_object('status',403,'erro','este serviço não publica tarefas deste projeto'); end if;
    if ini.id is null then
      if exists (select 1 from pts_hml.d4_interrupcoes x join pts_hml.d4_inicios i on i.id = x.inicio where i.id = p->>'inicio' and i.tarefa = t.id and i.chave = p->>'chave') then return jsonb_build_object('status',200,'repetida',true,'publicacao',pts_hml.d4_publicacao(t.id)); end if;
      return jsonb_build_object('status',409,'erro','não há publicação em curso'); end if;
    if t.estado <> 'publicacao_autorizada' then return jsonb_build_object('status',409,'erro','a versão já foi incorporada ao main'); end if;
    if ini.id is distinct from p->>'inicio' or ini.chave is distinct from p->>'chave' then return jsonb_build_object('status',403,'erro','só quem iniciou a publicação, com a mesma chave, pode interrompê-la; se a chave se perdeu, o Renato interrompe com a assinatura dele','iniciada_por',ini.por); end if;
    if length(btrim(coalesce(p->>'motivo',''))) < 5 then return jsonb_build_object('status',422,'erro','diga por que a publicação foi interrompida'); end if;
    if not coalesce((o->>'em')::timestamptz between now() - interval '2 minutes' and now() + interval '1 minute', false) then return jsonb_build_object('status',503,'erro','sem leitura recente do servidor'); end if;
    if o->'no_main' is distinct from 'false'::jsonb then return jsonb_build_object('status',409,'erro','o commit já está no main: a publicação não pode mais ser interrompida'); end if;
    if o->'conteudo_no_main' = 'true'::jsonb then return jsonb_build_object('status',409,'erro','o conteúdo aprovado já está no main por outro commit (squash ou rebase): junte o commit autorizado e confirme em /maestro/publicacao'); end if;
    insert into pts_hml.d4_interrupcoes (inicio, motivo, lido, por) values (ini.id, p->>'motivo', o, p->>'por');
    perform pts_hml._gravar(t.id, 'nota', jsonb_build_object('texto','publicação interrompida: ' || (p->>'motivo'),'publicacao_interrupcao',ini.id), 'orquestrador', 'solutions-estudio', now(), null);
    ap := pts_hml.d4_ultima_aprovacao(t.id); m := pts_hml.d4_vigencia(ap.id);   -- o que mudou enquanto a publicação corria passa a contar agora
    if m is not null then perform pts_hml.d4_invalidar(ap.id, m, o, 'central'); end if;
    return jsonb_build_object('status',201,'publicacao',pts_hml.d4_publicacao(t.id));

  elsif op = 'comprovar' then   -- o servidor leu o GitHub (main) e, para tela, o site. Cada prova leva a um estado
    t := pts_hml.d4_travar(p->>'tarefa');
    if t.id is null then return jsonb_build_object('status',404,'erro','tarefa inexistente'); end if;
    if not pts_hml.d4_publica(p->>'por', t.id) then return jsonb_build_object('status',403,'erro','este serviço não publica tarefas deste projeto'); end if;
    if t.estado = 'publicada' and exists (select 1 from pts_hml.d4_publicacoes where tarefa = t.id) then return jsonb_build_object('status',200,'repetida',true,'estado',t.estado,'publicacao',pts_hml.d4_publicacao(t.id)); end if;
    if t.estado not in ('publicacao_autorizada','incorporada') then return jsonb_build_object('status',409,'erro',case t.estado when 'aprovada' then 'a publicação ainda não foi autorizada' when 'publicada' then 'registro anterior à separação dos estados' else 'não há publicação autorizada (' || t.estado || ')' end); end if;
    ap := pts_hml.d4_ultima_aprovacao(t.id); c := ap.conteudo::jsonb; r := '{}'::jsonb;
    if not coalesce((o->>'em')::timestamptz between now() - interval '2 minutes' and now() + interval '1 minute', false) then return jsonb_build_object('status',503,'erro','sem leitura recente do servidor'); end if;
    if t.estado = 'publicacao_autorizada' then
      m := pts_hml.d4_vigencia(ap.id); if m is not null then return jsonb_build_object('status',409,'erro',m); end if;
      if o->'no_main' is distinct from 'true'::jsonb or o->>'commit' is distinct from c->>'commit' or o->>'repositorio' is distinct from c->>'repositorio' or coalesce(o->>'main','') !~ '^[0-9a-f]{40}$' then
        return jsonb_build_object('status',409,'erro','o commit autorizado (' || left(c->>'commit', 7) || ') não está no main: nada foi incorporado' || case when o->'conteudo_no_main' = 'true'::jsonb then '. O conteúdo está lá por outro commit (squash ou rebase): junte o commit autorizado e confirme de novo' else '' end); end if;
      select * into d from pts_hml.decisoes where tarefa = t.id and motivo = 'publicacao' and decisao = 'publicacao_autorizada' order by id desc limit 1;
      ini := pts_hml.d4_inicio(t.id);
      if ini.id is null then   -- juntaram sem registrar o início: o fato é registrado, e o descuido também
        insert into pts_hml.d4_inicios (id, tarefa, decisao, commit, origem, chave, por) values ('PUB-' || encode(extensions.gen_random_bytes(16), 'hex'), t.id, d.id, c->>'commit', 'encontrado_no_main', 'achado:' || t.id || ':' || d.id, coalesce(p->>'por','central')) returning * into ini;
        r := jsonb_build_object('alerta','o commit foi para o main sem início de publicação registrado');
      end if;
      pv := jsonb_build_object('repositorio', c->>'repositorio', 'commit', c->>'commit', 'main', o->>'main', 'autorizacao', d.id, 'inicio', ini.id, 'inicio_registrado', ini.origem = 'registrado', 'lido_em', o->>'em',
        -- RT-1: estar no main é um fato; se o main ainda tem o conteúdo aprovado é outro, guardado à parte
        'conteudo_no_main', case when o->'conteudo_igual' = 'true'::jsonb then 'aprovado' when o->'conteudo_igual' = 'false'::jsonb then 'diferente' else 'nao_conferido' end);
      if pv->>'conteudo_no_main' <> 'aprovado' then r := r || jsonb_build_object('alerta', concat_ws('; ', r->>'alerta', case pv->>'conteudo_no_main' when 'diferente' then 'o commit autorizado está no main, mas outra junção mudou o que foi aprovado: o site pode mostrar algo que o Renato não viu' else 'o commit autorizado está no main; não deu para conferir se o conteúdo ainda é o aprovado' end)); end if;
      insert into pts_hml.d4_incorporacoes (tarefa, decisao, inicio, repositorio, commit, main, prova, por) values (t.id, d.id, ini.id, c->>'repositorio', c->>'commit', o->>'main', pv, coalesce(p->>'por','central'));
      perform pts_hml._gravar(t.id, 'estado', jsonb_build_object('estado','incorporada','obs','commit autorizado encontrado no main; ainda não é confirmação de que está no site','incorporacao',pv), 'orquestrador', 'solutions-estudio', now(), null);
      update pts_hml.tarefas set estado = 'incorporada' where id = t.id; t.estado := 'incorporada'; r := r || jsonb_build_object('avancou', true);
    end if;
    if c ? 'previa' and pts_hml.cfg('d4_sites') ->> (c->>'repositorio') is not null and o#>>'{site,endereco}' = pts_hml.cfg('d4_sites') ->> (c->>'repositorio') and o#>>'{site,sha256}' = c#>>'{previa,sha256}' then
      pv := jsonb_build_object('endereco', o#>>'{site,endereco}', 'tela', c#>>'{previa,tela}', 'sha256', o#>>'{site,sha256}', 'commit', c->>'commit', 'lido_em', o->>'em');
      insert into pts_hml.d4_publicacoes (tarefa, endereco, sha256, prova, por) values (t.id, pv->>'endereco', pv->>'sha256', pv, coalesce(p->>'por','central'));
      perform pts_hml._gravar(t.id, 'estado', jsonb_build_object('estado','publicada','obs','o site entrega o conteúdo aprovado','publicacao',pv), 'orquestrador', 'solutions-estudio', now(), null);
      update pts_hml.tarefas set estado = 'publicada' where id = t.id; r := r || jsonb_build_object('avancou', true);
    end if;
    return (r - 'avancou') || jsonb_build_object('status',case when r ? 'avancou' then 201 else 200 end,'estado',(select estado from pts_hml.tarefas where id = t.id),'publicacao',pts_hml.d4_publicacao(t.id));

  elsif op = 'situacao' then
    return jsonb_build_object('status',200,'tarefa',p->>'tarefa','estado',(select estado from pts_hml.tarefas where id = p->>'tarefa'),'publicacao',pts_hml.d4_publicacao(p->>'tarefa'),
      'decisoes', coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'motivo',x.motivo,'tipo',case when x.relatorio is not null then 'tecnica' when x.previa is not null then 'visual' end,
          -- no visual, 'resultado' segue a palavra do DECISAO-MAESTRO/1; 'estado' é o nome que não deixa dúvida
          'resultado',case when x.decisao = 'publicacao_autorizada' and x.previa is not null then 'publicada' else x.decisao end,'estado',x.decisao,'por',x.por,'em',x.decidido_em,'projeto',x.projeto,'demanda',x.demanda,'ordem',x.ordem,
          'repositorio',x.repositorio,'commit',x.commit,'previa',x.previa,'previa_sha256',x.previa_sha256,'relatorio',x.relatorio,'relatorio_sha256',x.relatorio_sha256,'parecer_ordem',x.parecer_ordem,'parecer',x.parecer,'parecer_sha256',x.parecer_sha256,'conteudo_sha256',x.conteudo_sha256,
          'vigente', case when x.motivo = 'aprovacao' and x.decisao = 'aprovada' then pts_hml.d4_vigencia(x.id) is null end,
          'motivo_invalida', case when x.motivo = 'aprovacao' and x.decisao = 'aprovada' then pts_hml.d4_vigencia(x.id) end) order by x.id)
        from pts_hml.decisoes x where x.tarefa = p->>'tarefa' and x.motivo in ('aprovacao','publicacao')), '[]'::jsonb),
      'retiradas', coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'tipo',x.tipo,'decisao',x.decisao,'aprovacao',x.aprovacao,'autorizacao',x.uso_autorizacao,'commit',x.commit,'texto',x.uso_texto,'por',x.humano,'em',x.uso_em,'leitura',x.uso_leitura) order by x.uso_em, x.decisao)
        from pts_hml.d4_retiradas x where x.tarefa = p->>'tarefa' and x.uso_em is not null and x.tipo <> 'interromper'), '[]'::jsonb),
      'inicios', coalesce((select jsonb_agg(jsonb_build_object('inicio',i.id,'commit',i.commit,'autorizacao',i.decisao,'origem',i.origem,'por',i.por,'em',i.em,'interrompida_em',x.em,'motivo',x.motivo,'interrompida_por',x.por,'decisao',x.decisao) order by i.em)
        from pts_hml.d4_inicios i left join pts_hml.d4_interrupcoes x on x.inicio = i.id where i.tarefa = p->>'tarefa'), '[]'::jsonb),
      'ajustes', coalesce((select jsonb_agg(jsonb_build_object('commit',x.conteudo::jsonb->>'commit','texto',x.uso_texto,'por',x.humano,'em',x.uso_em) order by x.uso_em)
        from pts_hml.d4_apresentacoes x where x.tarefa = p->>'tarefa' and x.uso = 'ajuste'), '[]'::jsonb));
  end if;
  return jsonb_build_object('status',400,'erro','operação desconhecida');
end $$;
revoke all on function public.pts_decisao_d4(text, jsonb), pts_hml.d4_apresentacao_protegida(), pts_hml.d4_conteudo_central(text), pts_hml.d4_diferenca(jsonb, jsonb), pts_hml.d4_diferenca_lida(jsonb, jsonb),
  pts_hml.d4_ajuste_pedido(text, text), pts_hml.d4_ultima_aprovacao(text), pts_hml.d4_vigencia(bigint), pts_hml.d4_decisao_exige_conteudo(), pts_hml.d4_decisao_conteudo(), pts_hml.d4_invalidar(bigint, text, jsonb, text), pts_hml.d4_publicacao(text), pts_hml.d4_mesmo_conteudo(pts_hml.decisoes, jsonb),
  pts_hml.d4_retirada_protegida(), pts_hml.d4_inicio(text), pts_hml.d4_vigencia_agora(bigint), pts_hml.d4_mudou_depois(text), pts_hml.d4_travar(text), pts_hml.d4_publica(text, text), pts_hml.d4_caixa_leva_ajuste(), pts_hml.d4_retirada_impedida(text, bigint, text, text), pts_hml.d4_conclusao_confere_aprovacao() from public, anon, authenticated;
grant execute on function public.pts_decisao_d4(text, jsonb) to service_role;
commit;

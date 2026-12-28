-- PORTAS/1 · D4 · 28/12/2026 · LABORATÓRIO. Contrato pedido pelo D1 (C1–C3): pts_hml.d4_pode(p jsonb), SÓ LEITURA.
-- Entrada {executor, projeto, projeto_conversa}; saída {executor:{aberta,motivo}, projeto:{aberta,motivo}, vinculo:{aberta,motivo}}.
-- As mesmas funções daqui respondem ao d4_pode e fazem a recusa (02 e 03): a resposta não diverge do que a Central aceita.
-- Quem abre é a chave pts_hml.config 'd4_portas' {executores, projetos, vinculos}. Ausente = fechado, igual ao HML de 28/12.
do $p$ begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'pts_hml' and p.proname in ('d4_pode', 'd4_executores', 'd4_projetos', 'd4_vinculo_aceito', 'd4_vinculo_missao')) then
    raise exception 'PARAR: as peças de PORTAS/1 já existem'; end if;
  if exists (select 1 from pts_hml.config where chave = 'd4_portas') then raise exception 'PARAR: a chave d4_portas já existe'; end if;
end $p$;
create table if not exists pts_hml.d4_portas_original (funcao text primary key, md5_antes text not null, md5_depois text not null, definicao text not null, em timestamptz not null default clock_timestamp());
alter table pts_hml.d4_portas_original enable row level security;
revoke all on pts_hml.d4_portas_original from public, anon, authenticated, service_role;

-- lista de uma porta; valor que não seja lista = fechado
create function pts_hml.d4_portas_lista(k text) returns text[] language sql stable set search_path to 'pts_hml', 'pg_catalog' as $f$
  select coalesce((select array_agg(v order by o) from pts_hml.config c, lateral jsonb_array_elements_text(case when jsonb_typeof(c.valor->k) = 'array' then c.valor->k else '[]'::jsonb end) with ordinality e(v, o) where c.chave = 'd4_portas'), '{}') $f$;

-- porta 3: quem a Joana pode pôr como executor
create function pts_hml.d4_executores() returns text[] language sql stable set search_path to 'pts_hml', 'pg_catalog' as $f$
  select array['motor-solutions', 'ia-propria', 'desenvolvedor-2', 'dev1-claude'] || (select coalesce(array_agg(v), '{}') from unnest(pts_hml.d4_portas_lista('executores')) v where v = 'desenvolvedor-3') $f$;

-- porta 4: em que projetos a Joana distribui. Projeto aberto só conta com homologação E repositório
create function pts_hml.d4_projetos() returns text[] language sql stable set search_path to 'pts_hml', 'pg_catalog' as $f$
  select array['teste', 'sol', 'iap'] || (select coalesce(array_agg(v), '{}') from unnest(pts_hml.d4_portas_lista('projetos')) v
    where v = 'mr' and pts_hml.projeto_hml(v) and cardinality(pts_hml.d4_repos_do_projeto(v)) > 0) $f$;

-- porta 6: conversa de um projeto recebe tarefa de outro. Par exato "conversa>projeto"
create function pts_hml.d4_vinculo_aceito(p_conversa text, p_projeto text) returns boolean language sql stable set search_path to 'pts_hml', 'pg_catalog' as $f$
  select coalesce(p_projeto = p_conversa or ((p_conversa || '>' || p_projeto) = any(pts_hml.d4_portas_lista('vinculos')) and p_projeto = any(pts_hml.d4_projetos())), false) $f$;

-- porta 6, na hora de ligar: só a tarefa de uma missão ATIVA do titular, desta conversa, para este projeto (projeto_alvo é a coluna do pacote do D1; sem ela, recusa)
create function pts_hml.d4_vinculo_missao(p_protocolo text, p_tarefa text) returns boolean language plpgsql stable security definer set search_path to 'pts_hml', 'pg_temp' as $f$
declare t pts_hml.tarefas; pd estudio_joana.pedidos;
begin
  select * into t from pts_hml.tarefas where id = p_tarefa; select * into pd from estudio_joana.pedidos where protocolo = p_protocolo;
  if t.id is null or pd.protocolo is null or not pts_hml.d4_vinculo_aceito(pd.projeto, t.projeto) then return false; end if;
  return exists (select 1 from joana_memoria.missoes m where m.protocolo = pd.protocolo and m.estado = 'ativa' and m.solicitante = pd.solicitante
    and m.solicitante::text = (select c.valor #>> '{}' from joana_memoria.config c where c.chave = 'renato_uid')
    and to_jsonb(m)->>'projeto_alvo' = t.projeto and t.emissor = 'solutions-estudio'
    and coalesce(t.envelope #>> '{tarefa,descricao}', '') like 'Missão ' || m.codigo || ' do Solutions Estúdio ' || m.protocolo || ' %');
end $f$;

create function pts_hml.d4_pode(p jsonb) returns jsonb language plpgsql stable security definer set search_path to 'pts_hml', 'pg_temp' as $f$
declare ex text := p->>'executor'; pj text := p->>'projeto'; cv text := p->>'projeto_conversa'; m3 text; m4 text; m6 text; em pts_hml.emissores; criar text; canal text;
begin
  select prosrc into criar from pg_proc where oid = to_regprocedure('public.pts_hml_joana(text,jsonb)');
  select prosrc into canal from pg_proc where oid = to_regprocedure('public.estudio_joana(text,jsonb)');
  -- 3 · executor
  m3 := case when ex is null then 'executor não informado'
    when not ex = any(pts_hml.d4_executores()) then 'a Central não aceita ' || left(ex, 40) || ' como executor'
    when ex = 'desenvolvedor-3' and coalesce(position('pts_hml.d4_executores()' in criar), 0) = 0 then 'a criação de tarefa publicada não é a de PORTAS/1' end;
  -- 4 · projeto: tudo o que a criação e o registro da entrega vão conferir
  select e.* into em from pts_hml.agentes a join pts_hml.emissores e on e.id = a.emissor and a.id = any(e.agentes) where a.id = ex;
  m4 := case when pj is null then 'projeto não informado'
    when not pts_hml.projeto_hml(pj) then 'projeto ' || left(pj, 40) || ' fora da homologação da Central'
    when cardinality(pts_hml.d4_repos_do_projeto(pj)) = 0 then 'projeto ' || pj || ' sem repositório na Central'
    when not pj = any(pts_hml.d4_projetos()) then 'a Joana não distribui no projeto ' || pj
    when pj = 'mr' and coalesce(position('pts_hml.d4_projetos()' in criar), 0) = 0 then 'a criação de tarefa publicada não é a de PORTAS/1'
    when not exists (select 1 from pts_hml.emissores e where e.id = 'solutions-estudio' and e.ativo and pj = any(e.projetos)) then 'o emissor solutions-estudio não alcança o projeto ' || pj
    when ex is null then 'executor não informado'
    when em.id is null then 'nenhum emissor cadastrado para ' || left(ex, 40)
    when not em.ativo or em.expira_em <= now() then 'o emissor ' || em.id || ' está desligado ou vencido'
    when not pj = any(em.projetos) then 'o emissor ' || em.id || ' não alcança o projeto ' || pj || ': a entrega não seria registrada' end;
  -- 6 · vínculo
  m6 := case when pj is null or cv is null then 'projeto ou projeto da conversa não informado'
    when not pts_hml.d4_vinculo_aceito(cv, pj) then 'conversa do projeto ' || left(cv, 40) || ' não recebe tarefa do projeto ' || left(pj, 40)
    when pj <> cv and coalesce(position('pts_hml.d4_vinculo_missao(' in canal), 0) = 0 then 'o vínculo publicado não é o de PORTAS/1' end;
  return jsonb_build_object('contrato', 'PORTAS/1',
    'executor', jsonb_strip_nulls(jsonb_build_object('aberta', m3 is null, 'motivo', m3)),
    'projeto', jsonb_strip_nulls(jsonb_build_object('aberta', m4 is null, 'motivo', m4)),
    'vinculo', jsonb_strip_nulls(jsonb_build_object('aberta', m6 is null, 'motivo', m6)));
end $f$;
revoke all on function pts_hml.d4_portas_lista(text), pts_hml.d4_executores(), pts_hml.d4_projetos(), pts_hml.d4_vinculo_aceito(text, text), pts_hml.d4_vinculo_missao(text, text), pts_hml.d4_pode(jsonb) from public, anon, authenticated, service_role;

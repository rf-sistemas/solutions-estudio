-- AVISO IMEDIATO NO SOLUTIONS (PIL-03, ORD-20261223-GMC1VRVS, D1, 23/12/2026) — PROPOSTA DE LABORATÓRIO, NÃO APLICADA NO HML.
-- Mostra a quem tem acesso ao projeto a conclusão ou o impedimento de uma ordem, sem esperar o ChatGPT e sem modelo pago.
--   · SINAL: a fila v0.3 que já existe (prova_eventos.dev_fila, e085645) passa a sair pelo Realtime. O navegador só recebe o número e a fase
--     da atividade, e só se puder ver o projeto (RLS). Nenhuma tabela, fila, gatilho ou alerta novo.
--   · VERDADE: public.avisos_imediatos lê a Central (pts_hml.ordem_atividade). O que aparece na tela vem sempre daqui, nunca do sinal.
--     Por isso a recuperação funciona mesmo se o gatilho do v0.3 falhar, estiver desligado ou for desfeito.
--   · PERMISSÃO: operador ativo do Estúdio (public.sou_operador) E papel no projeto pela regra do D4 (estudio_joana._membro, ação 'ver').
--     Sem projeto, sem cadastro ou sem a função do D4 = ninguém vê (falha fechada).
-- Só leitura: nada aqui grava na Central, no PTS ou na fila. O detalhe escrito pelo agente não sai.
-- Pré-requisitos: Central, v0.3 e Joana no Estúdio (D4). Volta: aviso_imediato_volta.sql.
-- v1 (parecer D3 sobre e1fe74c): V-1 permissão conferida uma vez por PROJETO (materialized); V-6 o estado de antes (RLS, uso do esquema,
-- coluna e publicação) fica anotado no comentário de public.avisos_imediatos, e a volta só desfaz o que este arquivo ligou;
-- V-7 lock_timeout de 3 s: se a Central estiver gravando, a aplicação desiste em vez de segurar a gravação.
begin;
set local lock_timeout = '3s';
-- V-6: o estado de antes, uma vez só (reaplicar não troca a anotação: a segunda aplicação já veria o estado ligado por esta)
do $$ declare antes text; begin
  if to_regprocedure('public.avisos_imediatos(jsonb)') is not null then antes := obj_description('public.avisos_imediatos(jsonb)'::regprocedure, 'pg_proc'); end if;
  if antes is null or antes !~ '^AVISO-IMEDIATO/1 antes=' then
    antes := 'AVISO-IMEDIATO/1 antes=' || jsonb_build_object(
      'rls', (select c.relrowsecurity from pg_class c where c.oid = 'prova_eventos.dev_fila'::regclass),
      'uso', has_schema_privilege('authenticated', 'prova_eventos', 'usage'),
      'coluna', has_column_privilege('authenticated', 'prova_eventos.dev_fila', 'atividade', 'select') and has_column_privilege('authenticated', 'prova_eventos.dev_fila', 'fase', 'select'),
      'publicacao', exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'prova_eventos' and tablename = 'dev_fila'))::text;
  end if;
  perform set_config('aviso_imediato.antes', antes, true);
end $$;

create or replace function prova_eventos.aviso_pode_projeto(p_projeto text) returns boolean
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare quem uuid := auth.uid(); r jsonb;
begin
  if quem is null or p_projeto is null or not coalesce(public.sou_operador(), false) then return false; end if;
  if to_regprocedure('estudio_joana._membro(text, uuid, text)') is null then return false; end if;
  execute 'select estudio_joana._membro($1, $2, $3)' into r using p_projeto, quem, 'ver';
  return r is null;   -- contrato do D4: null = autorizado; objeto = recusa com o motivo
exception when others then return false;
end $$;

create or replace function prova_eventos.aviso_pode_ordem(p_ordem bigint) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce((select prova_eventos.aviso_pode_projeto(t.projeto) from pts_hml.ordens o join pts_hml.tarefas t on t.id = o.tarefa where o.id = p_ordem and o.tipo <> 'controle'), false) $$;

revoke all on function prova_eventos.aviso_pode_projeto(text), prova_eventos.aviso_pode_ordem(bigint) from public, anon, authenticated, service_role;
grant execute on function prova_eventos.aviso_pode_ordem(bigint) to authenticated;   -- a política roda como quem lê

-- o sinal: só estas duas colunas, só as linhas dos projetos da pessoa (o dono da tabela, que é quem roda o v0.3, não passa pela RLS)
alter table prova_eventos.dev_fila enable row level security;
drop policy if exists aviso_imediato_ver on prova_eventos.dev_fila;
create policy aviso_imediato_ver on prova_eventos.dev_fila for select to authenticated using (prova_eventos.aviso_pode_ordem(ordem));
grant usage on schema prova_eventos to authenticated;
grant select (atividade, fase) on prova_eventos.dev_fila to authenticated;
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'prova_eventos' and tablename = 'dev_fila') then
    execute 'alter publication supabase_realtime add table prova_eventos.dev_fila'; end if;
end $$;

-- a leitura: {} = últimas 24 h; {"atividades":[1,2]} = só essas (depois do sinal). Contrato AVISO-IMEDIATO/1 (CONTRATO.md).
create or replace function public.avisos_imediatos(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare ids bigint[]; lista jsonb; n int; permitidos text[]; limite constant int := 100;
begin
  if auth.uid() is null or not coalesce(public.sou_operador(), false) then raise exception 'sem acesso aos avisos' using errcode = '42501'; end if;
  if p ? 'atividades' then
    if jsonb_typeof(p->'atividades') <> 'array' or jsonb_array_length(p->'atividades') > limite
       or exists (select 1 from jsonb_array_elements(p->'atividades') x where x::text !~ '^[0-9]{1,18}$') then
      raise exception 'atividades: lista de até % números', limite using errcode = '22023'; end if;
    ids := array(select x::text::bigint from jsonb_array_elements(p->'atividades') x);
  end if;
  -- a permissão é conferida uma vez por projeto (V-1: sem o materialized, o Postgres a conferia uma vez por TAREFA)
  permitidos := array(with z as materialized (select distinct t.projeto from pts_hml.tarefas t) select z.projeto from z where prova_eventos.aviso_pode_projeto(z.projeto));
  select coalesce(jsonb_agg(a.j order by a.id desc) filter (where a.pos <= limite), '[]'::jsonb), count(*) into lista, n from (
    select at.id, row_number() over (order by at.id desc) pos, jsonb_build_object(
        'atividade', at.id, 'fase', at.fase, 'agente', at.agente, 'em', at.em,
        'ordem', jsonb_build_object('codigo', coalesce(o.ordem_id, o.codigo), 'estado', o.estado),
        'tarefa', jsonb_build_object('id', t.id, 'estado_pts', t.estado),
        'projeto', jsonb_build_object('id', t.projeto, 'nome', coalesce((select pj.nome from public.projetos pj where pj.id = t.projeto), t.projeto))) j
      from pts_hml.ordem_atividade at join pts_hml.ordens o on o.id = at.ordem join pts_hml.tarefas t on t.id = o.tarefa
     where at.fase in ('conclusao', 'impedimento') and o.tipo <> 'controle' and t.projeto = any(permitidos)
       and at.em > now() - interval '24 hours' and (ids is null or at.id = any(ids))
     order by at.id desc limit limite + 1) a;
  return jsonb_build_object('formato', 'AVISO-IMEDIATO/1', 'lido_em', clock_timestamp(), 'avisos', lista, 'mais', n > limite);
end $$;
revoke all on function public.avisos_imediatos(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.avisos_imediatos(jsonb) to authenticated;
do $$ begin execute format('comment on function public.avisos_imediatos(jsonb) is %L', current_setting('aviso_imediato.antes')); end $$;
commit;

-- SOL · MCP da Joana (Ordem de Desenvolvimento 001, 12/12/2026)
-- Só tabelas NOVAS no banco solutions-estudio. Nada das tabelas do Motor (projetos, pedidos, mensagens, uso_ia) é alterado.
-- A tela só lê (operador); quem grava é a função mcp-estudio com a chave de serviço, depois de conferir mcp_acessos.

create table if not exists public.mcp_acessos (
  user_id uuid primary key, nome text not null, ativo boolean not null default true, criado_em timestamptz not null default now());

create table if not exists public.mcp_log (
  id bigint generated always as identity primary key, quando timestamptz not null default now(),
  user_id uuid, client_id text, ferramenta text not null, args jsonb, ok boolean not null, erro text, ms int);
create index if not exists mcp_log_user_quando on public.mcp_log (user_id, quando desc);

-- o que a Joana PROPÕE e só vale depois que o Renato aprovar
create table if not exists public.mcp_propostas (
  id bigint generated always as identity primary key, criado_em timestamptz not null default now(),
  user_id uuid, tipo text not null, projeto text, resumo text not null, dados jsonb not null default '{}'::jsonb,
  status text not null default 'pendente' check (status in ('pendente','aprovado','rejeitado')),
  decidido_em timestamptz, resultado text);

-- demandas do ecossistema (o que precisa ser feito)
create table if not exists public.demandas (
  id bigint generated always as identity primary key,
  projeto text,                                   -- null = ecossistema / Estúdio
  titulo text not null, descricao text,
  tipo text not null default 'sistema' check (tipo in ('sistema','infraestrutura','seguranca','ia','dados','outro')),
  prioridade text not null default 'media' check (prioridade in ('baixa','media','alta','critica')),
  status text not null default 'registrada' check (status in ('registrada','em_analise','aguardando_validacao','aprovada','em_desenvolvimento','em_teste','concluida','cancelada')),
  origem text not null default 'renato',          -- renato, joana, claude, motor
  pedido bigint,                                  -- pedido do Motor, quando virar desenvolvimento no Estúdio
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now());
create table if not exists public.demanda_eventos (
  id bigint generated always as identity primary key, demanda bigint not null references public.demandas(id),
  quando timestamptz not null default now(), por text not null, texto text not null);

-- regras do ecossistema (as do cliente continuam em projetos.regras, que o Motor lê)
create table if not exists public.regras (
  id bigint generated always as identity primary key,
  escopo text not null default 'ecossistema' check (escopo in ('ecossistema','projeto')), projeto text,
  titulo text not null, texto text not null,
  status text not null default 'vigente' check (status in ('vigente','revogada')),
  origem text not null default 'renato', criado_em timestamptz not null default now());

-- auditorias: achados classificados (crítico, alto, médio, baixo · herdado ou atual)
create table if not exists public.auditorias (
  id bigint generated always as identity primary key, codigo text unique, projeto text,
  data date not null default (now() at time zone 'America/Bahia')::date, origem text not null default 'claude',
  titulo text not null, detalhe text,
  severidade text not null check (severidade in ('critico','alto','medio','baixo')),
  natureza text not null default 'atual' check (natureza in ('herdado','atual')),
  status text not null default 'aberto' check (status in ('aberto','em_correcao','resolvido','aceito')),
  criado_em timestamptz not null default now());

-- testes executados (vazio até existirem testes automáticos)
create table if not exists public.testes (
  id bigint generated always as identity primary key, projeto text, nome text not null, tipo text,
  resultado text not null check (resultado in ('ok','falha','alerta')), detalhe text,
  executado_em timestamptz not null default now(), origem text not null default 'claude');

-- inventário da infraestrutura (base da futura Central de Infraestrutura)
create table if not exists public.infra_itens (
  id text primary key,
  tipo text not null check (tipo in ('servidor','banco','repositorio','site','funcao','api','chave','backup','dominio','outro')),
  nome text not null, projeto text, provedor text, onde text, situacao text, custo_mensal_reais numeric, custo_obs text,
  vence_em date, obs text, atualizado_em timestamptz not null default now());

-- documentos de referência (arquitetura, ordens de desenvolvimento)
create table if not exists public.documentos (
  chave text primary key, titulo text not null, conteudo text not null, versao int not null default 1,
  atualizado_em timestamptz not null default now());

-- segurança: tudo com RLS; a tela (operador) só lê; ninguém anônimo
do $$ declare t text; begin
  foreach t in array array['mcp_acessos','mcp_log','mcp_propostas','demandas','demanda_eventos','regras','auditorias','testes','infra_itens','documentos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke insert, update, delete, truncate on public.%I from authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('drop policy if exists ler_operador on public.%I', t);
    execute format('create policy ler_operador on public.%I for select to authenticated using (public.sou_operador())', t);
  end loop; end $$;

-- custo da IA em dólar e em reais (PTAX mais recente) num período
create or replace function public.estudio_custo(p_ini date, p_fim date) returns json
language sql stable set search_path = public as $$
  with u as (
    select u.modelo, count(*) n,
      sum((u.tokens_in * p.entrada + u.tokens_out * p.saida + u.tokens_cache_ler * coalesce(p.cache_ler, p.entrada)
         + u.tokens_cache_gravar * coalesce(p.cache_gravar, p.entrada)) / 1e6) usd
    from uso_ia u left join ia_precos p on p.modelo = u.modelo
    where (u.em at time zone 'America/Bahia')::date between p_ini and p_fim group by u.modelo),
  c as (select ptax_venda, data from cotacao_dolar order by data desc limit 1)
  select json_build_object('periodo', json_build_object('ini', p_ini, 'fim', p_fim),
    'chamadas', coalesce((select sum(n) from u), 0),
    'usd', round(coalesce((select sum(usd) from u), 0)::numeric, 4),
    'reais', round((coalesce((select sum(usd) from u), 0) * (select ptax_venda from c))::numeric, 2),
    'ptax', (select ptax_venda from c), 'ptax_data', (select data from c),
    'por_modelo', coalesce((select json_agg(json_build_object('modelo', modelo, 'chamadas', n, 'usd', round(usd::numeric, 4))) from u), '[]'::json),
    'limite_alerta_reais', (select limite_reais from ia_alerta where id = 1));
$$;
revoke all on function public.estudio_custo(date, date) from public, anon, authenticated;

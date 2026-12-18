-- SOL v1 — banco do Estúdio Solutions (projeto Supabase solutions-estudio). Nunca no banco do MR, da RF ou da NAFS.
create table if not exists public.operadores (email text primary key, nome text, ativo boolean not null default true);
-- quem opera o Estúdio: só o Renato
-- C8 (parecer D3 909f273, T-4): o operador é o e-mail REAL da conta, não o fabricado a partir do usuário (erro da SOL v2, 7789ef5).
-- O usuário "renato.couto" é o id de decisão (pts_hml.config.humanos); o e-mail fica em humanos_email e em auth.users.
insert into public.operadores (email, nome) values ('comercial@rflogistica.com.br', 'Renato') on conflict do nothing;

create table if not exists public.projetos (
  id text primary key, sigla text not null, nome text not null, codigo text not null, versao int, sub text, cor text,
  repo text not null,            -- ex.: rf-sistemas/contas-por-empresa
  arquivo text not null default 'index.html',
  site text,                     -- endereço publicado (a prévia carrega imagens e ícones daqui)
  regras text,                   -- regras do cliente que o Motor sempre segue
  ordem int not null default 0, ativo boolean not null default true);

create table if not exists public.pedidos (
  id bigint generated always as identity primary key,
  projeto text not null references public.projetos(id),
  texto text not null, titulo text, resumo text,
  etapa int not null default 1,          -- 1 pedido, 2 análise, 3 desenvolvimento, 4 sua aprovação, 5 publicado
  status text not null default 'aberto', -- aberto, aguardando, publicado, ajuste, erro, cancelado
  versao int, ramo text, previa_path text, base_sha text, erro text,
  criado_em timestamptz not null default now(), publicado_em timestamptz);

create table if not exists public.mensagens (
  id bigint generated always as identity primary key,
  projeto text not null references public.projetos(id), pedido bigint references public.pedidos(id),
  de text not null check (de in ('cliente','motor')), texto text not null, em timestamptz not null default now());

create table if not exists public.uso_ia (
  id bigint generated always as identity primary key, pedido bigint, modelo text not null,
  tokens_in int not null default 0, tokens_out int not null default 0, tokens_cache_ler int not null default 0, tokens_cache_gravar int not null default 0,
  em timestamptz not null default now());

create table if not exists public.ia_precos (modelo text primary key, entrada numeric not null, saida numeric not null, cache_ler numeric, cache_gravar numeric, obs text);
create table if not exists public.cotacao_dolar (data date primary key, ptax_venda numeric not null, gravado_em timestamptz not null default now());
create table if not exists public.ia_alerta (id int primary key default 1 check (id = 1), limite_reais numeric not null default 300, avisado_mes text);
insert into public.ia_alerta (id) values (1) on conflict do nothing;

-- segurança: tela só lê, e só quem é operador; tudo que grava passa pela função (service role)
create or replace function public.sou_operador() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from operadores where ativo and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))) $$;
do $$ declare t text; begin
  foreach t in array array['operadores','projetos','pedidos','mensagens','uso_ia','ia_precos','cotacao_dolar','ia_alerta'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists ler_operador on public.%I', t);
    execute format('create policy ler_operador on public.%I for select to authenticated using (public.sou_operador())', t);
  end loop; end $$;

insert into public.projetos (id, sigla, nome, codigo, versao, sub, cor, repo, site, regras, ordem) values
 ('mr','MR','Sistema MR','CPE',473,null,'linear-gradient(135deg,#19b97a,#16a2b8,#2f6bff)','rf-sistemas/contas-por-empresa','https://rf-sistemas.github.io/contas-por-empresa/',
  'Sistema MR do Vinicius (NAFS, IDAD e outros CNPJs). Banco Supabase btbxqbozmrbbhjjpajbv. Seguir sempre as regras TISS/TUSS. No IDAD, valor só aparece para o financeiro. Atualização de um módulo não pode atingir os outros: toda versão leva a meta rf-afeta com os módulos que mexe (vinicius, idad, nafs, cnpj ou todos). Logo MR em degradê verde → turquesa → azul.',1)
on conflict (id) do nothing;

-- prévias e estado dos trabalhos longos (privado; a tela recebe link assinado de 10 min)
insert into storage.buckets (id, name, public) values ('previas','previas', false) on conflict do nothing;

insert into public.ia_precos (modelo, entrada, saida, cache_ler, cache_gravar, obs) values
 ('claude-sonnet-5-5', 2, 10, 0.20, 2.50, 'US$ por 1 milhão de tokens (tabela da API em 10/12/2026)') on conflict (modelo) do update set entrada = excluded.entrada, saida = excluded.saida, cache_ler = excluded.cache_ler, cache_gravar = excluded.cache_gravar;

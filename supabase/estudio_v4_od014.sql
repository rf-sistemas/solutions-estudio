-- SOL v4 (OD 014, 13/12/2026, Desenvolvedor 1) — interface principal do Solutions Estúdio.
-- ADITIVO, só no schema public do Estúdio (ferramenta interna): não toca pts_hml (motor em auditoria), não toca o estudio-motor,
-- não toca nenhum sistema de cliente. Leitura pelo operador logado (sou_operador), gravação só pela função estudio-painel.

-- 1) anexos das conversas (arquivo, câmera, galeria) — o conteúdo fica no balde privado estudio-anexos
create table if not exists public.anexos (
  id bigserial primary key,
  projeto text not null references public.projetos(id),
  pedido bigint references public.pedidos(id),
  nome text not null check (length(nome) between 1 and 200),
  tipo text not null default 'application/octet-stream',
  bytes int not null check (bytes between 1 and 10485760),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  caminho text not null unique,
  origem text not null default 'arquivo' check (origem in ('arquivo','camera','galeria','voz')),
  por text not null,
  em timestamptz not null default now());
alter table public.anexos enable row level security;
drop policy if exists ler_operador on public.anexos;
create policy ler_operador on public.anexos for select to authenticated using (public.sou_operador());
insert into storage.buckets (id, name, public, file_size_limit) values ('estudio-anexos','estudio-anexos', false, 10485760) on conflict (id) do nothing;

-- 2) separação das aprovações: classificação SOMENTE-ACRÉSCIMO (vale a última de cada decisão; nada é apagado, aprovado ou liberado)
create table if not exists public.aprovacoes_classe (
  id bigserial primary key,
  decisao bigint not null,                -- pts_hml.decisoes.id (sem FK: o schema do motor em auditoria não é alterado)
  classe text not null check (classe in ('renato','teste_tecnico')),
  motivo text not null check (length(motivo) between 3 and 500),
  por text not null,
  em timestamptz not null default now());
create index if not exists aprovacoes_classe_decisao on public.aprovacoes_classe (decisao, id desc);
alter table public.aprovacoes_classe enable row level security;
drop policy if exists ler_operador on public.aprovacoes_classe;
create policy ler_operador on public.aprovacoes_classe for select to authenticated using (public.sou_operador());
create or replace function public.so_acrescimo() returns trigger language plpgsql as $$
begin raise exception 'Estúdio: % é somente-acréscimo', tg_table_name using errcode = '42501'; end $$;
drop trigger if exists aprovacoes_classe_imutavel on public.aprovacoes_classe;
create trigger aprovacoes_classe_imutavel before update or delete on public.aprovacoes_classe for each row execute function public.so_acrescimo();

-- classificação inicial: as 29 decisões abertas das OD 005–011 são testes técnicos (evidência do D3); a 30 é do Renato
insert into public.aprovacoes_classe (decisao, classe, motivo, por)
select d, 'teste_tecnico', 'Tarefa de teste das OD 005–011 (projeto "teste"); evidência da auditoria do D3 — não decidir, não apagar', 'desenvolvedor-1 (OD 014)'
  from generate_series(1, 29) d
 where not exists (select 1 from public.aprovacoes_classe where decisao = d);
insert into public.aprovacoes_classe (decisao, classe, motivo, por)
select 30, 'renato', 'Primeiro desenvolvimento real (TSK-20261213-DEV101) — aprovação pessoal do Renato', 'desenvolvedor-1 (OD 014)'
 where not exists (select 1 from public.aprovacoes_classe where decisao = 30);

-- 3) o próprio Solutions Estúdio como projeto (base da futura capacidade de evoluir a si mesmo)
insert into public.projetos (id, sigla, nome, codigo, versao, sub, cor, repo, arquivo, site, ordem, ativo)
values ('sol', 'SO', 'Solutions Estúdio', 'SOL', 4, 'o próprio Estúdio', 'linear-gradient(135deg,#0a2a6b,#2f6bff)',
        'rf-sistemas/solutions-estudio', 'index.html', 'https://rf-sistemas.github.io/solutions-estudio/', 0, true)
on conflict (id) do nothing;

revoke all on public.anexos, public.aprovacoes_classe from anon;
revoke insert, update, delete on public.anexos, public.aprovacoes_classe from authenticated;

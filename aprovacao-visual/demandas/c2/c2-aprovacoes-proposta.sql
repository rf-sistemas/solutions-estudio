-- PROPOSTA (C-2, etapa 8 do D6) — NÃO EXECUTAR em banco do projeto. Ensaiada só num PostgreSQL 16 descartável (ensaiar-sql-c2.sh). Implementação, revisão e implantação: D4, com autorização da coordenação.
-- Histórico persistente de aprovações visuais: só inserção, cadeia SHA-256, assinatura do servidor fora do banco.

create table if not exists estudio_joana.revisores_visuais (
  projeto text not null,
  pessoa  uuid not null references auth.users(id),
  incluido_por uuid not null references auth.users(id),
  incluido_em timestamptz not null default now(),
  primary key (projeto, pessoa)
);

create table if not exists estudio_joana.aprovacoes_visuais (
  seq            bigint generated always as identity primary key,
  contrato       text not null default 'sol.aprovacoes-visuais/1' check (contrato = 'sol.aprovacoes-visuais/1'),
  tipo           text not null check (tipo in ('aprovacao','pedido_correcao','aceite_entrega','revogacao')),
  pessoa         uuid not null references auth.users(id),          -- da sessão, nunca do corpo
  papel          text not null check (papel in ('dono','coordenacao')),
  projeto        text not null,
  revisao        text not null,
  demanda        text not null check (demanda ~ '^DV-[0-9]{3}$'),
  protocolo      text check (protocolo ~ '^DEM-[0-9]{8}-[A-Z0-9]{8}$'),
  hash_conteudo  text not null check (hash_conteudo ~ '^sha256:[0-9a-f]{64}$'),
  versao_marcada text not null check (versao_marcada ~ '^sha256:[0-9a-f]{64}$'),
  versao_entregue text check (versao_entregue ~ '^sha256:[0-9a-f]{64}$'),
  nota           text check (char_length(nota) <= 2000),
  idem           text not null unique check (idem ~ '^apv-[0-9a-f]{24}$'),
  em             timestamptz not null default now(),
  anterior       text not null,
  hash           text not null unique,
  assinatura     text not null,                                   -- ECDSA P-256 sobre "hash", feita pela rota (chave no cofre)
  kid            text not null,
  publicacao_autorizada boolean not null default false check (publicacao_autorizada = false),
  check (tipo not in ('pedido_correcao','aceite_entrega') or versao_entregue is not null),
  check (tipo <> 'pedido_correcao' or char_length(coalesce(nota,'')) > 0)
);

-- só inserção
create or replace function estudio_joana.aprovacoes_so_insercao() returns trigger language plpgsql as $$
begin raise exception 'aprovacoes_visuais: só inserção (% recusado)', tg_op; end $$;
drop trigger if exists aprovacoes_so_insercao on estudio_joana.aprovacoes_visuais;
create trigger aprovacoes_so_insercao before update or delete on estudio_joana.aprovacoes_visuais
  for each row execute function estudio_joana.aprovacoes_so_insercao();

-- o navegador não lê nem escreve direto: só a rota (service role) pela função abaixo
revoke all on estudio_joana.aprovacoes_visuais, estudio_joana.revisores_visuais from anon, authenticated;

-- a rota calcula hash e assinatura e chama esta função; aqui o banco confere cadastro, revisor, encadeamento e idempotência
create or replace function estudio_joana.registrar_aprovacao(
  p_pessoa uuid, p_tipo text, p_projeto text, p_revisao text, p_demanda text, p_protocolo text, p_hash_conteudo text,
  p_versao_marcada text, p_versao_entregue text, p_nota text, p_idem text, p_hash text, p_anterior text, p_assinatura text, p_kid text)
returns estudio_joana.aprovacoes_visuais language plpgsql security definer set search_path = estudio_joana, public as $$
declare v_papel text; v_ult text; v_ja estudio_joana.aprovacoes_visuais;
begin
  select * into v_ja from aprovacoes_visuais where idem = p_idem;
  if found then
    if v_ja.hash_conteudo = p_hash_conteudo and v_ja.tipo = p_tipo and v_ja.pessoa = p_pessoa then return v_ja; end if;
    raise exception 'idem já usado com outro conteúdo' using errcode = 'P0409';
  end if;
  select papel into v_papel from estudio_joana.acessos where projeto = p_projeto and pessoa = p_pessoa;   -- cadastro individual do D4
  if v_papel is null then raise exception 'sem cadastro' using errcode = 'P0403'; end if;
  if v_papel not in ('dono','coordenacao') or not exists (select 1 from revisores_visuais where projeto = p_projeto and pessoa = p_pessoa)
    then raise exception 'não é revisor' using errcode = 'P0403'; end if;
  perform pg_advisory_xact_lock(hashtext('aprovacoes_visuais'));
  select hash into v_ult from aprovacoes_visuais order by seq desc limit 1;
  if coalesce(v_ult, repeat('0', 64)) <> p_anterior then raise exception 'cadeia mudou: recalcule' using errcode = 'P0409'; end if;
  insert into aprovacoes_visuais (tipo, pessoa, papel, projeto, revisao, demanda, protocolo, hash_conteudo, versao_marcada, versao_entregue,
    nota, idem, anterior, hash, assinatura, kid) values (p_tipo, p_pessoa, v_papel, p_projeto, p_revisao, p_demanda, p_protocolo, p_hash_conteudo,
    p_versao_marcada, p_versao_entregue, nullif(trim(p_nota), ''), p_idem, p_anterior, p_hash, p_assinatura, p_kid) returning * into v_ja;
  return v_ja;
end $$;

-- guarda do Maestro (chamada por estudio_encaminhar antes de criar a tarefa)
create or replace function estudio_joana.guarda_maestro_visual(p_projeto text, p_demanda text, p_hash_conteudo text)
returns text language sql stable security definer set search_path = estudio_joana as $$
  select case when u.seq is null then 'sem_aprovacao'
              when u.tipo = 'revogacao' then 'revogada'
              when u.hash_conteudo <> p_hash_conteudo then 'outro_conteudo'
              else 'ok' end
  from (select 1) x left join lateral (
    select seq, tipo, hash_conteudo from aprovacoes_visuais
    where projeto = p_projeto and demanda = p_demanda and tipo <> 'aceite_entrega' order by seq desc limit 1) u on true;
$$;

-- volta (reversão): drop function estudio_joana.guarda_maestro_visual(text,text,text); drop function estudio_joana.registrar_aprovacao(...);
-- drop table estudio_joana.aprovacoes_visuais; drop table estudio_joana.revisores_visuais;  (só com autorização: apaga o histórico)

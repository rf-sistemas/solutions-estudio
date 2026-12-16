-- A4-0 · restauro de DADOS em transação (ORD-20261216-1NQ52QZN, item A-2 / pedido D3 nota 164).
-- Banco DESCARTÁVEL local (PG16). Imita só o que importa do HML (od015 v5.5/v5.7 + pts_hml.sql):
--   ordens e acionamentos_central = MUTÁVEIS (restauráveis);
--   ordem_atividade, alertas (linha) e eventos (comando, inclusive truncate) = SOMENTE-ACRÉSCIMO (nunca se restauram).
-- Rodar: supabase/testes/a4_0/rodar.sh  (cria e apaga um cluster temporário; nunca aponta para o HML).
\set ON_ERROR_STOP on
create schema pts_hml;
create table pts_hml.ordens (id bigserial primary key, codigo text unique not null, estado text not null, atualizada_em timestamptz not null default now());
create table pts_hml.ordem_atividade (id bigserial primary key, ordem bigint not null references pts_hml.ordens(id), fase text not null, em timestamptz default now());
create table pts_hml.acionamentos_central (id bigserial primary key, ordem bigint not null references pts_hml.ordens(id), resultado text not null default 'pendente', status_http int, concluido_em timestamptz);
create table pts_hml.alertas (id bigserial primary key, chave text unique not null);
create table pts_hml.eventos (id bigserial primary key, texto text);
create function pts_hml.ordem_atividade_imutavel() returns trigger language plpgsql as $$ begin raise exception 'a atividade das ordens não se altera nem se apaga'; end $$;
create function pts_hml.imutavel() returns trigger language plpgsql as $$ begin raise exception 'PTS: % é somente-acréscimo (%)', tg_table_name, tg_op using errcode = '42501'; end $$;
create trigger ordem_atividade_imutavel before update or delete on pts_hml.ordem_atividade for each row execute function pts_hml.ordem_atividade_imutavel();
create trigger alertas_imutavel before update or delete on pts_hml.alertas for each row execute function pts_hml.ordem_atividade_imutavel();
create trigger eventos_imutavel before update or delete or truncate on pts_hml.eventos for each statement execute function pts_hml.imutavel();

insert into pts_hml.ordens (codigo, estado) values ('ORD-A','concluida'), ('ORD-B','impedida'), ('ORD-C','pendente');
insert into pts_hml.ordem_atividade (ordem, fase) values (1,'recebida'), (1,'conclusao'), (2,'impedimento');
insert into pts_hml.acionamentos_central (ordem, resultado, status_http) values (1,'ok',200), (2,'falhou',503);
insert into pts_hml.alertas (chave) values ('a1');
insert into pts_hml.eventos (texto) values ('e1'), ('e2');

-- ===== PASSO 3a do checklist: backup de dados (igual ao que o Renato roda no SQL Editor) =====
create schema pts_hml_bkp_a40;
create table pts_hml_bkp_a40.ordens as table pts_hml.ordens;
create table pts_hml_bkp_a40.acionamentos_central as table pts_hml.acionamentos_central;
create table pts_hml_bkp_a40.contagens as
  select (select count(*) from pts_hml.ordens) ordens, (select count(*) from pts_hml.ordem_atividade) ordem_atividade,
         (select count(*) from pts_hml.acionamentos_central) acionamentos, (select count(*) from pts_hml.alertas) alertas,
         (select count(*) from pts_hml.eventos) eventos,
         (select md5(string_agg(o::text, '|' order by id)) from pts_hml.ordens o) md5_ordens,
         (select md5(string_agg(a::text, '|' order by id)) from pts_hml.acionamentos_central a) md5_acion;

-- ===== simula o efeito de uma A4-0 que deu errado (só dados mutáveis mudam) =====
update pts_hml.ordens set estado = 'cancelada', atualizada_em = now() + interval '1 h' where codigo in ('ORD-B','ORD-C');
update pts_hml.acionamentos_central set resultado = 'sem_retorno', status_http = null, concluido_em = now() where id = 2;
do $$ begin
  if (select md5(string_agg(o::text, '|' order by id)) from pts_hml.ordens o) = (select md5_ordens from pts_hml_bkp_a40.contagens)
  then raise exception 'FALHA: a simulação não alterou ordens'; end if; end $$;

-- ===== contraprova: restauro que tenta mexer em tabela somente-acréscimo aborta INTEIRO (nada muda) =====
\set ON_ERROR_STOP off
begin;
update pts_hml.ordens o set estado = b.estado, atualizada_em = b.atualizada_em from pts_hml_bkp_a40.ordens b where o.id = b.id;
truncate pts_hml.eventos;   -- proibido: deve abortar a transação toda
commit;
\set ON_ERROR_STOP on
do $$ begin
  if (select estado from pts_hml.ordens where codigo = 'ORD-B') <> 'cancelada'
  then raise exception 'FALHA: transação abortada deixou restauro parcial'; end if;
  raise notice 'OK contraprova: restauro que toca somente-acréscimo aborta tudo (ordens continuam como antes)'; end $$;

-- ===== PASSO 9b do checklist: RESTAURO DE DADOS EM TRANSAÇÃO (o roteiro real) =====
begin;
-- critério de parada: linha nova em ordens/atividade/alertas/eventos depois do backup = PARAR (janela não estava fechada)
do $$ declare c record; begin
  select * into c from pts_hml_bkp_a40.contagens;
  if (select count(*) from pts_hml.ordens) <> c.ordens or (select count(*) from pts_hml.ordem_atividade) <> c.ordem_atividade
     or (select count(*) from pts_hml.acionamentos_central) <> c.acionamentos or (select count(*) from pts_hml.alertas) <> c.alertas
     or (select count(*) from pts_hml.eventos) <> c.eventos
  then raise exception 'PARAR: há linha nova desde o backup; não restaure, chame o D3'; end if; end $$;
update pts_hml.ordens o set estado = b.estado, atualizada_em = b.atualizada_em from pts_hml_bkp_a40.ordens b where o.id = b.id;
update pts_hml.acionamentos_central a set resultado = b.resultado, status_http = b.status_http, concluido_em = b.concluido_em
  from pts_hml_bkp_a40.acionamentos_central b where a.id = b.id;
do $$ begin
  if (select md5(string_agg(o::text, '|' order by id)) from pts_hml.ordens o) is distinct from (select md5_ordens from pts_hml_bkp_a40.contagens)
     or (select md5(string_agg(a::text, '|' order by id)) from pts_hml.acionamentos_central a) is distinct from (select md5_acion from pts_hml_bkp_a40.contagens)
  then raise exception 'PARAR: md5 depois do restauro não confere com o backup (rollback automático)'; end if; end $$;
commit;
do $$ begin
  if (select md5(string_agg(o::text, '|' order by id)) from pts_hml.ordens o) <> (select md5_ordens from pts_hml_bkp_a40.contagens) then raise exception 'FALHA ordens'; end if;
  if (select count(*) from pts_hml.ordem_atividade) <> 3 or (select count(*) from pts_hml.eventos) <> 2 then raise exception 'FALHA somente-acréscimo mudou'; end if;
  raise notice 'OK restauro: ordens e acionamentos = backup (md5); atividade/alertas/eventos intactos'; end $$;

-- ===== contraprova do critério de parada: linha nova depois do backup → restauro recusa e nada muda =====
insert into pts_hml.ordem_atividade (ordem, fase) values (3, 'recebida');
update pts_hml.ordens set estado = 'acionada' where codigo = 'ORD-C';
\set ON_ERROR_STOP off
begin;
do $$ declare c record; begin
  select * into c from pts_hml_bkp_a40.contagens;
  if (select count(*) from pts_hml.ordem_atividade) <> c.ordem_atividade then raise exception 'PARAR: há linha nova desde o backup; não restaure, chame o D3'; end if; end $$;
update pts_hml.ordens o set estado = b.estado from pts_hml_bkp_a40.ordens b where o.id = b.id;
commit;
\set ON_ERROR_STOP on
do $$ begin
  if (select estado from pts_hml.ordens where codigo = 'ORD-C') <> 'acionada' then raise exception 'FALHA: restauro passou por cima de linha nova'; end if;
  raise notice 'OK contraprova: linha nova desde o backup → PARAR, nada restaurado'; end $$;
select 'A4-0 restauro: TUDO OK' as resultado;

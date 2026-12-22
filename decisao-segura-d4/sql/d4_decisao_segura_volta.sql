-- D4 · volta de d4_decisao_segura.sql. Idempotente. Reabre CA-1, CA-2 e CA-3. Voltar junto a pts-hml sem o patch da rota.
-- Não apaga prova: colunas e tabelas só saem se estiverem vazias. transicao_ok só volta se nenhuma tarefa tiver usado aprovada → erro,
-- porque a conferência da cadeia dessas tarefas depende dela.
begin;
drop trigger if exists d4_decisao_exige_conteudo on pts_hml.eventos;
drop trigger if exists d4_decisao_conteudo on pts_hml.decisoes;
drop trigger if exists d4_conclusao_confere_aprovacao on pts_hml.ordem_atividade;
drop function if exists public.pts_decisao_d4(text, jsonb);
drop function if exists pts_hml.d4_conclusao_confere_aprovacao();
drop function if exists pts_hml.d4_decisao_exige_conteudo();
drop function if exists pts_hml.d4_decisao_conteudo();
drop function if exists pts_hml.d4_invalidar(bigint, text, jsonb, text);
drop function if exists pts_hml.d4_vigencia(bigint);
drop function if exists pts_hml.d4_ultima_aprovacao(text);
drop function if exists pts_hml.d4_ajuste_pedido(text, text);
drop function if exists pts_hml.d4_diferenca_lida(jsonb, jsonb);
drop function if exists pts_hml.d4_diferenca(jsonb, jsonb);
drop function if exists pts_hml.d4_conteudo_central(text);
do $volta$ declare usadas boolean := false; n bigint; begin
  if to_regclass('pts_hml.d4_apresentacoes') is not null then
    if exists (select 1 from pts_hml.d4_apresentacoes) or exists (select 1 from pts_hml.d4_invalidacoes) then raise notice 'D4: há decisões registradas; tabelas e colunas ficam guardadas';
    else drop table pts_hml.d4_apresentacoes; drop table pts_hml.d4_invalidacoes; drop function pts_hml.d4_apresentacao_protegida(); end if;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'pts_hml' and table_name = 'decisoes' and column_name = 'conteudo') then
    execute 'select count(*) from pts_hml.decisoes where conteudo is not null' into n;
    if n = 0 then alter table pts_hml.decisoes drop column projeto, drop column demanda, drop column ordem, drop column repositorio, drop column ramo, drop column commit, drop column previa,
      drop column previa_sha256, drop column parecer_ordem, drop column parecer, drop column parecer_sha256, drop column conteudo_sha256, drop column conteudo; end if;
  end if;
  select exists (select 1 from (select dados->>'estado' para, lag(dados->>'estado') over (partition by tarefa order by seq) de from pts_hml.eventos where tipo = 'estado') x where de = 'aprovada' and para = 'erro') into usadas;
  if usadas then raise notice 'D4: transicao_ok fica na versão nova (há tarefa que voltou ao ciclo)';
  else execute $f$create or replace function pts_hml.transicao_ok(de text, para text) returns boolean language sql immutable set search_path = pts_hml, extensions, pg_catalog as $$
  select case
    when de in ('publicada','rejeitada','cancelada') then false
    when para = 'cancelada' then true                                   -- só humano (conferido no registrar_evento)
    when para = 'erro' then de in ('em_execucao','executada','em_teste')  -- falha de execução ou de teste
    when de = 'criada' then para = 'atribuida'
    when de = 'atribuida' then para = 'em_execucao'
    when de = 'em_execucao' then para = 'executada'
    when de = 'executada' then para = 'em_teste'
    when de = 'em_teste' then para = 'aguardando_aprovacao'
    when de = 'aguardando_aprovacao' then para in ('aprovada','rejeitada')
    when de = 'aprovada' then para = 'publicada'
    when de = 'erro' then para = 'atribuida'
    else false end $$$f$; end if;
end $volta$;
commit;

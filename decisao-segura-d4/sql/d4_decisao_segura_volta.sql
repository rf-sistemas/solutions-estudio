-- D4 · volta de d4_decisao_segura.sql. Idempotente. Reabre CA-1, CA-2 e CA-3. Voltar junto a pts-hml sem o patch da rota.
-- Não apaga prova: colunas e tabelas só saem se estiverem vazias. transicao_ok só volta se nenhuma tarefa tiver usado aprovada → erro
-- nem publicacao_autorizada, porque a conferência da cadeia dessas tarefas depende dela.
begin;
-- desfaz as trocas pontuais (o inverso exato das de d4_decisao_segura.sql). A de pts_custodia fica se houver autorização assinada com a
-- palavra do DECISAO-MAESTRO/1: sem ela a conferência independente acusaria uma assinatura boa.
do $troca$ declare x text[]; f text; novo boolean; begin
  novo := exists (select 1 from pg_constraint where conname = 'decisoes_decisao_check' and conrelid = 'pts_hml.decisoes'::regclass and pg_get_constraintdef(oid) like '%publicacao_autorizada%') and exists (select 1 from pts_hml.decisoes where decisao = 'publicacao_autorizada');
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
    if novo and x[1] like 'public.pts_custodia%' then continue; end if;
    f := pg_get_functiondef(x[1]::regprocedure); if position(x[3] in f) > 0 then execute replace(f, x[3], x[2]); end if;
  end loop;
  -- 'novo_ajuste' e 'retirada' só saem das listas se ninguém os usou
  if not exists (select 1 from pts_hml.decisoes where motivo = 'retirada') then alter table pts_hml.decisoes drop constraint if exists decisoes_motivo_check;
    alter table pts_hml.decisoes add constraint decisoes_motivo_check check (motivo in ('aprovacao','publicacao','limite_tentativas','limite_custo','limite_auditoria','sem_revisor','impedimento','agente_indisponivel','agente_parado')); end if;
  if novo or exists (select 1 from pts_hml.decisoes where decisao in ('novo_ajuste','publicacao_interrompida')) then raise notice 'D4: há publicação autorizada; a lista de resultados e a custódia ficam na versão nova';
  else alter table pts_hml.decisoes drop constraint if exists decisoes_decisao_check;
    alter table pts_hml.decisoes add constraint decisoes_decisao_check check (decisao in ('aprovada','rejeitada','publicada','liberar_nova_tentativa','cancelada','devolvida_auditoria')); end if;
end $troca$;
drop trigger if exists d4_decisao_exige_conteudo on pts_hml.eventos;
drop trigger if exists d4_decisao_conteudo on pts_hml.decisoes;
drop trigger if exists d4_conclusao_confere_aprovacao on pts_hml.ordem_atividade;
drop function if exists public.pts_decisao_d4(text, jsonb);
drop function if exists pts_hml.d4_conclusao_confere_aprovacao();
drop function if exists pts_hml.d4_decisao_exige_conteudo();
drop function if exists pts_hml.d4_decisao_conteudo();
drop function if exists pts_hml.d4_invalidar(bigint, text, jsonb, text);
drop function if exists pts_hml.d4_publicacao(text);
drop trigger if exists d4_caixa_leva_ajuste on pts_hml.caixa;
drop function if exists pts_hml.d4_caixa_leva_ajuste();
drop function if exists pts_hml.d4_retirada_impedida(text, bigint, text, text);
drop function if exists pts_hml.d4_mudou_depois(text);
drop function if exists pts_hml.d4_publica(text, text);
drop function if exists pts_hml.d4_travar(text);
drop function if exists pts_hml.d4_mesmo_conteudo(pts_hml.decisoes, jsonb);
drop function if exists pts_hml.d4_vigencia(bigint);
drop function if exists pts_hml.d4_vigencia_agora(bigint);
do $i$ begin if to_regclass('pts_hml.d4_inicios') is not null then drop function if exists pts_hml.d4_inicio(text); end if; end $i$;
drop function if exists pts_hml.d4_ultima_aprovacao(text);
drop function if exists pts_hml.d4_ajuste_pedido(text, text);
drop function if exists pts_hml.d4_diferenca_lida(jsonb, jsonb);
drop function if exists pts_hml.d4_diferenca(jsonb, jsonb);
drop function if exists pts_hml.d4_conteudo_central(text);
do $volta$ declare usadas boolean := false; n bigint; begin
  if to_regclass('pts_hml.d4_apresentacoes') is not null then
    if exists (select 1 from pts_hml.d4_apresentacoes) or exists (select 1 from pts_hml.d4_invalidacoes) or exists (select 1 from pts_hml.d4_inicios) or exists (select 1 from pts_hml.d4_retiradas) then raise notice 'D4: há decisões registradas; tabelas e colunas ficam guardadas';
    else drop table pts_hml.d4_apresentacoes; drop table pts_hml.d4_invalidacoes; drop table pts_hml.d4_publicacoes; drop table pts_hml.d4_incorporacoes; drop table pts_hml.d4_interrupcoes; drop table pts_hml.d4_inicios; drop table pts_hml.d4_retiradas;
      drop function pts_hml.d4_apresentacao_protegida(); drop function pts_hml.d4_retirada_protegida(); end if;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'pts_hml' and table_name = 'decisoes' and column_name = 'conteudo') then
    execute 'select count(*) from pts_hml.decisoes where conteudo is not null' into n;
    if n = 0 then alter table pts_hml.decisoes drop column projeto, drop column demanda, drop column ordem, drop column repositorio, drop column ramo, drop column commit, drop column previa,
      drop column previa_sha256, drop column parecer_ordem, drop column parecer, drop column parecer_sha256, drop column conteudo_sha256, drop column conteudo, drop column relatorio, drop column relatorio_sha256; end if;
  end if;
  select exists (select 1 from (select dados->>'estado' para, lag(dados->>'estado') over (partition by tarefa order by seq) de from pts_hml.eventos where tipo = 'estado') x where (de = 'aprovada' and para = 'erro') or 'publicacao_autorizada' in (de, para)) into usadas;
  if usadas then raise notice 'D4: transicao_ok fica na versão nova (há tarefa que voltou ao ciclo ou com publicação autorizada)';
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

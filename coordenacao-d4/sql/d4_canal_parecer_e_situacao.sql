-- D4 · canal da Joana: leitura do parecer (C-5) e situação da conversa (C-10) — PROPOSTA, NÃO APLICADA. Achados do D3, parecer 2d45925.
-- 1. PARECER só no COMEÇO da conclusão, a mesma forma do coordenador e da decisão final (d4_conteudo_central). Antes, em qualquer linha.
-- 2. O parecer do D3 só vira "aprovado" ou "correção" na conversa se veio pelo canal direto Ed25519: sempre nas ordens da coordenação e,
--    nas demais, quando d3_direto.so_ed25519 estiver ligado (a regra que a decisão final já usa). Sem isso vira "revisao" com o motivo.
-- 3. Conversa com VÁRIAS tarefas: a situação geral é a da tarefa mais atrasada, não a do último fato. Com uma tarefa só, nada muda.
-- 4. Ordem cancelada: a conversa dizia "A Joana vai avaliar e falar com você" (ou "A entrega está em revisão", na auditoria), e ninguém ia agir.
--    Agora só diz que foi cancelada; o que fazer em seguida vem no aviso da Joana (d4_coordenacao.sql, 'comunicar').
-- Falha fechada: trecho que não existir exatamente uma vez = nada muda. Aplicar depois de d4_canal_varias_tarefas.sql e antes de
-- d4_coordenacao.sql. Volta: d4_canal_parecer_e_situacao_volta.sql
begin;
create or replace function estudio_joana._parecer_sem_prova(p_codigo text) returns text language plpgsql stable security definer set search_path = estudio_joana, public, pg_temp as $$
declare coo boolean := false; au jsonb;
begin
  if to_regclass('pts_hml.d4_co_ordens') is not null then execute 'select exists (select 1 from pts_hml.d4_co_ordens where codigo = $1)' into coo using p_codigo; end if;
  if not coo and not coalesce((pts_hml.cfg('d3_direto')->>'so_ed25519')::boolean, false) then return null; end if;
  au := public.pts_central_d4('parecer_autenticado', jsonb_build_object('codigo', p_codigo));
  return case when not coalesce((au->>'autenticado')::boolean, false) then 'parecer do D3 sem assinatura Ed25519 válida' end;
end $$;
revoke all on function estudio_joana._parecer_sem_prova(text) from public, anon, authenticated, service_role;
do $$ declare d text := pg_get_functiondef('estudio_joana._sincronizar(text)'::regprocedure); k int;
  a text[] := array[$a$'(?n)^PARECER: (APROVADO|CORRIGIR) ordem=([^ \t]+) commit=([0-9a-f]{40}) parecer=([^ \t@]+@[0-9a-f]{40}/[^ \t]+) sha256=([0-9a-f]{64})[ \t]*$'$a$,
    $a$vin := case when r.para is distinct from 'desenvolvedor-3' and$a$];
  b text[] := array[$b$'^\s*PARECER:\s*(APROVADO|CORRIGIR)\s+ordem=(\S+)\s+commit=([0-9a-f]{40})\s+parecer=([\w.-]+/[\w.-]+@[0-9a-f]{40}/\S+)\s+sha256=([0-9a-f]{64})(?:\s|$)'$b$,
    $b$vin := case when r.para = 'desenvolvedor-3' and estudio_joana._parecer_sem_prova(r.ordem_id) is not null then estudio_joana._parecer_sem_prova(r.ordem_id) when r.para is distinct from 'desenvolvedor-3' and$b$];
begin
  if position(b[1] in d) > 0 and position(b[2] in d) > 0 then raise notice 'já aplicado'; return; end if;
  for k in 1..2 loop
    if (length(d) - length(replace(d, a[k], ''))) / length(a[k]) <> 1 then raise exception 'NÃO APLICADO: _sincronizar não é a versão esperada (trecho %)', k; end if;
    d := replace(d, a[k], b[k]);
  end loop;
  execute d;
end $$;
do $$ declare d text := pg_get_functiondef('estudio_joana._texto_solicitante(estudio_joana.eventos)'::regprocedure); k int;
  a text[] := array[$a$'cancelada' then 'Ordem cancelada. A Joana vai avaliar e falar com você.'$a$, $a$when 'revisao' then 'A entrega está em revisão.'$a$];
  b text[] := array[$b$'cancelada' then 'Ordem cancelada.'$b$, $b$when 'revisao' then case e.dados->>'fase' when 'cancelada' then 'A revisão foi cancelada.' else 'A entrega está em revisão.' end$b$];
begin
  if position(b[1] in d) > 0 and position(b[2] in d) > 0 then return; end if;
  for k in 1..2 loop
    if (length(d) - length(replace(d, a[k], ''))) / length(a[k]) <> 1 then raise exception 'NÃO APLICADO: _texto_solicitante não é a versão esperada (trecho %)', k; end if;
    d := replace(d, a[k], b[k]);
  end loop;
  execute d;
end $$;
-- a função de hoje passa a se chamar _situacao_ultima, com o mesmo texto; _situacao só decide diferente quando há 2 ou mais tarefas
do $$ begin
  if to_regprocedure('estudio_joana._situacao_ultima(text)') is null then
    execute replace(pg_get_functiondef('estudio_joana._situacao(text)'::regprocedure), 'FUNCTION estudio_joana._situacao(', 'FUNCTION estudio_joana._situacao_ultima('); end if;
end $$;
revoke all on function estudio_joana._situacao_ultima(text) from public, anon, authenticated, service_role;
create or replace function estudio_joana._situacao(p_protocolo text) returns text language sql stable as $$
  with ult as (select estudio_joana._situacao_ultima(p_protocolo) s),
  tar as (select distinct on (e.dados->>'tarefa') e.tipo from estudio_joana.eventos e where e.protocolo = p_protocolo and e.dados->>'tarefa' is not null
            and e.tipo in ('encaminhado','andamento','entrega','impedimento','correcao_solicitada','revisao','aprovado') order by e.dados->>'tarefa', e.origem_em desc, e.seq desc)
  select case when (select count(*) from tar) < 2 or ult.s not in ('encaminhado','em_execucao','entregue','impedido','correcao_solicitada','em_revisao','aprovado') then ult.s
    else (select case when bool_or(tipo = 'impedimento') then 'impedido' when bool_or(tipo = 'correcao_solicitada') then 'correcao_solicitada'
      when bool_and(tipo = 'encaminhado') then 'encaminhado' when bool_or(tipo in ('encaminhado','andamento')) then 'em_execucao'
      when bool_or(tipo = 'entrega') then 'entregue' when bool_or(tipo = 'revisao') then 'em_revisao' else 'aprovado' end from tar) end from ult $$;
commit;

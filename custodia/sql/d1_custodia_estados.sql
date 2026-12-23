-- D1 · RT-4, C-8 e C-9 (pareceres D3 da reauditoria e3c7449 e da coordenação 2ca9fc4) · 22/12/2026 · LABORATÓRIO, NÃO APLICADO NO HML.
-- Aplica DEPOIS do d4_decisao_segura.sql e do d4_coordenacao.sql (do D4). Trocas pontuais conferidas: cada trecho procurado precisa
-- aparecer exatamente uma vez, senão nada é aplicado. Volta: d1_custodia_estados_volta.sql (desfaz as mesmas trocas, texto por texto).
--
-- C-8 · estados do PTS pelos FATOS da Central. Para tarefa da coordenação autônoma (d4_co_itens) que tem ordem da Central, o agente só registra
--   (a configuração 'c8_estados_central' = true estende a regra a toda tarefa com ordem da Central — decisão do Renato):
--   em_execucao           se a ordem de execução mais recente foi RECEBIDA;
--   executada             se essa ordem foi CONCLUÍDA com uma única linha ENTREGA válida;
--   em_teste e
--   aguardando_aprovacao  se a Central tem entrega + PARECER APROVADO do auditor para o MESMO commit (pts_hml.d4_conteudo_central, do D4,
--                         que também exige o Ed25519 do D3 quando so_ed25519 estiver ligado).
--   Cada estado registrado cita o fato ('fato': ordem, commit, parecer). Repetir não duplica (a transição para o mesmo estado não existe).
--   Tarefa SEM ordem da Central segue a regra de antes. Nenhum emissor ganha projeto novo.
-- RT-4 e C-9 · a listagem da custódia (pts_custodia 'listar') passa a levar, para a conferência independente (custodia/conferir.mjs):
--   em cada decisão, 'cadeia' = os eventos ASSINADOS (com âncora) da cadeia de hash que citam aquela decisão;
--   'eventos_decisao' = todos os eventos assinados do período (cruzamento inverso: decisão apagada do banco);
--   'autorizacoes' = as autorizações COORDENA/1 (corpo + assinatura da passkey) e 'ordens_coordenadas' = as ordens que dependem delas.
begin;

-- ---------- C-8: fatos da Central para cada estado ----------
create or replace function pts_hml.d1_fato_estado(p_tarefa text, p_para text) returns jsonb
language plpgsql stable set search_path = pts_hml, pg_temp as $$
declare o record; n int; e text[]; c jsonb; coord boolean := false; pe jsonb; dev timestamptz; feito timestamptz;
begin
  if p_para not in ('em_execucao', 'executada', 'em_teste', 'aguardando_aprovacao') then return '{}'::jsonb; end if;
  if to_regclass('pts_hml.d4_co_itens') is not null then execute 'select exists (select 1 from pts_hml.d4_co_itens i where i.tarefa = $1)' into coord using p_tarefa; end if;
  -- escopo: tarefas da coordenação autônoma (Maestro/Joana, d4_co_itens); 'c8_estados_central' = true estende a toda tarefa com ordem da Central
  if coalesce((pts_hml.cfg('c8_estados_central'))::text, 'false') <> 'true' then
    if not coord then return '{}'::jsonb; end if;
  end if;
  -- fora da coordenação e sem ordem: regra de antes. Na coordenação, sem ordem não há fato nenhum
  if not coord and not exists (select 1 from pts_hml.ordens x where x.tarefa = p_tarefa) then return '{}'::jsonb; end if;
  select x.id, x.ordem_id, x.tipo into o from pts_hml.ordens x where x.tarefa = p_tarefa and (x.tipo = 'executar' or (coord and x.tipo = 'revisar')) order by x.id desc limit 1;
  if o.id is null then return jsonb_build_object('erro', 'a Central não tem ordem de execução para esta tarefa'); end if;
  -- devolvida (estado 'erro'): só fato posterior à devolução move a tarefa de novo
  select max(v.gravado_em) into dev from pts_hml.eventos v where v.tarefa = p_tarefa and v.tipo = 'estado' and v.dados->>'estado' = 'erro';
  select max(a.em) into feito from pts_hml.ordem_atividade a where a.ordem = o.id and a.fase = case p_para when 'em_execucao' then 'recebida' else 'conclusao' end;
  if coord and feito <= dev then return jsonb_build_object('erro', 'a ordem ' || o.ordem_id || ' é anterior à devolução da tarefa: falta trabalho novo'); end if;
  if o.tipo = 'revisar' and p_para <> 'em_execucao' then   -- N-6: revisão termina em executada, sem ENTREGA e sem decisão do Renato
    return case when p_para <> 'executada' then jsonb_build_object('erro', 'item de revisão termina em executada: não há entrega a aprovar')
      when feito is null then jsonb_build_object('erro', 'a ordem ' || o.ordem_id || ' não foi concluída') else jsonb_build_object('fato', jsonb_build_object('ordem', o.ordem_id, 'concluida', true)) end;
  end if;
  if p_para = 'em_execucao' then
    if not exists (select 1 from pts_hml.ordem_atividade a where a.ordem = o.id and a.fase = 'recebida') then
      return jsonb_build_object('erro', 'a ordem ' || o.ordem_id || ' ainda não foi recebida pelo agente'); end if;
    return jsonb_build_object('fato', jsonb_build_object('ordem', o.ordem_id, 'recebida', true));
  elsif p_para = 'executada' then
    select count(distinct m), max(m) into n, e from pts_hml.ordem_atividade a,
      regexp_matches(a.detalhe, '^[ \t]*ENTREGA:[ \t]*repo=([\w.-]+/[\w.-]+)[ \t]+ramo=(\S+)[ \t]+commit=([0-9a-f]{40})[ \t\r]*$', 'gn') m
     where a.ordem = o.id and a.fase = 'conclusao' and a.id = (select max(b.id) from pts_hml.ordem_atividade b where b.ordem = o.id and b.fase = 'conclusao');
    if coalesce(n, 0) <> 1 then return jsonb_build_object('erro', 'a ordem ' || o.ordem_id || ' não foi concluída com uma única linha ENTREGA válida'); end if;
    return jsonb_build_object('fato', jsonb_build_object('ordem', o.ordem_id, 'commit', e[3]));
  end if;
  if to_regprocedure('pts_hml.d4_conteudo_central(text)') is null then
    return jsonb_build_object('erro', 'a Central não confere entrega e parecer neste banco'); end if;
  c := pts_hml.d4_conteudo_central(p_tarefa);
  if c ? 'erro' then return jsonb_build_object('erro', 'sem entrega e parecer APROVADO do auditor para o mesmo commit: ' || (c->>'erro')); end if;
  if coord then   -- na coordenação o parecer é SEMPRE Ed25519, com ou sem so_ed25519
    if to_regprocedure('pts_hml.d4_co_parecer(text)') is null then return jsonb_build_object('erro', 'a coordenação instalada não confere o parecer Ed25519'); end if;
    execute 'select pts_hml.d4_co_parecer($1)' into pe using c#>>'{parecer,ordem}';
    if not coalesce((pe->>'valido')::boolean, false) then return jsonb_build_object('erro', pe->>'motivo'); end if;
  end if;
  return jsonb_build_object('fato', jsonb_build_object('ordem', c->>'ordem', 'commit', c->>'commit', 'parecer', c#>>'{parecer,ordem}', 'auditor', c#>>'{parecer,auditor}',
    'arquivo', c#>>'{parecer,arquivo}', 'sha256', c#>>'{parecer,sha256}'));
end $$;
revoke all on function pts_hml.d1_fato_estado(text, text) from public, anon, authenticated, service_role;

-- ---------- RT-4: eventos assinados (com âncora) da cadeia que citam cada decisão ----------
create or replace function pts_hml.d1_cadeia_decisao(p_decisao bigint, p_tarefa text) returns jsonb
language sql stable set search_path = pts_hml, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('seq', v.seq, 'tipo', v.tipo, 'resultado', coalesce(v.dados->>'resultado', v.dados->>'estado'),
           'por', v.por, 'em', v.gravado_em) order by v.seq), '[]'::jsonb)
    from pts_hml.eventos v
   where v.dados->>'decisao' = p_decisao::text and jsonb_typeof(v.dados->'ancora') = 'object' $$;

-- ---------- RT-4 (cruzamento inverso) e C-9 (autorizações COORDENA/1) ----------
create or replace function pts_hml.d1_custodia_extra(p jsonb) returns jsonb
language plpgsql stable set search_path = pts_hml, pg_temp as $$
declare desde timestamptz := coalesce((p->>'desde')::timestamptz, now() - interval '30 days'); r jsonb := '{}'::jsonb;
begin
  if to_regprocedure('pts_hml.d4_co_custodia(timestamptz)') is not null then   -- a leitura do D4: inclui ordem que cita a proposta mesmo sem o vínculo
    execute $q$ select jsonb_build_object(
        'autorizacoes', (select coalesce(jsonb_agg(a || jsonb_build_object('assinatura', a->'passkey')), '[]') from jsonb_array_elements(k->'autorizacoes') a),
        'ordens_coordenadas', (select coalesce(jsonb_agg(o || jsonb_build_object('ordem', o->'codigo', 'em', o->'emitida_em')), '[]') from jsonb_array_elements(k->'ordens') o),
        'suspensoes', coalesce(k->'suspensoes', '[]'), 'custos', coalesce(k->'custos', '[]')) from pts_hml.d4_co_custodia($1) k $q$ into r using desde;
  end if;
  return jsonb_build_object('conferencia', 'D1-CUSTODIA/2',
    'eventos_decisao', coalesce((select jsonb_agg(jsonb_build_object('decisao', (v.dados->>'decisao')::bigint, 'tarefa', v.tarefa, 'seq', v.seq,
        'tipo', v.tipo, 'resultado', coalesce(v.dados->>'resultado', v.dados->>'estado'), 'por', v.por, 'em', v.gravado_em) order by v.gravado_em, v.tarefa, v.seq)
       from pts_hml.eventos v where v.gravado_em >= desde and v.dados->>'decisao' ~ '^[0-9]+$' and jsonb_typeof(v.dados->'ancora') = 'object'), '[]'::jsonb)) || r;
end $$;
revoke all on function pts_hml.d1_cadeia_decisao(bigint, text) from public, anon, authenticated, service_role;
revoke all on function pts_hml.d1_custodia_extra(jsonb) from public, anon, authenticated, service_role;

-- ---------- trocas pontuais conferidas ----------
do $$
declare x text[]; def text; novo text; n int;
  trocas text[][] := array[
    -- C-8: variável do fato
    ['pts_hml.registrar_evento(text, text, int, text, timestamptz, jsonb, text)',
     $a$declare e pts_hml.emissores; t pts_hml.tarefas; ex pts_hml.eventos; v_tipo text := p_evento->>'tipo'; para text; v_seq int;$a$,
     $b$declare e pts_hml.emissores; t pts_hml.tarefas; ex pts_hml.eventos; v_tipo text := p_evento->>'tipo'; para text; v_seq int; v_fato jsonb := '{}'::jsonb;$b$],
    -- C-8: o estado só passa com o fato da Central (antes da trava de limite, depois das regras de papel e do R-PTS-03)
    ['pts_hml.registrar_evento(text, text, int, text, timestamptz, jsonb, text)',
     $a$    -- E-M6/E-M7/E-N3: com limite atingido, só a decisão do Renato destrava (ou o humano cancela)$a$,
     $b$    -- C-8 (D1): com ordem da Central, o estado segue os FATOS dela (recebida, ENTREGA, parecer APROVADO do mesmo commit)
    if not humano then
      v_fato := pts_hml.d1_fato_estado(p_tarefa, para);
      if v_fato ? 'erro' then return jsonb_build_object('status',422,'erro','C-8: ' || (v_fato->>'erro')); end if;
    end if;
    -- E-M6/E-M7/E-N3: com limite atingido, só a decisão do Renato destrava (ou o humano cancela)$b$],
    -- C-8: o estado gravado cita o fato
    ['pts_hml.registrar_evento(text, text, int, text, timestamptz, jsonb, text)',
     $a$    v_seq := pts_hml._gravar(p_tarefa, 'estado', jsonb_build_object('estado', para, 'obs', p_evento->'obs')$a$,
     $b$    v_seq := pts_hml._gravar(p_tarefa, 'estado', jsonb_build_object('estado', para, 'obs', p_evento->'obs') || v_fato$b$],
    -- RT-4: cada decisão listada leva os eventos assinados da cadeia
    ['public.pts_custodia(text, jsonb)',
     $a$      select dd.id, dd.tarefa, dd.motivo, $a$,
     $b$      select dd.id, dd.tarefa, dd.motivo, pts_hml.d1_cadeia_decisao(dd.id, dd.tarefa) cadeia, $b$],
    -- RT-4 (inverso) e C-9: eventos assinados, autorizações COORDENA/1 e ordens que dependem delas
    ['public.pts_custodia(text, jsonb)',
     $a$    return jsonb_build_object('decisoes', coalesce((select jsonb_agg(x order by x.id) from ($a$,
     $b$    return pts_hml.d1_custodia_extra(p) || jsonb_build_object('decisoes', coalesce((select jsonb_agg(x order by x.id) from ($b$]];
begin
  foreach x slice 1 in array trocas loop
    def := pg_get_functiondef(x[1]::regprocedure);
    n := (length(def) - length(replace(def, x[2], ''))) / length(x[2]);
    if n <> 1 then raise exception 'D1 C-8/RT-4: trecho esperado em % apareceu % vez(es) — nada foi aplicado', x[1], n; end if;
  end loop;
  foreach x slice 1 in array trocas loop
    def := pg_get_functiondef(x[1]::regprocedure);
    novo := replace(def, x[2], x[3]);
    execute novo;
  end loop;
end $$;

commit;

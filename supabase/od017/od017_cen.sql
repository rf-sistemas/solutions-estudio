-- OD017 · integração Central × IA própria (D1, 20/12/2026) — CEN-1, CEN-2, CEN-3 e C13-d. PREPARADO, NÃO APLICADO.
-- Sobre a cadeia implantada (ORDEM.txt até v5.10). Redefine 3 funções a partir das definições vigentes, mudando só os trechos marcados
-- "OD017", e cria 1 função auxiliar. Nenhuma tabela, gatilho, dado, permissão de tabela ou política muda.
--   CEN-1  pts_hml.registrar_evento (base: pts_hml_v4.sql)  — terminal MAESTRO/1 com rodada DECLARADA, só do destinatário, de ordem desta
--          tarefa em execução, um por (tarefa, ordem, rodada) — R-1..R-4 do parecer D3 6b18931 (rev. 2)
--   CEN-2  public.pts_api op 'tarefa' (base: pts_hml_v5_1.sql) — eventos completos numa leitura só: eventos_total, eventos_completos, paginado=false
--   CEN-3  public.pts_central op 'minhas' (base: pts_hml_v5_10_central_impedimentos.sql) — reaberturas, reaberta_em, reabertura por ordem;
--          op 'fase' devolve também a rodada atual da ordem
--   rev. 4 (pareceres D3 fd4149f e a39837f): N-4 travas FOR NO KEY UPDATE (sem impasse com o ciclo da Central); N-1b portão sobre o texto
--          normalizado (invisíveis fora + NFKC); D-1 contrato (cliente IAP v0.1.29; ramo da ordem + arquivo por rodada)
--   rev. 3 (parecer D3 ce9f97b): C-1 'minhas' e 'fase' declaram contrato CENTRAL-IAP/1.2.0; N-3 reabrir/cancelar travam tarefa→ordem;
--          N-1 marca com espaço/maiúscula fora do lugar no início da nota → 422 terminal_invalido
--   C13-d  semântica oficial: reabrir devolve a MESMA ordem a pendente numa rodada nova; terminal de rodada anterior não vale para a nova
-- Volta: supabase/od017/od017_cen_volta.sql (as 3 definições vigentes de novo + drop da auxiliar).
begin;

-- preserva a configuração (SET search_path etc.) que cada função tem HOJE no banco: create or replace a apagaria
create temporary table if not exists od017_cfg (sig regprocedure primary key, cfg text[]) on commit drop;
insert into od017_cfg select p.oid::regprocedure, p.proconfig from pg_proc p
 where p.oid in ('pts_hml.registrar_evento(text,text,integer,text,timestamptz,jsonb,text)'::regprocedure, 'public.pts_api(text,jsonb)'::regprocedure, 'public.pts_central(text,jsonb)'::regprocedure)
on conflict (sig) do nothing;

-- rodada da ordem: reaberturas oficiais (ordens de controle classe 'reabrir' aceitas, com referência a esta ordem)
create or replace function pts_hml._od017_rodada(p_ordem text) returns jsonb language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select jsonb_build_object('reaberturas', count(*)::int, 'reaberta_em', max(r.criada_em),
    'reabertura', (array_agg(r.ordem_id order by r.id desc))[1])
  from pts_hml.ordens r where r.classe = 'reabrir' and r.referencia = p_ordem and r.tipo = 'controle' and r.estado = 'concluida' $$;
revoke all on function pts_hml._od017_rodada(text) from public, anon, authenticated;

create or replace function pts_hml.registrar_evento(p_emissor text, p_tarefa text, p_seq int, p_por text, p_em timestamptz, p_evento jsonb, p_corpo_sha text)
returns jsonb language plpgsql as $$
declare e pts_hml.emissores; t pts_hml.tarefas; ex pts_hml.eventos; v_tipo text := p_evento->>'tipo'; para text; v_seq int;
  humano boolean; orq boolean; term text[]; v_norm text; rod jsonb; dup int; dup_tipo text; r_atual int; r_decl int; ordt pts_hml.ordens; teto numeric := (pts_hml.cfg('teto_usd_tarefa'))::text::numeric;
  janela int := (pts_hml.cfg('janela_relogio_min'))::text::int; res text; usd numeric; auditor boolean; ent jsonb;
begin
  select * into e from pts_hml.emissores where id = p_emissor and ativo;
  if e.id is null then return jsonb_build_object('status',403,'erro','emissor inativo'); end if;
  -- N-4 (parecer D3 fd4149f): FOR NO KEY UPDATE — continua um evento por vez por tarefa (exclusiva entre si), mas não espera o KEY SHARE
  --   que o ciclo da Central pega pela FK (insert em decisoes/ordem_atividade): sem o ciclo ordem→tarefa × tarefa→ordem, sem impasse.
  select * into t from pts_hml.tarefas where id = p_tarefa for no key update;   -- trava: um evento por vez por tarefa
  if t.id is null or not t.projeto = any (e.projetos) then return jsonb_build_object('status',404,'erro','tarefa não encontrada'); end if;
  -- ator: só os agentes do próprio emissor; humano só pelo emissor do operador e só quem está na lista de humanos (E-N6)
  humano := e.pode_humano and not (p_por = any (e.agentes));
  if humano and not pts_hml.e_humano(p_por) then
    return jsonb_build_object('status',403,'erro','E-N6: ' || p_por || ' não está na lista de humanos que decidem'); end if;
  -- OD 011 (E-N10): decisão humana só com âncora (selo externo do pts-hml depois do login do Renato), nunca por evento comum
  if humano and (p_evento->'ancora') is null then
    return jsonb_build_object('status',403,'erro','E-N10: decisão humana só pela rota de decisão do pts-hml (login do Renato + selo externo)'); end if;
  orq := e.pode_orquestrar and p_por = 'orquestrador';
  if not (p_por = any (e.agentes) or humano or orq) then
    return jsonb_build_object('status',403,'erro','este emissor não pode agir como ' || p_por); end if;
  auditor := pts_hml.e_auditor(p_por);
  -- R-PTS-08: permissão vencida bloqueia agentes (o humano continua podendo decidir)
  if not humano and t.permissao_expira is not null and t.permissao_expira < now() then
    return jsonb_build_object('status',403,'erro','R-PTS-08: permissão da tarefa venceu'); end if;
  -- papel e regra, antes do seq
  if v_tipo = 'estado' then
    para := p_evento->>'estado';
    -- E-N7: R-PTS-09 também na transição (tarefas herdadas com o auditor como executor/revisor não andam pelas mãos dele)
    if auditor and para is not null then return jsonb_build_object('status',403,'erro','R-PTS-09: o auditor independente não muda o estado da tarefa'); end if;
    if para = 'cancelada' and not humano then return jsonb_build_object('status',403,'erro','E-A1/R-PTS-01: só o humano cancela'); end if;
    if para = 'erro' and not (p_por = t.executor or orq) then return jsonb_build_object('status',403,'erro','E-A1: só o executor ou o orquestrador registram erro'); end if;
    if para = 'erro' and not orq and t.estado <> 'em_execucao' then return jsonb_build_object('status',422,'erro','o executor só registra erro durante a execução'); end if;
    if para in ('em_execucao','executada') and p_por <> t.executor then return jsonb_build_object('status',403,'erro','só o agente responsável'); end if;
    if para in ('em_teste','aguardando_aprovacao') and (t.revisor is null or p_por <> t.revisor or p_por = t.executor) then
      return jsonb_build_object('status',403,'erro','R-PTS-02: só o revisor, que não é o executor'); end if;
    if para in ('em_teste','aguardando_aprovacao') and pts_hml.mesmo_emissor(t.executor, t.revisor) then
      return jsonb_build_object('status',403,'erro','R-PTS-02 (OD 011): revisor e executor não podem ser do mesmo emissor'); end if;
    if para in ('aprovada','rejeitada','publicada') and not humano then return jsonb_build_object('status',403,'erro','R-PTS-01: só humano'); end if;
    if para = 'atribuida' and not (orq or humano) then return jsonb_build_object('status',403,'erro','só o orquestrador ou o operador atribuem'); end if;
    if para is null or not pts_hml.transicao_ok(t.estado, para) then return jsonb_build_object('status',422,'erro', t.estado || ' → ' || coalesce(para,'?') || ' não existe'); end if;
    -- R-PTS-03 presa à entrega atual (E-N1/E-N2): teste aprovado do revisor DEPOIS da entrega e evidência DESTA tentativa
    if para = 'aguardando_aprovacao' then
      ent := pts_hml._entrega_atual(p_tarefa);
      if (ent->>'entrega')::int <= (ent->>'inicio')::int then
        return jsonb_build_object('status',422,'erro','R-PTS-03: a tentativa atual não tem entrega (executada)'); end if;
      if (ent->>'teste_revisor') is distinct from 'aprovado' then
        return jsonb_build_object('status',422,'erro','R-PTS-03: precisa de teste aprovado do revisor registrado depois da entrega atual'); end if;
      if (ent->>'evidencias')::int = 0 then
        return jsonb_build_object('status',422,'erro','R-PTS-03: precisa de ao menos uma evidência da tentativa atual'); end if;
    end if;
    -- E-M6/E-M7/E-N3: com limite atingido, só a decisão do Renato destrava (ou o humano cancela)
    if t.bloqueio is not null and not (humano and para = 'cancelada') then
      return jsonb_build_object('status',423,'erro','tarefa travada: ' || t.bloqueio || ' — aguarda a decisão do Renato'); end if;
  elsif v_tipo = 'teste' then
    res := p_evento #>> '{testes,resultado}';
    if res is null or res not in ('aprovado','reprovado','parcial','nao_executado') then return jsonb_build_object('status',422,'erro','resultado de teste inválido'); end if;
    if p_por = t.executor then return jsonb_build_object('status',403,'erro','R-PTS-02: o executor não testa a própria entrega'); end if;
    if not (p_por = t.revisor or auditor) then return jsonb_build_object('status',403,'erro','só o revisor ou a auditoria independente registram teste'); end if;
    if not auditor and pts_hml.mesmo_emissor(t.executor, t.revisor) then
      return jsonb_build_object('status',403,'erro','R-PTS-02 (OD 011): revisor e executor não podem ser do mesmo emissor'); end if;
    if (p_evento #>> '{testes,origem}') = 'auditoria_independente' and not auditor then
      return jsonb_build_object('status',403,'erro','R-PTS-10: origem auditoria_independente é só da auditoria'); end if;
    if auditor and coalesce(p_evento #>> '{testes,origem}','') <> 'auditoria_independente' then
      return jsonb_build_object('status',422,'erro','R-PTS-10: teste da auditoria precisa de origem auditoria_independente'); end if;
    if auditor and (coalesce(p_evento #>> '{testes,suite,commit}','') !~ '^[0-9a-f]{7,40}$' or coalesce(p_evento #>> '{testes,suite,repositorio}','') = '') then
      return jsonb_build_object('status',422,'erro','R-PTS-10: auditoria independente precisa de testes.suite com repositório e commit'); end if;
    if t.bloqueio is not null then return jsonb_build_object('status',423,'erro','tarefa travada: ' || t.bloqueio); end if;
  elsif v_tipo = 'custo' then
    usd := pts_hml.num_ou_nulo(p_evento #>> '{custo,usd}');
    if usd is null or usd < 0 or usd > 1000 then return jsonb_build_object('status',422,'erro','custo.usd precisa ser número entre 0 e 1000'); end if;
    if not (p_por in (t.executor, coalesce(t.revisor,'')) or orq) or auditor then return jsonb_build_object('status',403,'erro','custo só do executor, do revisor ou do orquestrador'); end if;
  elsif v_tipo = 'evidencia' then
    if coalesce(p_evento #>> '{evidencia,sha256}','') !~ '^[0-9a-f]{64}$' or coalesce(p_evento #>> '{evidencia,ref}','') = '' then
      return jsonb_build_object('status',422,'erro','evidência precisa de ref e sha256'); end if;
    if not (p_por in (t.executor, coalesce(t.revisor,'')) or auditor) then return jsonb_build_object('status',403,'erro','evidência só do executor, do revisor ou da auditoria'); end if;
  elsif v_tipo = 'modelos' then
    if coalesce(p_evento->>'processamento','') not in ('local','externo','misto','nenhum') then return jsonb_build_object('status',422,'erro','processamento inválido'); end if;
    if jsonb_typeof(coalesce(p_evento->'modelos','[]')) <> 'array' then return jsonb_build_object('status',422,'erro','modelos precisa ser lista'); end if;
    if p_por <> t.executor or auditor then return jsonb_build_object('status',403,'erro','modelos só do executor'); end if;
    if t.dados_sensiveis and (p_evento->>'processamento') in ('externo','misto') then
      return jsonb_build_object('status',422,'erro','R-PTS-04: dado sensível com processamento externo'); end if;
  elsif v_tipo = 'nota' then
    if coalesce(p_evento->>'texto','') = '' then return jsonb_build_object('status',422,'erro','nota sem texto'); end if;
    -- OD 011: comunicação entre agentes — nota com "para" vira item "informar" na caixa do outro participante
    if p_evento ? 'para' then
      if p_evento->>'para' not in (t.executor, coalesce(t.revisor,'')) or p_evento->>'para' = p_por then
        return jsonb_build_object('status',422,'erro','nota "para" só a outro participante da tarefa (executor ou revisor)'); end if;
      if not exists (select 1 from pts_hml.agentes where id = p_evento->>'para' and ativo) then
        return jsonb_build_object('status',422,'erro','destinatário da nota não é agente ativo'); end if;
    end if;
  else
    return jsonb_build_object('status',422,'erro','tipo de evento desconhecido');
  end if;
  -- ordem
  if p_seq <= t.seq then
    select * into ex from pts_hml.eventos where tarefa = p_tarefa and seq = p_seq;
    return jsonb_build_object('status',409,'seq',t.seq,'idempotente', ex.corpo_sha256 is not distinct from p_corpo_sha and p_corpo_sha is not null,
      'erro', case when ex.corpo_sha256 is not distinct from p_corpo_sha and p_corpo_sha is not null then null else 'fora de ordem: o próximo seq é ' || (t.seq+1) end);
  end if;
  if p_seq <> t.seq + 1 then return jsonb_build_object('status',409,'seq',t.seq,'erro','fora de ordem: o próximo seq é ' || (t.seq+1)); end if;
  if p_em is null or abs(extract(epoch from (now() - p_em))) > janela * 60 then
    return jsonb_build_object('status',422,'erro','relógio do evento fora da janela de ' || janela || ' min'); end if;
  -- OD017 CEN-1 + R-1..R-4 (parecer D3 6b18931). Nota que COMEÇA com a marca de terminal "[MAESTRO/1 entrega|impedimento] " é terminal:
  --   formato   [MAESTRO/1 <tipo>] <ORD> r<N> <MEV-id> …   (r<N> = rodada declarada; sem r<N> = rodada 0, só aceito enquanto a ordem não foi reaberta)
  --   R-4  a ordem citada existe, não é de controle e é DESTA tarefa;
  --   R-2  só o destinatário da ordem (ordens.para) registra terminal dela — outro agente com a marca no início: 403, nada gravado;
  --   R-1  rodada declarada = rodada atual (reaberturas oficiais); anterior, futura ou ausente depois de reabrir: 409, nada gravado;
  --        ordem fora de execução (entrega: recebida/em_execucao; impedimento: também impedida, porque a fase vem antes da nota): 409;
  --   R-3  UM terminal por (tarefa, ordem, rodada), qualquer que seja o tipo: 409 duplicado.
  -- A trava da tarefa (já existente) e a trava da linha da ordem (nova, a mesma que o reabrir e as fases usam) serializam tudo.
  -- N-1 (parecer D3 ce9f97b): a marca é reconhecida também com espaço/tab/quebra antes, dentro ou logo depois dela, e sem distinguir
  --   maiúsculas; qualquer variante fora do formato exato é recusada (422 terminal_invalido) em vez de entrar como nota comum.
  -- N-1b (parecer D3 fd4149f): o portão olha o texto NORMALIZADO — sem caracteres invisíveis (formatação, largura zero, BOM, seletores) e em
  --   NFKC (colchetes e espaços de largura total, NBSP etc. viram os comuns). Qualquer variante da marca no início cai no portão; o formato
  --   exato continua conferido no texto ORIGINAL (term abaixo), então a variante recebe 422 em vez de entrar como nota comum.
  if v_tipo = 'nota' then
    v_norm := normalize(regexp_replace(coalesce(p_evento->>'texto', ''),
      '[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0]', '', 'g'), NFKC);
  end if;
  if v_tipo = 'nota' and v_norm ~* '^[[:space:]]*\[[[:space:]]*MAESTRO[[:space:]]*/[[:space:]]*1[[:space:]]+(entrega|impedimento)[[:space:]]*\]' then
    term := regexp_match(p_evento->>'texto', '^\[MAESTRO/1 (entrega|impedimento)\] (ORD-[0-9]{8}-[0-9A-Z]{8})( r(0|[1-9][0-9]{0,2}))? (MEV-[0-9a-f]{24})(\s|$)');
    if term is null then
      return jsonb_build_object('status',422,'terminal_invalido',true,'erro','terminal MAESTRO/1 fora do formato "[MAESTRO/1 <tipo>] <ORD> r<N> <MEV-…>": nada gravado'); end if;
    select * into ordt from pts_hml.ordens where ordem_id = term[2] and tipo <> 'controle' for no key update;   -- N-4
    if ordt.id is null then
      return jsonb_build_object('status',422,'ordem_invalida',true,'ordem',term[2],'erro','R-4: a ordem ' || term[2] || ' não existe na Central: nada gravado'); end if;
    if ordt.tarefa is distinct from p_tarefa then
      return jsonb_build_object('status',422,'ordem_invalida',true,'ordem',term[2],'erro','R-4: a ordem ' || term[2] || ' não é desta tarefa: nada gravado'); end if;
    if ordt.para is distinct from p_por then
      return jsonb_build_object('status',403,'nao_destinatario',true,'ordem',term[2],'erro','R-2: só ' || ordt.para || ', destinatário da ordem, registra o terminal dela; nota não pode começar com a marca de terminal: nada gravado'); end if;
    rod := pts_hml._od017_rodada(term[2]); r_atual := (rod->>'reaberturas')::int; r_decl := coalesce(term[4]::int, 0);
    if term[4] is null and r_atual > 0 then
      return jsonb_build_object('status',409,'rodada_ausente',true,'rodada_atual',r_atual,'ordem',term[2],'seq',t.seq,'erro','R-1: a ordem foi reaberta (rodada ' || r_atual || '): o terminal tem de declarar r' || r_atual || ': nada gravado'); end if;
    if r_decl <> r_atual then
      return jsonb_build_object('status',409,'rodada_vencida',r_decl < r_atual,'rodada_futura',r_decl > r_atual,'rodada_declarada',r_decl,'rodada_atual',r_atual,'ordem',term[2],'seq',t.seq,
        'erro','R-1: terminal da rodada ' || r_decl || ', mas a ordem ' || term[2] || ' está na rodada ' || r_atual || ': nada gravado'); end if;
    if not (ordt.estado in ('recebida','em_execucao') or (term[1] = 'impedimento' and ordt.estado = 'impedida')) then
      return jsonb_build_object('status',409,'ordem_fora_de_execucao',true,'estado',ordt.estado,'ordem',term[2],'seq',t.seq,
        'erro','R-1: a ordem ' || term[2] || ' está ' || ordt.estado || ': terminal só com a ordem em execução: nada gravado'); end if;
    select v.seq, x[1] into dup, dup_tipo from pts_hml.eventos v,
           lateral regexp_match(v.dados->>'texto', '^\[MAESTRO/1 (entrega|impedimento)\] (ORD-[0-9]{8}-[0-9A-Z]{8})( r(0|[1-9][0-9]{0,2}))? (MEV-[0-9a-f]{24})(\s|$)') x
     where v.tarefa = p_tarefa and v.tipo = 'nota' and v.por = ordt.para and x[2] = term[2] and coalesce(x[4]::int, 0) = r_decl
     order by v.seq limit 1;
    if dup is not null then
      return jsonb_build_object('status',409,'duplicado',true,'seq',t.seq,'seq_terminal',dup,'ordem',term[2],'tipo',dup_tipo,'rodada',r_decl,
        'erro','R-3: a ordem ' || term[2] || ' já tem terminal (' || dup_tipo || ') na rodada ' || r_decl || ' (seq ' || dup || '): nada gravado'); end if;
  end if;
  -- gravação e orquestração
  if v_tipo = 'estado' then
    v_seq := pts_hml._gravar(p_tarefa, 'estado', jsonb_build_object('estado', para, 'obs', p_evento->'obs')
      || case when humano then jsonb_build_object('decisao', p_evento->'decisao', 'resultado', para, 'motivo', p_evento->'motivo', 'ancora', p_evento->'ancora') else '{}'::jsonb end,
      p_por, p_emissor, p_em, p_corpo_sha);
    update pts_hml.tarefas set estado = para where id = p_tarefa;
    if para = 'atribuida' then
      insert into pts_hml.caixa (agente, tarefa, motivo, dados) values (t.executor, p_tarefa, case when t.tentativas + t.reprovacoes_auditoria > 0 then 'corrigir' else 'executar' end, jsonb_build_object('tentativa', t.tentativas + 1));
    elsif para = 'executada' then
      if t.revisor is null then insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (p_tarefa, 'sem_revisor', 'Entrega sem revisor definido (R-PTS-02).');
      else insert into pts_hml.caixa (agente, tarefa, motivo, dados) values (t.revisor, p_tarefa, 'auditar', jsonb_build_object('tentativa', t.tentativas + 1)); end if;
    elsif para = 'aguardando_aprovacao' then
      insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (p_tarefa, 'aprovacao', 'Teste aprovado com evidência da entrega atual. Aprovar ou rejeitar.');
    elsif para = 'erro' then
      perform pts_hml._apos_falha(p_tarefa, jsonb_build_object('motivo', coalesce(p_evento->>'obs','erro registrado por ' || p_por)));
    end if;
  elsif v_tipo = 'teste' then
    v_seq := pts_hml._gravar(p_tarefa, 'teste', p_evento->'testes', p_por, p_emissor, p_em, p_corpo_sha);
    if not auditor then update pts_hml.tarefas set ultimo_teste = res where id = p_tarefa; end if;
    if res in ('reprovado','parcial') and auditor then
      -- E-N3 (decisão da Coordenação, R-PTS-09 vigente): a reprovação da auditoria devolve para correção
      -- sem consumir tentativa de execução; contagem própria com limite (sem ciclo infinito).
      if t.estado in ('executada','em_teste','aguardando_aprovacao') then
        perform pts_hml._apos_reprovacao_auditoria(p_tarefa, p_evento->'testes', p_por);
      end if;
    elsif res in ('reprovado','parcial') and t.estado in ('em_teste','executada') then
      perform pts_hml._gravar(p_tarefa, 'estado', jsonb_build_object('estado','erro','obs','teste ' || res || ' por ' || p_por || ' — devolvido ao responsável'), 'orquestrador', 'solutions-estudio', now(), null);
      update pts_hml.tarefas set estado = 'erro' where id = p_tarefa;
      perform pts_hml._apos_falha(p_tarefa, p_evento->'testes');
    end if;
  elsif v_tipo = 'custo' then
    v_seq := pts_hml._gravar(p_tarefa, 'custo', p_evento->'custo', p_por, p_emissor, p_em, p_corpo_sha);
    update pts_hml.tarefas set custo_usd = custo_usd + usd where id = p_tarefa;
    if t.custo_usd + usd > teto and t.bloqueio is null then          -- E-M7: o teto trava a tarefa
      update pts_hml.tarefas set bloqueio = 'limite_custo' where id = p_tarefa;
      insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (p_tarefa, 'limite_custo', 'Custo acumulado US$ ' || (t.custo_usd + usd) || ' passou do teto US$ ' || teto || '.');
    end if;
  elsif v_tipo = 'evidencia' then
    v_seq := pts_hml._gravar(p_tarefa, 'evidencia', p_evento->'evidencia', p_por, p_emissor, p_em, p_corpo_sha);
    update pts_hml.tarefas set evidencias = evidencias + 1 where id = p_tarefa;
  elsif v_tipo = 'modelos' then
    v_seq := pts_hml._gravar(p_tarefa, 'modelos', jsonb_build_object('processamento', p_evento->'processamento', 'modelos', p_evento->'modelos'), p_por, p_emissor, p_em, p_corpo_sha);
    update pts_hml.tarefas set processamento = p_evento->>'processamento' where id = p_tarefa;
  else
    v_seq := pts_hml._gravar(p_tarefa, 'nota', jsonb_build_object('texto', left(p_evento->>'texto', 4000))
      || case when p_evento ? 'para' then jsonb_build_object('para', p_evento->>'para') else '{}'::jsonb end, p_por, p_emissor, p_em, p_corpo_sha);
    if p_evento ? 'para' then
      insert into pts_hml.caixa (agente, tarefa, motivo, dados) values (p_evento->>'para', p_tarefa, 'informar',
        jsonb_build_object('de', p_por, 'seq', v_seq, 'texto', left(p_evento->>'texto', 4000)));
    end if;
  end if;
  select * into t from pts_hml.tarefas where id = p_tarefa;
  return jsonb_build_object('status',201,'seq',v_seq,'seq_atual',t.seq,'estado',t.estado);
end $$;

create or replace function public.pts_api(op text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, extensions, pg_catalog as $$
declare r jsonb; e record; t pts_hml.tarefas; c record; v_tarefa text;
begin
  if op = 'inicio' then
    select id, agentes, projetos into e from pts_hml.emissores
      where token_sha256 = p->>'token_sha256' and ativo and (expira_em is null or expira_em > now());
    return jsonb_build_object(
      'emissor', case when e.id is null then null else jsonb_build_object('id', e.id, 'agentes', to_jsonb(e.agentes), 'projetos', to_jsonb(e.projetos)) end,
      'n', pts_hml.consumir_taxa(case when e.id is null then 'anon:' || coalesce(p->>'ip','?') else 'em:' || e.id end,
                                 case when e.id is null then (pts_hml.cfg('taxa_min_anonimo'))::text::int else (pts_hml.cfg('taxa_min_emissor'))::text::int end),
      'limite', case when e.id is null then pts_hml.cfg('taxa_min_anonimo') else pts_hml.cfg('taxa_min_emissor') end);
  elsif op = 'chave' then
    select k.origem, k.env_nome, s.decrypted_secret seg into c from pts_hml.chaves k left join vault.decrypted_secrets s on s.name = k.vault_nome
     where k.emissor = p->>'emissor' and k.chave_id = p->>'chave_id' and k.ativa;
    if c.origem is null then return null; end if;
    return jsonb_build_object('origem', c.origem, 'env_nome', c.env_nome, 'seg', case when c.origem = 'vault' then c.seg end);
  elsif op = 'criar' then
    return pts_hml.criar_tarefa(p->>'emissor', p->>'idem', p->'envelope', p->>'corpo_sha');
  elsif op = 'evento' then
    return pts_hml.registrar_evento(p->>'emissor', p->>'tarefa', (p->>'seq')::int, p->>'por', (p->>'em')::timestamptz, p->'evento', p->>'corpo_sha');
  elsif op = 'tarefa' then
    select * into t from pts_hml.tarefas where id = p->>'tarefa' and projeto in (select jsonb_array_elements_text(p->'projetos'));
    if t.id is null then return null; end if;
    -- OD017 CEN-2: UMA leitura (um só comando, um só instantâneo) da tarefa, de TODOS os eventos e da cadeia — nunca paginada.
    -- eventos_total = quantos eventos a tarefa tem; eventos_completos = a lista tem seq 1..N, sem buraco, e N = seq da tarefa.
    return (select jsonb_build_object('tarefa', tt.id, 'estado', tt.estado, 'seq', tt.seq, 'proximo_seq', tt.seq + 1, 'executor', tt.executor, 'revisor', tt.revisor,
      'tentativas', tt.tentativas, 'reprovacoes_auditoria', tt.reprovacoes_auditoria, 'custo_usd', tt.custo_usd, 'bloqueio', tt.bloqueio, 'envelope', tt.envelope,
      'eventos', ev.lista, 'eventos_total', ev.n,
      'eventos_completos', ev.n = tt.seq and ev.n = ev.mx and (ev.n = 0 or ev.mn = 1),
      'paginado', false,
      'cadeia', pts_hml.conferir_cadeia(tt.id))
      from pts_hml.tarefas tt,
      lateral (select coalesce(jsonb_agg(jsonb_build_object('seq',v.seq,'tipo',v.tipo,'dados',v.dados,'por',v.por,'emissor',v.emissor,
                   'em_cliente',v.em_cliente,'gravado_em',v.gravado_em,'sha256',v.sha256) order by v.seq), '[]') lista,
                   count(*)::int n, coalesce(max(v.seq),0) mx, coalesce(min(v.seq),0) mn from pts_hml.eventos v where v.tarefa = tt.id) ev
     where tt.id = t.id);
  elsif op = 'listar' then
    return jsonb_build_object('tarefas', coalesce((select jsonb_agg(to_jsonb(x) order by x.atualizado_em desc) from (
      select id, projeto, estado, seq, executor, revisor, camada, processamento, peso, tentativas, reprovacoes_auditoria, custo_usd, bloqueio, atualizado_em
        from pts_hml.tarefas where projeto in (select jsonb_array_elements_text(p->'projetos'))
         and (coalesce(p->>'estado','') = '' or estado = p->>'estado') and (coalesce(p->>'projeto','') = '' or projeto = p->>'projeto')
       order by atualizado_em desc limit 200) x), '[]'));
  elsif op = 'caixa' then
    return jsonb_build_object('itens', coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (
      select c2.id, c2.agente, c2.tarefa, c2.motivo, c2.dados, c2.criado_em, t2.estado, t2.seq as seq_atual
        from pts_hml.caixa c2 join pts_hml.tarefas t2 on t2.id = c2.tarefa
       where c2.recebido_em is null and c2.agente in (select jsonb_array_elements_text(p->'agentes'))
         and t2.projeto in (select jsonb_array_elements_text(p->'projetos')) order by c2.id limit 100) x), '[]'));
  elsif op = 'recebido' then
    update pts_hml.caixa set recebido_em = now(), encerrado = 'recebido pelo agente'
     where id = (p->>'id')::bigint and recebido_em is null and agente in (select jsonb_array_elements_text(p->'agentes')) returning jsonb_build_object('ok', true, 'id', id) into r;
    return r;
  elsif op = 'batimento' then
    with u as (update pts_hml.agentes set ultimo_batimento = now(), situacao = 'disponivel' where emissor = p->>'emissor' returning id)
    select coalesce(jsonb_agg(id), '[]') into r from u;
    return jsonb_build_object('ok', true, 'agentes', r);
  elsif op = 'agentes' then
    -- OD 015 (item 3): emissor listado em ver_agentes lê a situação de TODOS os agentes (só leitura: id, emissor, modo, ativo, situação, batimento)
    if coalesce(pts_hml.cfg('ver_agentes'), '[]'::jsonb) ? (p->>'emissor') then
      return jsonb_build_object('escopo', 'todos', 'agentes', coalesce((select jsonb_agg(jsonb_build_object('id',id,'emissor',emissor,'modo',modo,'ativo',ativo,'situacao',situacao,'ultimo_batimento',ultimo_batimento) order by id)
        from pts_hml.agentes), '[]'));
    end if;
    return jsonb_build_object('escopo', 'proprios', 'agentes', coalesce((select jsonb_agg(jsonb_build_object('id',id,'modo',modo,'ativo',ativo,'situacao',situacao,'ultimo_batimento',ultimo_batimento) order by id)
      from pts_hml.agentes where emissor = p->>'emissor'), '[]'));
  elsif op = 'arquivo_pre' then
    -- OD 015 (B-02): além do projeto, só quem participa da tarefa (executor ou revisor) ou a auditoria anexa arquivo
    if not exists (select 1 from pts_hml.tarefas t2 where t2.id = p->>'tarefa' and t2.projeto in (select jsonb_array_elements_text(p->'projetos'))
         and (t2.executor in (select jsonb_array_elements_text(coalesce(p->'agentes','[]'))) or t2.revisor in (select jsonb_array_elements_text(coalesce(p->'agentes','[]')))
              or exists (select 1 from jsonb_array_elements_text(coalesce(p->'agentes','[]')) x where pts_hml.e_auditor(x)))) then return null; end if;
    return jsonb_build_object('max', pts_hml.cfg('arquivo_max_bytes'),
      'caminho', (select caminho from pts_hml.arquivos where tarefa = p->>'tarefa' and sha256 = p->>'sha256'));
  elsif op = 'arquivo' then
    insert into pts_hml.arquivos (sha256, tarefa, nome, caminho, bytes, emissor)
      values (p->>'sha256', p->>'tarefa', p->>'nome', p->>'caminho', (p->>'bytes')::int, p->>'emissor') on conflict do nothing;
    return jsonb_build_object('ok', true);
  elsif op = 'arquivo_ler' then
    -- OD 013 (item 5, D5-05.1): leitura só por participante da tarefa (executor ou revisor) ou pela auditoria independente,
    -- dentro dos projetos do emissor e só de arquivo registrado. Qualquer outro caso = null (404, sem revelar existência).
    select a.sha256, a.bytes, a.caminho, a.tarefa into c from pts_hml.arquivos a join pts_hml.tarefas t2 on t2.id = a.tarefa
     where a.caminho = p->>'caminho' and t2.projeto in (select jsonb_array_elements_text(p->'projetos'))
       and (t2.executor in (select jsonb_array_elements_text(p->'agentes')) or t2.revisor in (select jsonb_array_elements_text(p->'agentes'))
            or exists (select 1 from jsonb_array_elements_text(p->'agentes') x where pts_hml.e_auditor(x)));
    if c.sha256 is null then return null; end if;
    return jsonb_build_object('sha256', c.sha256, 'bytes', c.bytes, 'caminho', c.caminho, 'tarefa', c.tarefa, 'max', pts_hml.cfg('arquivo_max_bytes'));
  elsif op = 'log' then
    insert into pts_hml.api_log (emissor, metodo, rota, status, ms, erro)
      values (p->>'emissor', p->>'metodo', left(p->>'rota', 200), (p->>'status')::int, (p->>'ms')::int, left(p->>'erro', 300));
    return null;
  elsif op = 'segredo_agente_teste' then
    if p->>'nome' not in ('pts_hml_token:teste-executor','pts_hml_hmac:teste-executor:k1','pts_hml_token:teste-revisor',
                          'pts_hml_hmac:teste-revisor:k1','pts_hml_token:revisor-auto','pts_hml_hmac:revisor-auto:k1') then return null; end if;
    return to_jsonb((select decrypted_secret from vault.decrypted_secrets where name = p->>'nome'));
  elsif op = 'decidir' then
    -- OD 013: sem a prova de uso único (que só o pts-hml produz, com a chave de âncora) a decisão é recusada (403)
    return pts_hml.decidir((p->>'decisao')::bigint, p->>'resultado', p->>'por', p->>'motivo', p->'ancora');
  elsif op = 'ancora_estado' then
    return jsonb_build_object('v5_desde', pts_hml.cfg('ancora_v5_desde'),
      'estado', (select jsonb_build_object('epoca', epoca, 'cabeca', cabeca, 'n', n, 'usos', usos, 'chave', chave) from pts_hml.ancora_estado where id = 1));
  elsif op = 'ancora_instalar' then
    return pts_hml.ancora_instalar((p->>'epoca')::int, p->>'cabeca', (p->>'n')::int, p->>'chave', p->>'autorizacao');
  elsif op = 'humano_por_email' then
    return (select to_jsonb(h.key) from jsonb_each_text(pts_hml.cfg('humanos_email')) h
             where lower(h.value) = lower(p->>'email') and pts_hml.e_humano(h.key)
               and exists (select 1 from public.operadores o where o.ativo and lower(o.email) = lower(p->>'email')) limit 1);
  elsif op = 'decisao' then
    return (select jsonb_build_object('id', d.id, 'tarefa', d.tarefa, 'motivo', d.motivo, 'aberta', d.decidido_em is null) from pts_hml.decisoes d where d.id = (p->>'id')::bigint);
  elsif op = 'cadeia' then
    return pts_hml.conferir_cadeia(p->>'tarefa');
  elsif op = 'eventos_humanos' then
    return coalesce((select jsonb_agg(jsonb_build_object('seq',seq,'tipo',tipo,'por',por,'dados',dados,'gravado_em',gravado_em) order by seq)
      from pts_hml.eventos where tarefa = p->>'tarefa' and pts_hml.e_humano(por)), '[]'::jsonb);
  elsif op = 'conferir_selo_estudio' then
    return to_jsonb(pts_hml.conferir_selo_estudio(p->'mensagem'));
  -- ---- OD 013, item 9: painel de homologação (só depois do login do Renato no pts-hml) ----
  elsif op = 'painel_resumo' then
    return jsonb_build_object(
      'tarefas', coalesce((select jsonb_agg(to_jsonb(x) order by x.atualizado_em desc) from (
         select id, projeto, estado, seq, executor, revisor, tentativas, custo_usd, bloqueio, atualizado_em, envelope #>> '{tarefa,titulo}' titulo
           from pts_hml.tarefas order by atualizado_em desc limit 100) x), '[]'),
      'decisoes', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'tarefa', d.tarefa, 'motivo', d.motivo, 'detalhe', d.detalhe, 'criado_em', d.criado_em,
         'titulo', t2.envelope #>> '{tarefa,titulo}', 'estado', t2.estado) order by d.id desc)
         from pts_hml.decisoes d join pts_hml.tarefas t2 on t2.id = d.tarefa where d.decidido_em is null), '[]'),
      'agentes', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'emissor', emissor, 'modo', modo, 'ativo', ativo, 'situacao', situacao, 'ultimo_batimento', ultimo_batimento) order by id)
         from pts_hml.agentes), '[]'),
      'ancora', (select jsonb_build_object('epoca', epoca, 'usos', usos, 'n', n, 'chave', chave) from pts_hml.ancora_estado where id = 1));
  elsif op = 'painel_tarefa' then
    select * into t from pts_hml.tarefas where id = p->>'tarefa';
    if t.id is null then return null; end if;
    return jsonb_build_object('tarefa', t.id, 'projeto', t.projeto, 'estado', t.estado, 'seq', t.seq, 'executor', t.executor, 'revisor', t.revisor,
      'tentativas', t.tentativas, 'custo_usd', t.custo_usd, 'bloqueio', t.bloqueio,
      'titulo', t.envelope #>> '{tarefa,titulo}', 'descricao', t.envelope #>> '{tarefa,descricao}',
      'eventos', (select coalesce(jsonb_agg(jsonb_build_object('seq',v.seq,'tipo',v.tipo,'dados',v.dados - 'ancora' - 'assinatura','por',v.por,'gravado_em',v.gravado_em) order by v.seq), '[]')
                    from pts_hml.eventos v where v.tarefa = t.id),
      'arquivos', (select coalesce(jsonb_agg(jsonb_build_object('nome', a.nome, 'caminho', a.caminho, 'sha256', a.sha256, 'bytes', a.bytes, 'emissor', a.emissor, 'em', a.em) order by a.em), '[]')
                    from pts_hml.arquivos a where a.tarefa = t.id),
      'decisoes', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'motivo', d.motivo, 'detalhe', d.detalhe, 'aberta', d.decidido_em is null, 'decisao', d.decisao, 'por', d.por, 'decidido_em', d.decidido_em) order by d.id), '[]')
                    from pts_hml.decisoes d where d.tarefa = t.id));
  elsif op = 'painel_arquivo' then
    -- o Renato lê qualquer arquivo registrado de tarefa de homologação
    return (select jsonb_build_object('sha256', a.sha256, 'bytes', a.bytes, 'caminho', a.caminho, 'tarefa', a.tarefa, 'nome', a.nome) from pts_hml.arquivos a where a.caminho = p->>'caminho');
  elsif op = 'mensagem_humana' then
    return pts_hml.mensagem_humana(p->>'tarefa', p->>'por', p->>'para', p->>'texto', p->'assinatura');
  end if;
  raise exception 'pts_api: operação desconhecida' using errcode = '22023';
end $$;

create or replace function public.pts_central(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare o pts_hml.ordens; ref pts_hml.ordens; c pts_hml.canais; n_dia int; ult timestamptz; ini timestamptz; ac bigint; reac boolean; q jsonb := p->'ord';
begin
  if op = 'emitir' then
    -- só entra ordem ORD/1 com assinatura CONFERIDA pela função (o agente confere de novo antes de agir)
    if coalesce(p->>'conferida','') <> 'true' or q is null or p->'assinatura' is null then return jsonb_build_object('status',403,'erro','ordem sem assinatura conferida não entra na central'); end if;
    if not pts_hml._origem_ok(coalesce(p->>'origem','')) then return jsonb_build_object('status',403,'erro','origem não autorizada'); end if;
    if exists (select 1 from pts_hml.ordens where ordem_id = q->>'ordem_id') then return jsonb_build_object('status',409,'erro','ordem já registrada'); end if;
    if q->>'classe' in ('reabrir','cancelar') then
      select * into ref from pts_hml.ordens where ordem_id = q->>'referencia';
      if ref.id is null then return jsonb_build_object('status',404,'erro','ordem referida inexistente'); end if;
      -- N-3 (parecer D3 ce9f97b): dois reabrir/cancelar concorrentes da mesma ordem passavam os dois. Agora trava na MESMA ordem do
      --   registrar_evento (tarefa, depois ordem) e relê a ordem já travada: o segundo vê o estado novo e recebe 409. Sem ciclo de impasse.
      perform 1 from pts_hml.tarefas where id = ref.tarefa for no key update;     -- N-4: mesmas travas, compatíveis com o KEY SHARE do ciclo
      select * into ref from pts_hml.ordens where id = ref.id for no key update;
      if q->>'emissor' <> 'renato.couto' and coalesce(ref.emissor_ord,'') <> q->>'emissor' then return jsonb_build_object('status',403,'erro','só o Renato mexe em ordem de outro emissor'); end if;
      if q->>'classe' = 'reabrir' and ref.estado <> 'impedida' then return jsonb_build_object('status',409,'erro','reabrir só ordem impedida (está ' || ref.estado || ')'); end if;
      if q->>'classe' = 'cancelar' and ref.estado in ('concluida','cancelada','recusada') then return jsonb_build_object('status',409,'erro','ordem já encerrada (' || ref.estado || ')'); end if;
      insert into pts_hml.ordens (ordem_id, codigo, para, tarefa, tipo, texto, prioridade, origem, humano, cliente_oauth, selo, ord, assinatura, emissor_ord, classe, referencia, expira_em, estado)
        values (q->>'ordem_id', q->>'ordem_id', ref.para, ref.tarefa, 'controle', q->>'texto', 'normal', p->>'origem', p->>'humano', p->>'cliente_oauth', '-', q, p->'assinatura',
                q->>'emissor', q->>'classe', q->>'referencia', (q->>'expira_em')::timestamptz, 'concluida') returning * into o;
      perform pts_hml._fase(ref.id, ref.para, case q->>'classe' when 'reabrir' then 'retomada' else 'cancelada' end,
        left(q->>'texto', 1500) || ' (ordem ' || o.ordem_id || ', por ' || (q->>'emissor') || ')', null, q->>'emissor');
      return jsonb_build_object('status',201,'codigo',o.ordem_id,'referida',ref.ordem_id,'acionar', q->>'classe' = 'reabrir', 'id_referida', ref.id);
    end if;
    if not exists (select 1 from pts_hml.agentes where id = q->>'para') then return jsonb_build_object('status',422,'erro','agente destino inexistente'); end if;
    if not exists (select 1 from pts_hml.tarefas where id = q->>'tarefa') then return jsonb_build_object('status',422,'erro','tarefa inexistente'); end if;
    insert into pts_hml.ordens (ordem_id, codigo, para, tarefa, tipo, texto, prioridade, origem, humano, cliente_oauth, selo, ord, assinatura, emissor_ord, classe, expira_em)
      values (q->>'ordem_id', q->>'ordem_id', q->>'para', q->>'tarefa', coalesce(q->>'tipo','executar'), q->>'texto', coalesce(p->>'prioridade','normal'),
              p->>'origem', p->>'humano', p->>'cliente_oauth', '-', q, p->'assinatura', q->>'emissor', q->>'classe', (q->>'expira_em')::timestamptz) returning * into o;
    update pts_hml.ordens set selo = pts_hml._selo_ordem(o) where id = o.id;
    perform pts_hml._fase(o.id, o.para, 'emitida', 'assinada por ' || o.emissor_ord || case o.origem when 'joana_mcp' then ' (MCP)' when 'agente' then ' (agente, ponte)' else ' (painel, passkey)' end, null, o.emissor_ord);
    return jsonb_build_object('status',201,'codigo',o.ordem_id,'id',o.id,'acionar', o.classe is distinct from 'credencial');
  elsif op = 'acionar_checar' then   -- a cancela; o /fire quem faz é a função
    select * into o from pts_hml.ordens where id = (p->>'id')::bigint;
    select * into c from pts_hml.canais where agente = o.para;
    reac := coalesce(p->>'reacionamento','') = 'true';                 -- chamado pelo ciclo (fila de reacionamento ou retomada)
    -- J-04: canal só aciona com JANELA aberta que liste o agente; J-03: teto contado desde o início da janela
    select jn.inicio into ini from pts_hml.janelas jn where jn.encerrada_em is null and jn.fim > now() and jn.agentes ? o.para;
    if ini is null or c.agente is null or not c.ativo or c.tipo = 'consulta' then
      -- sem janela: a ordem nova espera a janela (J-01 a põe na fila); reacionamento recusado NÃO fica silencioso (C1)
      if reac then return pts_hml._central_impedir(o, 'janela', 'sem janela aberta para o agente'); end if;
      return jsonb_build_object('acionar', false, 'motivo', case when ini is null then 'sem janela aberta para o agente' else 'canal desligado ou de consulta' end);
    end if;
    -- C3: não aciona ordem que vence antes de a sessão poder concluir
    if o.expira_em is not null and o.expira_em < now() + make_interval(mins => coalesce((pts_hml.cfg('central_validade_min_min'))::text::int, 25)) then
      return pts_hml._central_impedir(o, 'validade', 'validade insuficiente: a ordem vence às ' || to_char(o.expira_em at time zone 'UTC', 'HH24:MI"Z"') ||
        ', menos de ' || coalesce((pts_hml.cfg('central_validade_min_min'))::text::int, 25) || ' min; peça nova ordem com validade até o fim da janela');
    end if;
    select count(*), max(em) into n_dia, ult from pts_hml.acionamentos_central where agente = o.para and em >= ini;
    if n_dia >= c.limite_dia then return pts_hml._central_impedir(o, 'teto', 'teto da janela atingido (' || c.limite_dia || ' acionamentos)'); end if;
    -- C2: a retomada automática (1 por ordem) é isenta do intervalo mínimo; continua contando no teto
    if ult is not null and ult > now() - make_interval(mins => c.intervalo_min) and not (reac and o.reacionamentos >= 1) then
      return pts_hml._central_impedir(o, 'intervalo', 'intervalo mínimo do canal (' || c.intervalo_min || ' min) desde o último acionamento');
    end if;
    insert into pts_hml.acionamentos_central (ordem, agente) values (o.id, o.para) returning id into ac;
    perform pts_hml._fase(o.id, o.para, 'acionamento', 'canal ' || c.tipo || ' chamado pela função (acionamento ' || ac || case when reac and o.reacionamentos >= 1 then ', retomada' else '' end || ')', null, 'central');
    return jsonb_build_object('acionar', true, 'acionamento', ac, 'agente', o.para, 'tipo', c.tipo, 'codigo', o.ordem_id);
  elsif op = 'impedir_reacionamento' then   -- C1: a função recusou o reacionamento (assinatura não confere, vencida, custódia indisponível)
    select * into o from pts_hml.ordens where id = (p->>'id')::bigint;
    if o.id is null then return jsonb_build_object('status',404); end if;
    return pts_hml._central_impedir(o, 'assinatura', 'reacionamento recusado pela função: ' || left(coalesce(p->>'detalhe','sem detalhe'), 300));
  elsif op = 'acionamento_resultado' then
    update pts_hml.acionamentos_central set status_http = (p->>'status_http')::int, resposta = left(p->>'resposta', 300), concluido_em = now(),
      resultado = case when (p->>'status_http')::int between 200 and 299 then 'aceito' else 'falhou' end where id = (p->>'acionamento')::bigint and resultado = 'pendente' returning ordem into ac;
    if ac is not null and not ((p->>'status_http')::int between 200 and 299) then
      perform pts_hml._fase(ac, (select para from pts_hml.ordens where id = ac), 'acionamento_falhou', 'canal respondeu ' || coalesce(p->>'status_http','erro') || ': ' || left(coalesce(p->>'resposta',''), 160), null, 'central');
    end if;
    return jsonb_build_object('status',200);
  elsif op = 'ordem_ref' then
    return coalesce((select jsonb_build_object('ordem_id',ordem_id,'para',para,'tarefa',tarefa,'estado',estado,'emissor_ord',emissor_ord) from pts_hml.ordens where ordem_id = p->>'ordem_id'), '{}'::jsonb);
  elsif op = 'minhas' then   -- C-04: só o emissor DONO do agente (canais.emissor)
    return jsonb_build_object('ordens', coalesce((select jsonb_agg(jsonb_build_object('codigo',oo.ordem_id,'ord',oo.ord,'assinatura',oo.assinatura,'tarefa',oo.tarefa,'tipo',oo.tipo,
      'prioridade',oo.prioridade,'origem',oo.origem,'estado',oo.estado,'criada_em',oo.criada_em)
      -- OD017 CEN-3 / C13-d: reabertura oficial = a MESMA ordem volta a pendente numa rodada nova; rodada = nº de reaberturas
      || pts_hml._od017_rodada(oo.ordem_id) order by oo.id)
      from pts_hml.ordens oo join pts_hml.canais cc on cc.agente = oo.para and cc.emissor = p->>'emissor' join pts_hml.emissores e on e.id = cc.emissor and e.ativo
      where oo.ord is not null and oo.tipo <> 'controle' and oo.estado in ('pendente','acionada','recebida','em_execucao')), '[]'::jsonb),
      'aviso', 'confira cada ordem com custodia/ordens-core.mjs (chaves do GitHub) antes de agir; o banco não é prova',
      'contrato', 'CENTRAL-IAP/1.2.0');   -- C-1: semântica de rodada declarada (ver CONTRATO-CENTRAL-IAP-1.2.0.md)
  elsif op = 'fase' then
    select o2.* into o from pts_hml.ordens o2 join pts_hml.canais cc on cc.agente = o2.para and cc.emissor = p->>'emissor' join pts_hml.emissores e on e.id = cc.emissor and e.ativo
     where o2.ordem_id = p->>'codigo' and o2.tipo <> 'controle';
    if o.id is null then return jsonb_build_object('status',404,'erro','ordem inexistente ou de outro agente'); end if;
    if coalesce(p->>'fase','') not in ('recebida','sessao_iniciada','execucao','impedimento','conclusao') then return jsonb_build_object('status',422,'erro','fase inválida'); end if;
    if o.estado in ('concluida','cancelada','recusada') then return jsonb_build_object('status',409,'erro','ordem já encerrada (' || o.estado || ')'); end if;
    if p->>'fase' in ('impedimento','conclusao') and coalesce(p->>'detalhe','') = '' then return jsonb_build_object('status',422,'erro','impedimento e conclusão precisam de detalhe'); end if;
    perform pts_hml._fase(o.id, o.para, p->>'fase', p->>'detalhe', p->>'sessao', p->>'emissor');
    -- OD017 R-1 (d): a resposta da fase diz a rodada em que a ordem está (o executor declara essa rodada no terminal)
    -- C-1 (parecer D3 ce9f97b): a Central declara a semântica que implementa; o cliente confere antes de executar ordem reaberta
    return jsonb_build_object('status',201,'codigo',o.ordem_id,'rodada',(pts_hml._od017_rodada(o.ordem_id)->>'reaberturas')::int,'contrato','CENTRAL-IAP/1.2.0');
  elsif op = 'autorizacao_registrar' then
    insert into pts_hml.delegacao_autorizacoes (humano, conteudo_sha256, autorizacao) values (p->>'humano', p->>'conteudo_sha256', p->'autorizacao');
    return jsonb_build_object('status',201);
  elsif op in ('retomar','cancelar') then
    return jsonb_build_object('status',410,'erro','retomar e cancelar agora são ordens assinadas (classes reabrir e cancelar)');
  elsif op = 'painel' then
    return jsonb_build_object(
      'ordens', coalesce((select jsonb_agg(x order by x.id desc) from (select oo.id, oo.ordem_id codigo, oo.para, oo.tarefa, oo.tipo, oo.classe, oo.referencia, oo.emissor_ord, left(oo.texto, 300) texto, oo.prioridade, oo.origem, oo.estado, oo.criada_em, oo.atualizada_em, oo.expira_em,
          (select jsonb_agg(jsonb_build_object('fase',a.fase,'detalhe',a.detalhe,'sessao',a.sessao,'por',a.por,'em',a.em) order by a.id) from pts_hml.ordem_atividade a where a.ordem = oo.id) atividade
        from pts_hml.ordens oo where oo.criada_em > now() - make_interval(days => coalesce((p->>'dias')::int, 7)) order by oo.id desc limit 200) x), '[]'::jsonb),
      'canais', coalesce((select jsonb_agg(jsonb_build_object('agente',cc.agente,'tipo',cc.tipo,'emissor',cc.emissor,'ativo',cc.ativo,'limite_dia',cc.limite_dia,'intervalo_min',cc.intervalo_min,
          'acionamentos_24h', (select count(*) from pts_hml.acionamentos_central a where a.agente = cc.agente and a.em > now() - interval '1 day'))) from pts_hml.canais cc), '[]'::jsonb));
  end if;
  return jsonb_build_object('status',400,'erro','operação desconhecida');
end $$;

-- recoloca a configuração que cada função tinha antes (igual ao que está implantado)
do $od017$ declare r record; kv text; begin
  for r in select sig, cfg from od017_cfg where cfg is not null loop
    foreach kv in array r.cfg loop
      execute format('alter function %s set %s = %s', r.sig, split_part(kv, '=', 1), substr(kv, length(split_part(kv, '=', 1)) + 2));
    end loop;
  end loop;
end $od017$;

revoke all on function public.pts_api(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_api(text, jsonb) to service_role;
revoke all on function public.pts_central(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_central(text, jsonb) to service_role;
commit;

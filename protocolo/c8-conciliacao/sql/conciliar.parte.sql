-- ---------- parte 3 de 3 · NOVO: o conciliador ----------
-- Quem decide cada coisa (nada disso é refeito aqui):
--   SE há o que registrar   → diagnostico_central_pts (PIL-02): só o item 'conclusao_sem_transicao'
--   QUAL fato prova o estado → d1_fato_estado (regra única do D1)
--   QUEM pode registrar      → registrar_evento, sem mudança (papel, projeto, permissão, trava, sequência, cadeia de hash)
-- Só leva a tarefa de 'atribuida' ou 'em_execucao' até 'executada'. Teste, parecer e aprovação NUNCA saem daqui.
-- Tudo ou nada: falta de prova devolve 422 antes de gravar; recusa no meio da gravação é erro e desfaz a transação inteira.
--   Os dois parâmetros falham fechados (A-1 do D3): só o valor true abre; false e NULL ficam na trava.
--   p_gravar          = false (padrão): só lê e devolve o que gravaria.
--   p_acorda_revisor  = false (padrão): recusa quando 'executada' faria o motor acionar sozinho um agente automático ligado (revisor ou auditoria).
create function pts_hml.c8_conciliar(p_tarefa text, p_gravar boolean default false, p_acorda_revisor boolean default false) returns jsonb
language plpgsql volatile security invoker set search_path = pts_hml, extensions, pg_temp as $$
declare t pts_hml.tarefas; o pts_hml.ordens; acorda text; d jsonb; it jsonb; f jsonb; r jsonb; k jsonb; v_em text; para text; falta text; duvida text; quebras int; proprias int;
  coord boolean := false; feitos jsonb := '[]'::jsonb; plano jsonb := '[]'::jsonb; ordens jsonb; base jsonb;
begin
  if (pts_hml.cfg('c8_estados_central')) is distinct from 'true'::jsonb then
    return jsonb_build_object('status', 409, 'gravados', '[]'::jsonb, 'falta', 'C-8 desligado: c8_estados_central não é true (decisão do Renato)'); end if;
  select * into t from pts_hml.tarefas where id = p_tarefa for update;   -- uma conciliação por vez; a segunda já lê o que a primeira gravou
  if t.id is null then return jsonb_build_object('status', 404, 'gravados', '[]'::jsonb, 'falta', 'tarefa inexistente'); end if;
  if to_regclass('pts_hml.d4_co_itens') is not null then execute 'select exists (select 1 from pts_hml.d4_co_itens where tarefa = $1)' into coord using p_tarefa; end if;
  if coord then return jsonb_build_object('status', 409, 'tarefa', p_tarefa, 'gravados', '[]'::jsonb, 'falta', 'tarefa da coordenação: quem registra é d4_c8_registrar'); end if;

  -- o que cada ordem da tarefa pode provar: só a de execução move estado
  select coalesce(jsonb_agg(jsonb_build_object('ordem', x.ordem_id, 'tipo', x.tipo, 'para', x.para, 'estado', x.estado, 'natureza',
      case x.tipo when 'executar' then 'execucao' when 'revisar' then 'revisao' when 'auditar' then 'auditoria' when 'informar' then 'informacao' else 'outra' end,
      'move_estado', x.tipo = 'executar') order by x.id), '[]'::jsonb) into ordens from pts_hml.ordens x where x.tarefa = p_tarefa and x.tipo <> 'controle';
  base := jsonb_build_object('tarefa', p_tarefa, 'estado_antes', t.estado, 'ordens', ordens);
  d := pts_hml.diagnostico_central_pts('2000-01-01', p_tarefa);
  select x into it from jsonb_array_elements(d->'itens') x where x->>'codigo' = 'conclusao_sem_transicao';
  if it is null then
    return base || jsonb_build_object('status', 200, 'gravados', feitos, 'estado', t.estado, 'falta', null, 'motivo', 'nada a conciliar: nenhuma ordem de execução concluída está à frente do PTS',
      'diagnostico', d->'por_codigo'); end if;

  -- a ordem do fato: autêntica, do responsável pela tarefa e sem dúvida em aberto. Tudo é conferido ANTES da primeira gravação
  select * into o from pts_hml.ordens where ordem_id = it->>'ordem';
  select a.emissor into v_em from pts_hml.agentes a join pts_hml.emissores e on e.id = a.emissor and e.ativo and a.id = any (e.agentes) and t.projeto = any (e.projetos)
   where a.id = t.executor;
  select string_agg(x->>'codigo', ', ') into duvida from jsonb_array_elements(d->'itens') x where x->>'ordem' = o.ordem_id and x->>'natureza' <> 'pendencia_administrativa';
  -- as fases da ordem: cadeia de hash íntegra (mesma conta de _fase_hash), recebida e conclusão gravadas pelo próprio agente
  select count(*) into quebras from (select a.*, lag(a.hash) over (order by a.id) as ant from pts_hml.ordem_atividade a where a.ordem = o.id) a
   where a.hash_anterior is distinct from a.ant or a.hash is distinct from encode(extensions.digest(coalesce(a.hash_anterior, 'PTS-FASE/1') || '|' || a.ordem || '|' || a.agente || '|' || a.fase
     || '|' || coalesce(a.detalhe, '') || '|' || coalesce(a.sessao, '') || '|' || a.por || '|' || to_char(a.em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'sha256'), 'hex');
  select count(distinct a.fase) into proprias from pts_hml.ordem_atividade a where a.ordem = o.id and a.agente = t.executor and a.por = v_em
     and (a.fase = 'recebida' or a.id = (it#>>'{central,fase_id}')::bigint);
  -- 'executada' abre item para o revisor e aviso para a auditoria independente (caixa_substitui): o motor aciona sozinho quem não for manual
  select string_agg(a.id, ', ' order by a.id) into acorda from pts_hml.agentes a where a.id in (t.revisor, pts_hml.cfg('agente_auditoria') #>> '{}') and a.ativo and a.modo <> 'manual';
  falta := case
    when t.estado = 'criada' then 'a tarefa ainda não foi atribuída: isso é do orquestrador'
    when duvida is not null then 'a ordem ' || o.ordem_id || ' tem dúvida em aberto no diagnóstico: ' || duvida
    when o.para <> t.executor then 'a ordem ' || o.ordem_id || ' é de ' || o.para || ', e o responsável pela tarefa é ' || t.executor
    when v_em is null then 'nenhum emissor ativo de ' || t.executor || ' está autorizado no projeto ' || t.projeto
    when o.selo is distinct from pts_hml._selo_ordem(o) then 'o selo da ordem ' || o.ordem_id || ' não confere'
    when quebras > 0 then 'a cadeia de fases da ordem ' || o.ordem_id || ' não confere'
    when proprias <> 2 then 'recebida e conclusão da ordem ' || o.ordem_id || ' não foram as duas gravadas por ' || v_em
    when t.bloqueio is not null then 'tarefa travada: ' || t.bloqueio
    when t.permissao_expira < now() then 'R-PTS-08: permissão da tarefa venceu'
    when acorda is not null and p_acorda_revisor is not true then 'registrar executada faria o motor acionar o agente automático ' || acorda || ': só com p_acorda_revisor' end;
  -- os fatos, pela regra única: um para cada estado que falta
  foreach para in array case t.estado when 'atribuida' then array['em_execucao', 'executada'] else array['executada'] end loop
    exit when falta is not null;
    f := pts_hml.d1_fato_estado(p_tarefa, para);
    if f ? 'erro' or f->'fato' is null then falta := coalesce(f->>'erro', 'a regra única não devolveu fato para ' || para);
    elsif f#>>'{fato,ordem}' <> o.ordem_id or coalesce(f#>>'{fato,commit}', it#>>'{entrega,commit}') <> it#>>'{entrega,commit}' then falta := 'a regra única e o diagnóstico apontam fatos diferentes para ' || para;
    else plano := plano || jsonb_build_object('estado', para, 'por', t.executor, 'emissor', v_em, 'obs', 'C-8, registro pela Central: ordem ' || o.ordem_id || case when para = 'executada'
      then ', ramo ' || (it#>>'{entrega,ramo}') || ', commit ' || (f#>>'{fato,commit}') || ', fase ' || (it#>>'{central,fase_id}') || ' sha256 ' || (it#>>'{central,fase_hash}') else ' recebida' end); end if;
  end loop;
  if falta is not null then return base || jsonb_build_object('status', 422, 'gravados', feitos, 'estado', t.estado, 'falta', 'C-8: ' || falta); end if;
  if p_gravar is not true then return base || jsonb_build_object('status', 200, 'simulacao', true, 'gravados', feitos, 'gravaria', plano, 'estado', t.estado, 'falta', null); end if;

  -- daqui em diante, qualquer recusa é ERRO e desfaz a transação inteira. Sem bloco EXCEPTION de propósito: a trava E-M3 do registro
  -- só aceita estado gravado na transação principal, e dentro de um bloco desses (ou depois de SAVEPOINT) ela recusa
  for it in select x from jsonb_array_elements(plano) x loop
    select * into t from pts_hml.tarefas where id = p_tarefa;
    r := pts_hml.registrar_evento(v_em, p_tarefa, t.seq + 1, t.executor, now(), jsonb_build_object('tipo', 'estado', 'estado', it->'estado', 'obs', it->'obs'), null);
    if (r->>'status') is distinct from '201' then raise exception 'C-8: % recusado pelo registro: %. Nada foi gravado', it->>'estado', coalesce(r->>'erro', r::text) using errcode = 'C8F01'; end if;
    feitos := feitos || (it || jsonb_build_object('seq', r->'seq'));
  end loop;
  select * into t from pts_hml.tarefas where id = p_tarefa;
  k := pts_hml.conferir_cadeia(p_tarefa);
  if not coalesce((k->>'cadeia_ok')::boolean and (k->>'seq_continua')::boolean and (k->>'materializado_ok')::boolean and (k->>'transicoes_ok')::boolean, false) then
    raise exception 'C-8: a cadeia da tarefa não confere: %. Nada foi gravado', k using errcode = 'C8F01'; end if;
  -- o passo seguinte é só informado, com as palavras da regra única. Quem registra é o revisor; quem aprova é o Renato
  return base || jsonb_build_object('status', 201, 'gravados', feitos, 'estado', t.estado, 'falta', null, 'proximo', jsonb_build_object('estado', 'em_teste', 'quem', t.revisor, 'regra', pts_hml.d1_fato_estado(p_tarefa, 'em_teste')));
end $$;
-- ninguém recebe permissão, nem a service_role: nesta entrega só quem administra o banco chama
revoke all on function pts_hml.c8_conciliar(text, boolean, boolean) from public, anon, authenticated, service_role;

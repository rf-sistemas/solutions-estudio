-- D4 · DEV102 (segunda missão) · complemento da Entrega 2 — PROPOSTA, NÃO APLICADA. Depende de d4_fila_classificada.sql.
-- Porta nova public.pts_central_d4(op, p), aditiva: NÃO altera pts_central, pts_central_janela, central_ciclo, gatilhos, políticas,
-- credenciais nem dados existentes. Usa as operações oficiais por dentro (emitir, acionar_checar) e só acrescenta travas ANTES delas.
--   emitir_unico        = pts_central('emitir') com trava de duplicidade CONCORRENTE (agente + tarefa + finalidade, lock por chave) e
--                         decisão de NÃO acionar quando o agente está bloqueado por decisão (fica pendente para a rotina dele, sem
--                         virar impedimento) ou quando o acionamento cairia no intervalo/sessão em curso (fica "adiada", sem impedimento)
--   acionar_retomada    = retomada SEGURA de ordem pendente emitida antes da janela (a JANELA/2 não reenfileira): lock da linha,
--                         confere categoria (só pendente válida e principal), dono, janela, escopo, validade oficial ≥ mínimo,
--                         bloqueio e intervalo; se tudo certo, chama o acionar_checar oficial. Recusa NÃO vira impedimento.
--   candidatos_retomada = lista do que pode ser retomado agora e, para o resto, o motivo (só leitura)
--   abertas_chave       = (v16) as vivas da MESMA chave com finalidade, no formato de pts_central_leitura('abertas') do D1 (só leitura)
-- v16: emitir_unico aceita p.conhecidas (a decisão explícita M-4 do D1: lista EXATA das vivas) e conta o legado sem validade como vivo.
-- 4ª missão (parecer D3 0316ba8):
--   H-1 trava POR AGENTE (a mesma chave do gatilho da JANELA/2, 'central-acionamento:<agente>', reentrante) em emitir_unico, acionar_seguro
--       e acionar_retomada; emitir_unico adia também quando outra ordem do agente acabou de ser emitida para acionar (reserva de 2 min);
--   acionar_seguro      = acionar_checar oficial precedido da trava por agente + intervalo + sessão em curso (sem virar impedimento);
--   historico_tarefa    = H-2: TODAS as ordens da tarefa, sem corte de dias nem de 200 linhas, texto inteiro; 'completo' diz se veio tudo;
--   parecer_autenticado = V-5: a conclusão da ordem do D3 só vale se chegou por registro VÁLIDO do canal direto Ed25519 (d3_registros do D1);
--   G-5 (v16 final): 'conhecidas' só com origem joana_mcp SEM marca de rotina (decisão humana na conversa); rotina/outra origem → 409;
--   A-4: sem atalho 'renato.couto' na retomada (o Renato tem a classe reabrir, assinada); A-5: agente sem política = bloqueado nos dois lados.
-- Volta (H-4 + G-3): sql/d4_volta.sql — derruba antes o gatilho opcional d4_ordem_unica (se aplicado) e depois as QUATRO funções:
--   drop function public.pts_central_d4(text, jsonb); drop function public.pts_central_fila(jsonb);
--   drop function pts_hml.d4_fila_classificada(timestamptz); drop function pts_hml.d4_finalidade(text, text);
--   drop function pts_hml.d4_repos_do_projeto(text);   (S20-1)
-- Correções do parecer D3 98d7424 (S20):
--   S20-1 historico_tarefa devolve também o projeto da tarefa e os repositórios de entrega dele (pts_hml.d4_repos_do_projeto);
--   S20-2 emitir_unico não aceita mais a exceção de conhecidas: uma chave tem no máximo uma ordem viva (substitui o M-4 e o G-5 acima).
--   Volta só destas correções, para a versão anterior deste arquivo: sql/d4_s20_volta.sql
begin;
-- CX-1: este arquivo troca pts_central_d4 inteira. Com o ritmo do D1 (ad4908c) instalado, apagaria sem aviso as 4 trocas dele
do $$ begin if to_regprocedure('pts_hml.d1_no_intervalo(text,timestamptz,integer)') is not null and exists (select 1 from pg_proc where oid = to_regprocedure('public.pts_central_d4(text,jsonb)') and prosrc like '%d1_no_intervalo%') then
  raise exception 'PARAR: o ritmo da Central (D1) está instalado sobre pts_central_d4; o S20 já está aplicado: pule este passo, ou volte o ritmo antes' using errcode = 'P0001'; end if; end $$;

-- S20-1: fonte ÚNICA de projeto → repositórios de entrega. Projeto fora da lista = nenhum repositório = nada segue (inclui os de cliente).
-- Mudar a lista é mudar este arquivo, com revisão. 'teste' é o projeto interno de laboratório.
create or replace function pts_hml.d4_repos_do_projeto(p_projeto text) returns text[] language sql immutable as $$
  select case p_projeto
    when 'sol' then array['rf-sistemas/solutions-estudio']
    when 'iap' then array['rf-sistemas/ia-propria-solutions']
    when 'teste' then array['rf-sistemas/solutions-estudio', 'rf-sistemas/solutions-tests']
    else array[]::text[] end $$;
revoke all on function pts_hml.d4_repos_do_projeto(text) from public, anon, authenticated;

create or replace function public.pts_central_d4(op text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare q jsonb := p->'ord'; k text; r jsonb; o pts_hml.ordens; c pts_hml.canais; j pts_hml.janelas; pl jsonb; cat text; ult timestamptz;
  vmin int := coalesce((pts_hml.cfg('central_validade_min_min'))::text::int, 25); vivas jsonb; motivo text; lst jsonb := '[]'::jsonb; f record;
  ag text; lim int := 1000; tot int; cfgd jsonb; det text; aut boolean;
begin
  if op = 'emitir_unico' then
    if q->>'classe' in ('reabrir','cancelar') then return public.pts_central('emitir', p); end if;   -- controle: regra oficial
    k := coalesce(q->>'para','?') || '|' || coalesce(q->>'tarefa','-') || '|' || pts_hml.d4_finalidade(q->>'texto', q->>'tipo');
    perform pg_advisory_xact_lock(hashtext('d4-chave:' || k));   -- duas emissões da mesma chave ao mesmo tempo: a 2ª espera a 1ª
    select jsonb_agg(jsonb_build_object('codigo', x.codigo, 'categoria', x.categoria, 'estado', x.estado) order by x.codigo) into vivas
      from pts_hml.d4_fila_classificada(now()) x where x.chave = k and x.categoria in ('pendente_valida','em_andamento','duplicada','impedida','sem_validade_legado');
    -- S20-2 (parecer D3 98d7424): ordem ativa ÚNICA, sem exceção. A lista de conhecidas (M-4) deixou de liberar a 2ª ordem viva.
    if vivas is not null then
      return jsonb_build_object('status',409,'erro','NÃO EMITIR: já há ordem viva com a mesma chave (' || k || '); conclua, cancele ou reabra a existente', 'ordens', vivas); end if;
    r := public.pts_central('emitir', p);
    if (r->>'status')::int <> 201 or not coalesce((r->>'acionar')::boolean, false) then return r; end if;
    pl := pts_hml._central_politica(q->>'para');
    if pl is null or coalesce((pl->>'bloqueado')::boolean, true) then   -- A-5: sem política = bloqueado (igual à retomada)
      return r || jsonb_build_object('acionar', false, 'sem_acionamento', 'agente bloqueado na Central por decisão: a ordem fica pendente para a rotina do próprio agente (GET /pts/v1/ordens); nada foi desbloqueado');
    end if;
    perform pg_advisory_xact_lock(hashtext('central-acionamento:' || (q->>'para')));   -- H-1: duas emissões do MESMO agente decidem uma de cada vez
    select * into c from pts_hml.canais where agente = q->>'para';
    select max(em) into ult from pts_hml.acionamentos_central where agente = q->>'para';
    if (c.agente is not null and ult is not null and ult > now() - make_interval(mins => c.intervalo_min))
       or exists (select 1 from pts_hml.ordens x where x.para = q->>'para' and x.estado in ('acionada','recebida','em_execucao') and x.ordem_id <> q->>'ordem_id')
       -- H-1: reserva — outra ordem do agente emitida há menos de 2 min, ainda pendente, está a caminho do acionamento: esta espera
       or exists (select 1 from pts_hml.ordens x where x.para = q->>'para' and x.estado = 'pendente' and x.tipo <> 'controle' and x.ord is not null
                    and x.ordem_id <> q->>'ordem_id' and x.criada_em > now() - interval '2 minutes' and not x.reacionar
                    and coalesce(x.expira_em, now() + interval '1 day') > now()) then   -- vencida não reserva nada
      return r || jsonb_build_object('acionar', false, 'adiada', true, 'sem_acionamento', 'agente com sessão em curso ou dentro do intervalo mínimo: a ordem fica pendente (sem impedimento) e é retomada com acionar_retomada' ||
        case when ult is not null and c.agente is not null then ' a partir de ' || to_char((ult + make_interval(mins => c.intervalo_min)) at time zone 'UTC', 'HH24:MI"Z"') else '' end);
    end if;
    return r;

  elsif op in ('acionar_retomada', 'acionar_seguro') then
    select x.para into ag from pts_hml.ordens x where x.id = (p->>'id')::bigint;
    if ag is not null then perform pg_advisory_xact_lock(hashtext('central-acionamento:' || ag)); end if;   -- H-1: um acionamento por vez por agente
    select * into o from pts_hml.ordens where id = (p->>'id')::bigint for update;   -- duas retomadas da mesma ordem: a 2ª espera e vê "acionada"
    if o.id is null then return jsonb_build_object('acionar', false, 'motivo', 'ordem inexistente'); end if;
    if o.estado <> 'pendente' then return jsonb_build_object('acionar', false, 'motivo', 'ordem não está pendente (' || o.estado || '): nada a retomar'); end if;
    if op = 'acionar_seguro' then   -- logo depois de emitir_unico: só intervalo e sessão em curso, sob a trava do agente; o resto é da cancela oficial
      select * into c from pts_hml.canais where agente = o.para;
      select max(em) into ult from pts_hml.acionamentos_central where agente = o.para;
      if c.agente is not null and ult is not null and ult > now() - make_interval(mins => c.intervalo_min) then
        return jsonb_build_object('acionar', false, 'adiada', true, 'motivo', 'intervalo mínimo: a ordem fica pendente (sem impedimento) e é retomada a partir de ' || to_char((ult + make_interval(mins => c.intervalo_min)) at time zone 'UTC', 'HH24:MI"Z"')); end if;
      if exists (select 1 from pts_hml.ordens x where x.para = o.para and x.estado in ('acionada','recebida','em_execucao') and x.id <> o.id) then
        return jsonb_build_object('acionar', false, 'adiada', true, 'motivo', 'agente com sessão em curso: a ordem fica pendente (sem impedimento)'); end if;
      return public.pts_central('acionar_checar', jsonb_build_object('id', o.id));
    end if;
    if o.ord is null or o.tipo = 'controle' then return jsonb_build_object('acionar', false, 'motivo', 'só ordem assinada que não seja de controle'); end if;
    if o.reacionar then return jsonb_build_object('acionar', false, 'motivo', 'a retomada automática da Central já está com esta ordem (reacionar): não acionar em dobro'); end if;
    if coalesce(o.emissor_ord,'') <> coalesce(p->>'quem','-') then   -- A-4: sem atalho; o Renato reabre com a classe 'reabrir' (assinada)
      return jsonb_build_object('acionar', false, 'motivo', 'só o emissor da ordem retoma (o Renato usa a classe reabrir, assinada)'); end if;
    select x.categoria into cat from pts_hml.d4_fila_classificada(now()) x where x.id = o.id;
    if cat <> 'pendente_valida' then return jsonb_build_object('acionar', false, 'motivo', 'ordem ' || cat || ': não se retoma (emita nova ordem se ainda for necessária)'); end if;
    pl := pts_hml._central_politica(o.para);
    if pl is null or coalesce((pl->>'bloqueado')::boolean, true) then return jsonb_build_object('acionar', false, 'motivo', 'agente bloqueado ou sem política: a Central não o aciona (decisão do Renato)'); end if;
    select * into j from pts_hml.janelas where encerrada_em is null and fim > now() and agentes ? o.para;
    if j.id is null then return jsonb_build_object('acionar', false, 'motivo', 'sem janela aberta que liste o agente'); end if;
    if j.escopo is not null and not (j.escopo ? o.tarefa) then return jsonb_build_object('acionar', false, 'motivo', 'tarefa fora do escopo da janela'); end if;
    if o.expira_em < now() + make_interval(mins => vmin) then
      return jsonb_build_object('acionar', false, 'motivo', 'validade oficial insuficiente (vence ' || to_char(o.expira_em at time zone 'UTC', 'HH24:MI"Z"') || ', mínimo ' || vmin || ' min): emita nova ordem'); end if;
    select * into c from pts_hml.canais where agente = o.para;
    select max(em) into ult from pts_hml.acionamentos_central where agente = o.para;
    if ult is not null and ult > now() - make_interval(mins => c.intervalo_min) then
      return jsonb_build_object('acionar', false, 'motivo', 'intervalo mínimo: tente a partir de ' || to_char((ult + make_interval(mins => c.intervalo_min)) at time zone 'UTC', 'HH24:MI"Z"')); end if;
    if exists (select 1 from pts_hml.ordens x where x.para = o.para and x.estado in ('acionada','recebida','em_execucao')) then
      return jsonb_build_object('acionar', false, 'motivo', 'agente com sessão em curso: retome depois que ela terminar'); end if;
    return public.pts_central('acionar_checar', jsonb_build_object('id', o.id));   -- a cancela oficial (C3, teto, gatilho da JANELA/2)

  elsif op = 'abertas_chave' then   -- v16: MESMO formato de pts_central_leitura('abertas') do D1 (total + ordens, sem texto), por chave com finalidade
    k := coalesce(p->>'para','?') || '|' || coalesce(p->>'tarefa','-') || '|' || pts_hml.d4_finalidade(p->>'texto', p->>'tipo');
    return (with ab as (select x.* from pts_hml.d4_fila_classificada(now()) x
              where x.chave = k and x.categoria in ('pendente_valida','em_andamento','duplicada','impedida','sem_validade_legado'))
      select jsonb_build_object('total', (select count(*) from ab), 'chave', k,
        'ordens', coalesce((select jsonb_agg(jsonb_build_object('codigo', y.codigo, 'para', y.para, 'tarefa', y.tarefa, 'tipo', y.tipo, 'estado', y.estado,
          'finalidade', y.finalidade, 'categoria', y.categoria, 'criada_em', y.criada_em, 'expira_em', y.expira_em) order by y.id desc)
          from (select * from ab order by id desc limit 100) y), '[]'::jsonb)));

  elsif op = 'historico_tarefa' then   -- H-2: o ciclo inteiro da tarefa, sem corte de dias; mesmo formato das ordens do painel, texto inteiro
    select count(*) into tot from pts_hml.ordens where tarefa = p->>'tarefa';
    return jsonb_build_object('historico', jsonb_build_object('tarefa', p->>'tarefa', 'total', tot, 'completo', tot <= lim, 'lido_em', now(),
        'projeto', (select t.projeto from pts_hml.tarefas t where t.id = p->>'tarefa'),
        'repositorios', (select to_jsonb(pts_hml.d4_repos_do_projeto(t.projeto)) from pts_hml.tarefas t where t.id = p->>'tarefa')),
      'ordens', coalesce((select jsonb_agg(x order by x.id) from (select oo.id, oo.ordem_id codigo, oo.para, oo.tarefa, oo.tipo, oo.classe, oo.referencia, oo.emissor_ord,
          oo.texto, oo.prioridade, oo.origem, oo.estado, oo.criada_em, oo.atualizada_em, oo.expira_em,
          (select jsonb_agg(jsonb_build_object('fase',a.fase,'detalhe',a.detalhe,'sessao',a.sessao,'por',a.por,'em',a.em) order by a.id) from pts_hml.ordem_atividade a where a.ordem = oo.id) atividade
        from pts_hml.ordens oo where oo.tarefa = p->>'tarefa' order by oo.id limit lim) x), '[]'::jsonb));

  elsif op = 'parecer_autenticado' then   -- V-5: a ÚLTIMA conclusão da ordem chegou por registro válido do canal direto Ed25519?
    select * into o from pts_hml.ordens where ordem_id = p->>'codigo';
    cfgd := pts_hml.cfg('d3_direto');
    if o.id is null then return jsonb_build_object('autenticado', false, 'motivo', 'ordem inexistente'); end if;
    select a.detalhe into det from pts_hml.ordem_atividade a where a.ordem = o.id and a.fase = 'conclusao' order by a.id desc limit 1;
    if det is null then return jsonb_build_object('autenticado', false, 'motivo', 'ordem sem conclusão'); end if;
    if to_regclass('pts_hml.d3_registros') is null or to_regprocedure('pts_hml.d3_registro_vale(text)') is null then
      return jsonb_build_object('autenticado', false, 'motivo', 'canal direto Ed25519 não instalado (d3_registros)', 'so_ed25519', cfgd->'so_ed25519'); end if;
    execute $q$select exists (select 1 from pts_hml.d3_registros r where r.ordem = $1 and r.op = 'fase' and r.resultado < 300
        and pts_hml.d3_registro_vale(r.hash) and convert_from(r.corpo, 'UTF8')::jsonb->>'fase' = 'conclusao'
        and convert_from(r.corpo, 'UTF8')::jsonb->>'detalhe' = $2)$q$ into aut using o.ordem_id, det;
    return jsonb_build_object('autenticado', aut, 'so_ed25519', cfgd->'so_ed25519',
      'motivo', case when aut then 'conclusão = corpo de registro válido do canal direto (Ed25519)' else 'nenhum registro válido do canal direto traz esta conclusão' end);

  elsif op = 'candidatos_retomada' then
    for f in select x.id, x.codigo, x.para, x.tarefa, x.finalidade from pts_hml.d4_fila_classificada(now()) x
              join pts_hml.ordens o2 on o2.id = x.id where x.categoria = 'pendente_valida' and o2.ord is not null order by x.id loop
      select * into o from pts_hml.ordens where id = f.id;
      pl := pts_hml._central_politica(o.para);
      select * into j from pts_hml.janelas where encerrada_em is null and fim > now() and agentes ? o.para;
      select * into c from pts_hml.canais where agente = o.para;
      select max(em) into ult from pts_hml.acionamentos_central where agente = o.para;
      motivo := case
        when o.reacionar then 'retomada automática da Central em curso'
        when pl is null or coalesce((pl->>'bloqueado')::boolean, true) then 'agente bloqueado na Central (decisão): espera a rotina do próprio agente'
        when j.id is null then 'sem janela que liste o agente'
        when j.escopo is not null and not (j.escopo ? o.tarefa) then 'fora do escopo da janela'
        when o.expira_em < now() + make_interval(mins => vmin) then 'validade oficial insuficiente: emitir nova'
        when ult is not null and ult > now() - make_interval(mins => c.intervalo_min) then 'intervalo mínimo até ' || to_char((ult + make_interval(mins => c.intervalo_min)) at time zone 'UTC', 'HH24:MI"Z"')
        when exists (select 1 from pts_hml.ordens x where x.para = o.para and x.estado in ('acionada','recebida','em_execucao')) then 'agente com sessão em curso'
      end;
      lst := lst || jsonb_build_object('codigo', f.codigo, 'para', f.para, 'tarefa', f.tarefa, 'finalidade', f.finalidade, 'pode_retomar', motivo is null, 'motivo', motivo, 'id', f.id);
    end loop;
    return jsonb_build_object('lido_em', now(), 'candidatos', lst);
  end if;
  return jsonb_build_object('status',400,'erro','operação desconhecida');
end $$;
revoke all on function public.pts_central_d4(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_central_d4(text, jsonb) to service_role;
commit;

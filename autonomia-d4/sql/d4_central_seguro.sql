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
-- Volta: drop function public.pts_central_d4(text, jsonb);
begin;

create or replace function public.pts_central_d4(op text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare q jsonb := p->'ord'; k text; r jsonb; o pts_hml.ordens; c pts_hml.canais; j pts_hml.janelas; pl jsonb; cat text; ult timestamptz;
  vmin int := coalesce((pts_hml.cfg('central_validade_min_min'))::text::int, 25); vivas jsonb; motivo text; lst jsonb := '[]'::jsonb; f record;
begin
  if op = 'emitir_unico' then
    if q->>'classe' in ('reabrir','cancelar') then return public.pts_central('emitir', p); end if;   -- controle: regra oficial
    k := coalesce(q->>'para','?') || '|' || coalesce(q->>'tarefa','-') || '|' || pts_hml.d4_finalidade(q->>'texto', q->>'tipo');
    perform pg_advisory_xact_lock(hashtext('d4-chave:' || k));   -- duas emissões da mesma chave ao mesmo tempo: a 2ª espera a 1ª
    select jsonb_agg(jsonb_build_object('codigo', x.codigo, 'categoria', x.categoria, 'estado', x.estado) order by x.codigo) into vivas
      from pts_hml.d4_fila_classificada(now()) x where x.chave = k and x.categoria in ('pendente_valida','em_andamento','duplicada','impedida','sem_validade_legado');
    -- v16: a decisão explícita do D1 (M-4, ordens_abertas_conhecidas) continua valendo: só passa se a lista dada for EXATAMENTE a das vivas
    if vivas is not null and coalesce((select jsonb_agg(v->>'codigo' order by v->>'codigo') from jsonb_array_elements(vivas) v), '[]'::jsonb)
         is distinct from coalesce((select jsonb_agg(distinct cx order by cx) from jsonb_array_elements_text(coalesce(p->'conhecidas', '[]'::jsonb)) cx), '[]'::jsonb) then
      return jsonb_build_object('status',409,'erro','NÃO EMITIR: já há ordem viva com a mesma chave (' || k || ')', 'ordens', vivas); end if;
    r := public.pts_central('emitir', p);
    if (r->>'status')::int <> 201 or not coalesce((r->>'acionar')::boolean, false) then return r; end if;
    pl := pts_hml._central_politica(q->>'para');
    if coalesce((pl->>'bloqueado')::boolean, false) then
      return r || jsonb_build_object('acionar', false, 'sem_acionamento', 'agente bloqueado na Central por decisão: a ordem fica pendente para a rotina do próprio agente (GET /pts/v1/ordens); nada foi desbloqueado');
    end if;
    select * into c from pts_hml.canais where agente = q->>'para';
    select max(em) into ult from pts_hml.acionamentos_central where agente = q->>'para';
    if (c.agente is not null and ult is not null and ult > now() - make_interval(mins => c.intervalo_min))
       or exists (select 1 from pts_hml.ordens x where x.para = q->>'para' and x.estado in ('acionada','recebida','em_execucao') and x.ordem_id <> q->>'ordem_id') then
      return r || jsonb_build_object('acionar', false, 'adiada', true, 'sem_acionamento', 'agente com sessão em curso ou dentro do intervalo mínimo: a ordem fica pendente (sem impedimento) e é retomada com acionar_retomada' ||
        case when ult is not null and c.agente is not null then ' a partir de ' || to_char((ult + make_interval(mins => c.intervalo_min)) at time zone 'UTC', 'HH24:MI"Z"') else '' end);
    end if;
    return r;

  elsif op = 'acionar_retomada' then
    select * into o from pts_hml.ordens where id = (p->>'id')::bigint for update;   -- duas retomadas da mesma ordem: a 2ª espera e vê "acionada"
    if o.id is null then return jsonb_build_object('acionar', false, 'motivo', 'ordem inexistente'); end if;
    if o.estado <> 'pendente' then return jsonb_build_object('acionar', false, 'motivo', 'ordem não está pendente (' || o.estado || '): nada a retomar'); end if;
    if o.ord is null or o.tipo = 'controle' then return jsonb_build_object('acionar', false, 'motivo', 'só ordem assinada que não seja de controle'); end if;
    if o.reacionar then return jsonb_build_object('acionar', false, 'motivo', 'a retomada automática da Central já está com esta ordem (reacionar): não acionar em dobro'); end if;
    if coalesce(p->>'quem','') <> 'renato.couto' and coalesce(o.emissor_ord,'') <> coalesce(p->>'quem','') then
      return jsonb_build_object('acionar', false, 'motivo', 'só o emissor da ordem (ou o Renato) retoma'); end if;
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

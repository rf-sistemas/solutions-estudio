-- public.joana_missao_parar(jsonb) como está no HML em 28/12 (md5 70c07cf8…; origem: d1496651, integridade-missao-d2/sql/instalar.sql)
create function public.joana_missao_parar(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $f$
declare pd estudio_joana.pedidos; ev estudio_joana.eventos; m joana_memoria.missoes; v joana_memoria.missao_vetos; i joana_memoria.intencoes; o pts_hml.ordens; c jsonb; k text; ja boolean := false; susp jsonb := '[]'; titular text; era text;
begin
  if not joana_memoria._servico() then return jsonb_build_object('status', 403, 'parada', false, 'erro', 'só a função do Estúdio'); end if;
  if coalesce(p->>'op', 'parar') not in ('parar', 'conferir') or coalesce(p->>'seq', '') !~ '^[0-9]{1,18}$' then return jsonb_build_object('status', 422, 'parada', false, 'erro', 'op ou seq'); end if;
  select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
  select * into ev from estudio_joana.eventos where protocolo = pd.protocolo and seq = (p->>'seq')::bigint;
  if ev.seq is null or ev.autor <> 'solicitante' or ev.tipo not in ('pedido', 'mensagem_solicitante', 'correcao_solicitada') then return jsonb_build_object('status', 404, 'parada', false, 'comando', false, 'erro', 'mensagem do solicitante inexistente neste pedido'); end if;
  c := joana_memoria._missao_comando_parar(ev.texto);
  if c->>'acao' = 'nada' then return jsonb_build_object('status', 200, 'parada', false, 'comando', false); end if;
  if coalesce(p->>'op', 'parar') = 'parar' and not joana_memoria._missao_int_ligada() then return jsonb_build_object('status', 409, 'parada', false, 'comando', true, 'codigo', 'desligado', 'erro', 'a parada dirigida está desligada'); end if;
  select valor #>> '{}' into titular from joana_memoria.config z where z.chave = 'renato_uid';
  if titular is null or pd.solicitante::text <> titular or estudio_joana._membro(pd.projeto, pd.solicitante, 'conversar') is not null then return jsonb_build_object('status', 403, 'parada', false, 'comando', true, 'codigo', 'nao_titular', 'erro', 'só o titular para a missão'); end if;
  if c->>'acao' = 'ambigua' then return jsonb_build_object('status', 409, 'parada', false, 'comando', true, 'codigo', 'ambigua', 'erro', c->>'motivo'); end if;
  select * into m from joana_memoria.missoes y where y.codigo = c->>'missao' and y.solicitante::text = titular and y.projeto = pd.projeto;
  if m.id is null then return jsonb_build_object('status', 404, 'parada', false, 'comando', true, 'codigo', 'missao_inexistente', 'missao', c->>'missao', 'erro', 'a missão ' || (c->>'missao') || ' não existe entre as suas neste projeto'); end if;

  if coalesce(p->>'op', 'parar') = 'parar' then
    -- mesma ordem de travas do que já existe: pedido(s), missão, etapas, intenções
    for k in select distinct z from unnest(array[pd.protocolo, m.protocolo]) z order by z loop perform pg_advisory_xact_lock(hashtext('joana_encaminhar:' || k)); end loop;
    select * into v from joana_memoria.missao_vetos y where y.missao = m.id and y.protocolo = pd.protocolo and y.seq = ev.seq; ja := v.id is not null;   -- repetição da mesma mensagem: devolve o que já está gravado
    if not ja then
      -- mensagem antiga, lida antes deste contrato: reprocessar não a transforma em comando
      if exists (select 1 from joana_memoria.intencao_leituras l where l.protocolo = pd.protocolo and l.seq = ev.seq) then return jsonb_build_object('status', 409, 'parada', false, 'comando', true, 'codigo', 'mensagem_ja_lida', 'missao', m.codigo, 'erro', 'esta mensagem já tinha sido lida sem parar a missão; envie o comando de novo'); end if;
      select * into m from joana_memoria.missoes y where y.id = m.id for update; perform 1 from joana_memoria.missao_etapas y where y.missao = m.id order by y.n for update;
      if m.estado not in ('ativa', 'parada') then return jsonb_build_object('status', 409, 'parada', false, 'comando', true, 'codigo', 'missao_encerrada', 'missao', m.codigo, 'erro', 'a missão ' || m.codigo || ' já está ' || m.estado || '; não há o que parar'); end if;
      -- a leitura desta mensagem é "nenhum" para o resto da conversa; com "retom/prossig" no texto ela não pode soltar, por tabela, um veto geral anterior
      if joana_memoria._enc_norm(ev.texto) ~ '\y(?:prossig|retom)' and exists (select 1 from joana_memoria.intencoes y where y.protocolo = pd.protocolo and joana_memoria._ret_veto_geral(y) is not null) then
        return jsonb_build_object('status', 409, 'parada', false, 'comando', true, 'codigo', 'ambigua', 'missao', m.codigo, 'erro', 'há um pedido seu vetado nesta conversa e a mensagem fala em retomar; mande só o comando de parar a missão'); end if;
      era := m.estado;
      insert into joana_memoria.missao_vetos (missao, protocolo, seq, texto_sha256, antes) values (m.id, pd.protocolo, ev.seq, encode(sha256(convert_to(ev.texto, 'UTF8')), 'hex'), era) returning * into v;
      insert into joana_memoria.intencao_leituras (protocolo, seq, efeito) values (pd.protocolo, ev.seq, 'nenhum');
      if era = 'ativa' then
        update joana_memoria.missao_etapas set estado = 'parada', motivo = 'missão parada pelo titular na mensagem ' || ev.seq, atualizado_em = clock_timestamp() where missao = m.id and estado = 'em_curso';
        update joana_memoria.missoes set estado = 'parada', motivo = 'parada pelo titular na mensagem ' || ev.seq, atualizado_em = clock_timestamp() where id = m.id; end if;
      -- só o que é DESTA missão e ainda não saiu; o que a Central já acionou segue, e o que o titular mandou preservar também
      for i in select y.* from joana_memoria.intencoes y where y.finalidade = 'missao' and y.id in (select e.intencao from joana_memoria.missao_etapas e where e.missao = m.id) and y.estado in ('registrada', 'aguardando', 'emitindo', 'emitida') and y.suspensa_em is null
                 and not coalesce(c->'preservar' ? y.ordem_id, false) and not joana_memoria._missao_outra_viva(y.id, m.id) order by y.id for update loop
        select * into o from pts_hml.ordens z where z.ordem_id = i.ordem_id;   -- lida DEPOIS da trava
        if o.id is null or (o.estado = 'pendente' and not o.reacionar and not exists (select 1 from pts_hml.acionamentos_central a where a.ordem = o.id)) then
          update joana_memoria.intencoes set suspensa_msg = ev.seq, suspensa_em = clock_timestamp(), suspensa_por = 'veto', retomar_em = null, reserva = null, reserva_ate = null where id = i.id;
          insert into joana_memoria.intencao_passos (intencao, passo, detalhe) values (i.id, 'suspensa', jsonb_build_object('mensagem', ev.seq, 'por', 'veto_da_missao', 'missao', m.codigo, 'ordem', o.ordem_id, 'na_central', o.estado)); end if; end loop;
      perform joana_memoria._missao_passo(m.id, 'parada', jsonb_build_object('motivo', 'veto_dirigido', 'mensagem', ev.seq, 'protocolo', pd.protocolo, 'veto', v.id, 'antes', era));
    end if;
  end if;
  -- a prova: tudo relido das tabelas, nunca do que se acabou de mandar gravar
  select * into v from joana_memoria.missao_vetos y where y.missao = m.id and y.protocolo = pd.protocolo and y.seq = ev.seq; select * into m from joana_memoria.missoes y where y.id = m.id;
  if v.id is null or m.estado <> 'parada' or joana_memoria._missao_vetada(m) is null then return jsonb_build_object('status', 409, 'parada', false, 'comando', true, 'codigo', 'sem_prova', 'missao', m.codigo, 'erro', 'o registro não mostra a parada da missão ' || m.codigo); end if;
  select coalesce(jsonb_agg(jsonb_build_object('tarefa', y.tarefa, 'mensagem', y.seq) order by y.id), '[]') into susp from joana_memoria.intencoes y join joana_memoria.missao_etapas e on coalesce(e.intencao, e.intencao_historica) = y.id where e.missao = m.id and y.suspensa_msg = ev.seq;
  return jsonb_build_object('status', 200, 'parada', true, 'comando', true, 'ja_existia', ja, 'missao', m.codigo, 'veto', v.id, 'mensagem', v.seq, 'em', v.em, 'antes', v.antes, 'suspensas', susp,
    'seguem', (select coalesce(jsonb_agg(jsonb_build_object('codigo', z.ordem_id, 'para', z.para, 'estado', z.estado) order by z.id), '[]') from pts_hml.ordens z join pts_hml.tarefas t on t.id = z.tarefa and t.projeto = m.projeto
                 where z.ordem_id = any (array(select jsonb_array_elements_text(c->'preservar'))) or (z.estado in ('acionada', 'recebida', 'em_execucao') and z.tarefa in (select y.tarefa from joana_memoria.intencoes y join joana_memoria.missao_etapas e on coalesce(e.intencao, e.intencao_historica) = y.id where e.missao = m.id))));
end $f$;

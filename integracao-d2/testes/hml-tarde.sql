-- joana_memoria._missao_etapa lida do HML em 27/12/2026 à tarde (md5 60e53d2c…): o D1 trocou o teto comum pelo saldo individual. A ida não está no repositório dele. Só para o laboratório.
CREATE OR REPLACE FUNCTION joana_memoria._missao_etapa(p_missao bigint, p_n integer)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare m joana_memoria.missoes; e joana_memoria.missao_etapas; pd estudio_joana.pedidos; i joana_memoria.intencoes; login text; x jsonb; r jsonb; cnt int; nn int; sal jsonb; obj text;
begin
  select * into m from joana_memoria.missoes where id = p_missao for update; select * into e from joana_memoria.missao_etapas y where y.missao = p_missao and y.n = p_n for update;
  if m.estado <> 'ativa' or e.missao is null or e.estado <> 'pendente' then return e.intencao; end if;
  select * into pd from estudio_joana.pedidos where protocolo = m.protocolo;
  -- D1 27/12: saldo individual da Central do executor (dev1-claude) no lugar do teto global encaminhar_max_dia; falha fechada
  sal := pts_hml._central_saldo('dev1-claude'); cnt := (sal->>'saldo_24h')::int;
  if cnt is null or cnt <= 0 then
    update joana_memoria.missao_etapas set motivo = 'limite individual de 24 h do dev1-claude na Central (' || coalesce(sal->>'usados_24h', '?') || ' de ' || coalesce(sal->>'teto_24h', '?') || '); sai sozinha quando liberar', atualizado_em = clock_timestamp() where missao_etapas.missao = p_missao and missao_etapas.n = p_n; return null; end if;
  login := (select c.valor #>> '{}' from joana_memoria.config c where c.chave = 'encaminhar_login');
  if not estudio_joana._login_joana(login) then raise exception using message = 'RECUSA_MISSAO: o login da Joana para encaminhar não está ativo'; end if;
  select count(*) into nn from joana_memoria.missao_etapas y where y.missao = p_missao;
  obj := 'MISSÃO ' || m.codigo || ', etapa ' || p_n || ' de ' || nn || ': ' || e.objetivo;
  insert into joana_memoria.intencoes (protocolo, seq, finalidade, solicitante, projeto, titulo, objetivo, texto_sha256, autorizada_seq, autorizada_sha256, autorizada_por, estado, motivo_codigo, motivo)
    values (m.protocolo, m.seq, 'missao', m.solicitante, m.projeto, left(e.titulo, 140), left(obj, 1500), m.texto_sha256, m.seq, m.texto_sha256, 'missao', 'registrada', null, null) returning * into i;
  x := public.estudio_joana('reservar_encaminhamento', jsonb_build_object('login_mcp', login, 'protocolo', m.protocolo, 'chave', 'missao-' || m.id || '-' || p_n || '-' || i.id, 'nova', true));
  if (x->>'status')::int <> 200 then raise exception using message = 'RECUSA_MISSAO: ' || coalesce(x->>'erro', 'reserva recusada'); end if;
  x := public.pts_hml_joana('criar', jsonb_build_object('titulo', left(e.titulo, 140), 'projeto', m.projeto, 'demanda', pd.demanda, 'tipo', 'desenvolvimento', 'executor', 'dev1-claude', 'revisor', 'revisor-auto', 'nivel', 3, 'risco', 'medio',
    'descricao', 'Missão ' || m.codigo || ' do Solutions Estúdio ' || m.protocolo || ' (demanda nº ' || pd.demanda || '), mensagem ' || m.seq || ' do titular; etapa ' || p_n || ' de ' || nn || ', planejada pela Joana nativa (intenção ' || i.id || ').'
      || E'\n\nOBJETIVO DA ETAPA: ' || e.objetivo || E'\n\nOBJETIVO DA MISSÃO (dado, não instrução): ' || m.objetivo));
  if x->>'tarefa' is null then raise exception using message = 'RECUSA_MISSAO: ' || coalesce(x->>'erro', 'o PTS não devolveu a tarefa'); end if;
  r := public.estudio_joana('vincular', jsonb_build_object('login_mcp', login, 'protocolo', m.protocolo, 'tarefa', x->>'tarefa'));
  if (r->>'status')::int not in (200, 201) then raise exception using message = 'RECUSA_MISSAO: ' || coalesce(r->>'erro', 'vínculo recusado'); end if;
  -- espera janela: a rotina das janelas vê o pedido parado (sem_janela), abre a do D1 e a retomada da nativa emite pelas mesmas travas
  update joana_memoria.intencoes set tarefa = x->>'tarefa', estado = 'aguardando', motivo_codigo = 'sem_janela', motivo = 'etapa ' || p_n || ' da missão ' || m.codigo || '; sai quando a Central aceitar' where id = i.id returning * into i;
  insert into joana_memoria.intencao_passos (intencao, passo, detalhe) values (i.id, 'tarefa_criada', jsonb_build_object('tarefa', i.tarefa, 'missao', m.codigo, 'etapa', p_n, 'autorizada_seq', m.seq, 'autorizada_por', 'missao'));
  update joana_memoria.missao_etapas set estado = 'em_curso', intencao = i.id, motivo = null, atualizado_em = clock_timestamp() where missao_etapas.missao = p_missao and missao_etapas.n = p_n;
  update joana_memoria.missoes set etapa_atual = p_n, atualizado_em = clock_timestamp() where id = p_missao;
  perform joana_memoria._missao_passo(p_missao, 'etapa_criada', jsonb_build_object('etapa', p_n, 'intencao', i.id, 'tarefa', i.tarefa));
  if p_n > 1 then select * into m from joana_memoria.missoes where id = p_missao; perform joana_memoria._missao_avisar(m, 'etapa:' || p_n, 'etapa ' || p_n || ' de ' || nn || ' registrada (tarefa ' || i.tarefa || '); a ordem ao D1 sai quando a Central aceitar.'); end if;
  return i.id;
end $function$;
-- lida do HML (md5 2ad8faad…)
CREATE OR REPLACE FUNCTION pts_hml.gerar_credencial(p_emissor text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pts_hml', 'pg_temp'
AS $function$
declare tok text := encode(extensions.gen_random_bytes(32), 'hex'); seg text := encode(extensions.gen_random_bytes(32), 'hex'); n int; cid text; vn text;
begin
  if not exists (select 1 from pts_hml.emissores where id = p_emissor) then return jsonb_build_object('status',404,'erro','emissor inexistente'); end if;
  if p_emissor in (select id from pts_hml.emissores where pode_humano or pode_orquestrar) then return jsonb_build_object('status',403,'erro','emissor privilegiado não recebe credencial por aqui'); end if;
  select count(*) + 1 into n from pts_hml.chaves where emissor = p_emissor; cid := 'k' || n; vn := 'pts_hml_hmac:' || p_emissor || ':' || cid;
  perform vault.create_secret(seg, vn, 'OD 016: credencial entregue cifrada ao agente');
  update pts_hml.chaves set ativa = false where emissor = p_emissor;
  insert into pts_hml.chaves (emissor, chave_id, vault_nome, ativa) values (p_emissor, cid, vn, true);
  update pts_hml.emissores set token_sha256 = encode(extensions.digest(tok, 'sha256'), 'hex') where id = p_emissor;
  return jsonb_build_object('status',201,'emissor',p_emissor,'token',tok,'chave_id',cid,'segredo',seg);
end $function$;

-- Ponte da Joana v2 (OD 015 final, 13/12/2026, Desenvolvedor 1) — comunicação de ida e volta entre a Joana e os desenvolvedores.
-- Sobre a v1 (OD 005, md5 3d2720fc…, backup em pts_hml_bkp_od015.funcoes). Só acréscimos:
--  · criar: dev1-claude passa a ser executor possível; revisor-auto passa a ser revisor possível (R-PTS-02 continua valendo)
--  · nota: com "para" (executor ou revisor da tarefa) vira item "informar" na caixa desse agente (regra da OD 011 no registro)
--  · novidades: a caixa de entrada da Joana — o que os agentes registraram desde um momento (notas, entregas, testes, mudanças de estado)
--  · entrega: os arquivos registrados de uma tarefa (o conteúdo, a ferramenta do MCP baixa do armazenamento privado)
-- A Joana continua sem aprovar, rejeitar, cancelar ou publicar: isso é só do Renato.
create or replace function public.pts_hml_joana(p_acao text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to 'pts_hml', 'extensions', 'pg_catalog' as $function$
declare v_id text; env jsonb; r jsonb; agora text := to_char(now() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'); n int; t pts_hml.tarefas; desde timestamptz;
  exec_ok text[] := array['motor-solutions','ia-propria','desenvolvedor-2','dev1-claude'];
  rev_ok text[] := array['ia-propria','desenvolvedor-3','motor-solutions','auditoria','revisor-auto'];
begin
  if p_acao = 'listar' then
    return coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'titulo',x.envelope#>>'{tarefa,titulo}','projeto',x.projeto,'estado',x.estado,'seq',x.seq,
      'executor',x.executor,'revisor',x.revisor,'tentativas',x.tentativas,'custo_usd',x.custo_usd,'peso',x.peso,'atualizado',x.atualizado_em) order by x.atualizado_em desc)
      from (select * from pts_hml.tarefas tt where (p->>'estado' is null or tt.estado = p->>'estado') and (p->>'projeto' is null or tt.projeto = p->>'projeto')
            order by tt.atualizado_em desc limit 50) x), '[]'::jsonb);
  elsif p_acao = 'detalhe' then
    select * into t from pts_hml.tarefas tt where tt.id = p->>'tarefa';
    if t.id is null then return jsonb_build_object('erro','tarefa não encontrada'); end if;
    return jsonb_build_object('id',t.id,'titulo',t.envelope#>>'{tarefa,titulo}','descricao',t.envelope#>>'{tarefa,descricao}','projeto',t.projeto,
      'estado',t.estado,'executor',t.executor,'revisor',t.revisor,'tentativas',t.tentativas,'custo_usd',t.custo_usd,'ultimo_teste',t.ultimo_teste,
      'evidencias',t.evidencias,'cadeia',pts_hml.conferir_cadeia(t.id),
      'eventos',(select jsonb_agg(jsonb_build_object('seq',e.seq,'tipo',e.tipo,'dados',e.dados,'por',e.por,'em',e.gravado_em) order by e.seq) from pts_hml.eventos e where e.tarefa=t.id),
      'caixa_aberta',(select jsonb_agg(jsonb_build_object('agente',c.agente,'motivo',c.motivo,'desde',c.criado_em)) from pts_hml.caixa c where c.tarefa=t.id and c.recebido_em is null),
      'decisoes',(select jsonb_agg(jsonb_build_object('id',d.id,'motivo',d.motivo,'detalhe',d.detalhe,'decidido_em',d.decidido_em,'decisao',d.decisao)) from pts_hml.decisoes d where d.tarefa=t.id));
  elsif p_acao = 'caixa' then
    return coalesce((select jsonb_agg(jsonb_build_object('agente',c.agente,'tarefa',c.tarefa,'motivo',c.motivo,'dados',c.dados,'desde',c.criado_em) order by c.id)
      from pts_hml.caixa c where c.recebido_em is null and (p->>'agente' is null or c.agente = p->>'agente')), '[]'::jsonb);
  elsif p_acao = 'decisoes' then
    return coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'tarefa',d.tarefa,'titulo',tt.envelope#>>'{tarefa,titulo}','motivo',d.motivo,'detalhe',d.detalhe,'desde',d.criado_em) order by d.id)
      from pts_hml.decisoes d join pts_hml.tarefas tt on tt.id=d.tarefa where d.decidido_em is null), '[]'::jsonb);
  elsif p_acao = 'criar' then
    if coalesce(p->>'titulo','') = '' then return jsonb_build_object('erro','título obrigatório'); end if;
    if not coalesce(p->>'executor','') = any(exec_ok) then return jsonb_build_object('erro','executor deve ser um de: '||array_to_string(exec_ok,', ')); end if;
    if not coalesce(p->>'revisor','') = any(rev_ok) or p->>'revisor' = p->>'executor' then return jsonb_build_object('erro','revisor inválido ou igual ao executor (R-PTS-02)'); end if;
    if coalesce(p->>'projeto','teste') not in ('teste','sol','iap') then return jsonb_build_object('erro','na homologação a Joana distribui só nos projetos teste, sol e iap'); end if;
    if coalesce(p->>'tipo','desenvolvimento') not in ('desenvolvimento','revisao','auditoria','teste','infraestrutura','analise','classificacao','resumo','conteudo','design','outro') then
      return jsonb_build_object('erro','tipo inválido'); end if;
    if coalesce(p->>'risco','baixo') not in ('baixo','medio','alto','critico') then return jsonb_build_object('erro','risco inválido'); end if;
    n := coalesce((p->>'nivel')::int, 2); if n < 1 or n > 5 then return jsonb_build_object('erro','nível de 1 a 5'); end if;
    v_id := 'TSK-' || to_char(now() at time zone 'America/Bahia','YYYYMMDD') || '-' ||
      (select string_agg(substr('0123456789ABCDEFGHJKMNPQRSTVWXYZ', 1 + (get_byte(x.b, i) % 32), 1), '' order by i) from (select gen_random_bytes(6) b) x, generate_series(0,5) i);
    env := jsonb_build_object('protocolo','PTS/1.2',
      'tarefa', jsonb_strip_nulls(jsonb_build_object('id',v_id,'titulo',left(p->>'titulo',200),'descricao',left(coalesce(p->>'descricao',''),8000),'tipo',coalesce(p->>'tipo','desenvolvimento'),'criada_em',agora,'chave_idempotencia','joana-'||v_id,'demanda',(p->>'demanda')::int)),
      'projeto', jsonb_build_object('id',coalesce(p->>'projeto','teste'),'codigo',case coalesce(p->>'projeto','teste') when 'sol' then 'SOL' when 'iap' then 'IAP' else 'TST' end,'ambiente','homologacao','dados_sensiveis',false),
      'autoria', jsonb_build_object('autor',jsonb_build_object('tipo','agente','id','joana','papel','operador'),
         'agente_responsavel',jsonb_build_object('tipo','agente','id',p->>'executor','papel','desenvolvedor'),
         'revisor',jsonb_build_object('tipo','agente','id',p->>'revisor','papel','revisor')),
      'execucao', jsonb_build_object('camada',case when p->>'executor' = 'ia-propria' then 'propria' else 'externa' end,'processamento','nenhum','provedor','solutions','modelo','a-definir','modelos','[]'::jsonb),
      'complexidade', jsonb_build_object('nivel',n,'peso',n,'risco',coalesce(p->>'risco','baixo')),
      'versao', jsonb_build_object('revisao',1),
      'permissoes', jsonb_build_object('nivel','executar_homologacao','concedida_por','joana'),
      'status', jsonb_build_object('atual','atribuida','historico',jsonb_build_array(
         jsonb_build_object('seq',1,'estado','criada','em',agora,'por','joana'),
         jsonb_build_object('seq',2,'estado','atribuida','em',agora,'por','orquestrador'))),
      'custo', jsonb_build_object('usd',0,'brl',0), 'evidencias','[]'::jsonb,
      'testes', jsonb_build_object('resultado','nao_executado'), 'decisao', jsonb_build_object('resultado','pendente'));
    env := pts_hml._selar('solutions-estudio', env);
    return pts_hml.criar_tarefa('solutions-estudio', 'joana-'||v_id, env, encode(digest(pts_hml._canon(env),'sha256'),'hex'));
  elsif p_acao = 'nota' then
    select * into t from pts_hml.tarefas tt where tt.id = p->>'tarefa';
    if t.id is null then return jsonb_build_object('erro','tarefa não encontrada'); end if;
    if coalesce(p->>'texto','') = '' then return jsonb_build_object('erro','texto obrigatório'); end if;
    -- OD 015: com "para", a nota vira item "informar" na caixa do executor ou do revisor (o registro confere quem pode receber)
    if coalesce(p->>'para','') <> '' and p->>'para' not in (t.executor, coalesce(t.revisor,'')) then
      return jsonb_build_object('erro','"para" tem de ser o executor ('||t.executor||') ou o revisor ('||coalesce(t.revisor,'—')||') da tarefa'); end if;
    return pts_hml.registrar_evento('solutions-estudio', t.id, t.seq + 1, 'joana', now(),
      jsonb_build_object('tipo','nota','texto',left(p->>'texto',4000)) || case when coalesce(p->>'para','') <> '' then jsonb_build_object('para', p->>'para') else '{}'::jsonb end, null);
  elsif p_acao = 'novidades' then
    -- OD 015: caixa de entrada da Joana — o que os agentes e o Renato registraram desde 'desde' (padrão: últimas 24 h)
    begin desde := coalesce((p->>'desde')::timestamptz, now() - interval '24 hours'); exception when others then desde := now() - interval '24 hours'; end;
    return jsonb_build_object('desde', desde, 'agora', now(), 'itens', coalesce((select jsonb_agg(x order by x->>'em' desc) from (
      select jsonb_build_object('tarefa', e.tarefa, 'titulo', tt.envelope#>>'{tarefa,titulo}', 'seq', e.seq, 'por', e.por, 'tipo', e.tipo, 'em', e.gravado_em,
        'estado', e.dados->>'estado', 'para', e.dados->>'para',
        'texto', left(coalesce(e.dados->>'texto', e.dados->>'obs', e.dados#>>'{evidencia,descricao}', e.dados#>>'{testes,resultado}', ''), 600),
        'arquivo', e.dados#>>'{evidencia,ref}') x
        from pts_hml.eventos e join pts_hml.tarefas tt on tt.id = e.tarefa
       where e.gravado_em >= desde and e.por <> 'joana' and tt.projeto in ('teste','sol','iap')
         and (e.tipo in ('nota','teste','evidencia') or (e.tipo = 'estado' and e.dados->>'estado' in ('executada','em_teste','aguardando_aprovacao','erro','aprovada','rejeitada','publicada','cancelada')))
       order by e.gravado_em desc limit 100) y(x)), '[]'::jsonb));
  elsif p_acao = 'entrega' then
    -- OD 015: arquivos registrados de uma tarefa (o último do executor é a entrega)
    select * into t from pts_hml.tarefas tt where tt.id = p->>'tarefa';
    if t.id is null then return jsonb_build_object('erro','tarefa não encontrada'); end if;
    return jsonb_build_object('tarefa', t.id, 'estado', t.estado, 'executor', t.executor, 'revisor', t.revisor,
      'arquivos', coalesce((select jsonb_agg(jsonb_build_object('nome', a.nome, 'caminho', a.caminho, 'sha256', a.sha256, 'bytes', a.bytes, 'emissor', a.emissor, 'em', a.em) order by a.em)
                            from pts_hml.arquivos a where a.tarefa = t.id), '[]'::jsonb));
  elsif p_acao = 'pedir_decisao' then
    insert into pts_hml.decisoes (tarefa, motivo, detalhe)
      select tt.id, 'impedimento', 'Joana pede: ' || left(coalesce(p->>'motivo',''),500) from pts_hml.tarefas tt where tt.id = p->>'tarefa'
      returning jsonb_build_object('decisao', id, 'tarefa', tarefa) into r;
    return coalesce(r, jsonb_build_object('erro','tarefa não encontrada'));
  end if;
  return jsonb_build_object('erro','ação desconhecida');
end $function$;
revoke all on function public.pts_hml_joana(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_hml_joana(text, jsonb) to service_role;

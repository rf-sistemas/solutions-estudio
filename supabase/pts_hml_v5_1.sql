-- Registro v5.1 (OD 015, 13/12/2026, Desenvolvedor 1) — sobre o v5 implantado. Aditivo e reversível (procedimentos/od015_volta_v5_1.sql).
--  A-01 (D3, ALTO): a PRIMEIRA instalação da cadeia de provas deixa de ser livre no pts_api. Só acontece dentro de uma janela curta
--        aberta pelo dono do banco (procedimentos/od015_abrir_janela_ancora.sql), que se fecha sozinha ao instalar ou ao vencer.
--        Quem tem só a chave de serviço não abre a janela (a tabela config não é alcançável pelo pts_api). Trocas de época seguem exigindo prova.
--  B-01: (sem mudança no banco — _consumir_prova já trava a cadeia) a decisão perdedora é repetida pelo pts-hml v2.5, em vez de 403 de "forja".
--  B-02: anexar arquivo exige participar da tarefa (executor/revisor) ou ser auditoria.
--  Item 3: emissores em config.ver_agentes leem a situação de todos os agentes (hoje: ia-propria).

create or replace function pts_hml.ancora_instalar(p_epoca int, p_cabeca text, p_n int, p_chave text, p_autorizacao text) returns jsonb language plpgsql as $$
declare a pts_hml.ancora_estado; janela timestamptz;
begin
  if coalesce(p_cabeca,'') !~ '^[0-9a-f]{64}$' or p_n not between 10 and 1000000 or coalesce(p_chave,'') !~ '^[a-z0-9]{2,8}-[0-9a-f]{8}$' then
    return jsonb_build_object('status',422,'erro','instalação inválida'); end if;
  perform pg_advisory_xact_lock(hashtext('pts_hml:ancora'));
  select * into a from pts_hml.ancora_estado where id = 1 for update;
  if a.id is null then
    -- OD 015 (A-01): primeira instalação só na janela aberta por procedimento do dono do banco
    begin janela := (pts_hml.cfg('ancora_janela_instalacao') #>> '{}')::timestamptz; exception when others then janela := null; end;
    if janela is null or janela < now() then
      return jsonb_build_object('status',403,'erro','A-01: a primeira instalação da cadeia só acontece na janela aberta pelo procedimento do administrador (od015_abrir_janela_ancora.sql)'); end if;
    if p_epoca <> 1 then return jsonb_build_object('status',422,'erro','a primeira cadeia é a época 1'); end if;
    insert into pts_hml.ancora_estado (epoca, cabeca, n, chave) values (p_epoca, p_cabeca, p_n, p_chave);
    delete from pts_hml.config where chave = 'ancora_janela_instalacao';
    insert into pts_hml.config values ('ancora_instalada_por_janela', jsonb_build_object('em', now(), 'chave', p_chave)) on conflict (chave) do update set valor = excluded.valor;
    return jsonb_build_object('status',201,'epoca',p_epoca,'instalada',true);
  end if;
  if p_epoca <= a.epoca then return jsonb_build_object('status',409,'erro','época já instalada'); end if;
  perform pts_hml._consumir_prova(p_autorizacao, null, null, null, 'troca de época ' || a.epoca || ' → ' || p_epoca);
  update pts_hml.ancora_estado set epoca = p_epoca, cabeca = p_cabeca, n = p_n, usos = 0, chave = p_chave, instalada_em = now() where id = 1;
  return jsonb_build_object('status',201,'epoca',p_epoca,'instalada',true);
end $$;

insert into pts_hml.config values ('ver_agentes', '["ia-propria"]'::jsonb) on conflict (chave) do nothing;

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
    return jsonb_build_object('tarefa', t.id, 'estado', t.estado, 'seq', t.seq, 'proximo_seq', t.seq + 1, 'executor', t.executor, 'revisor', t.revisor,
      'tentativas', t.tentativas, 'reprovacoes_auditoria', t.reprovacoes_auditoria, 'custo_usd', t.custo_usd, 'bloqueio', t.bloqueio, 'envelope', t.envelope,
      'eventos', (select coalesce(jsonb_agg(jsonb_build_object('seq',v.seq,'tipo',v.tipo,'dados',v.dados,'por',v.por,'emissor',v.emissor,
                   'em_cliente',v.em_cliente,'gravado_em',v.gravado_em,'sha256',v.sha256) order by v.seq), '[]') from pts_hml.eventos v where v.tarefa = t.id),
      'cadeia', pts_hml.conferir_cadeia(t.id));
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

revoke all on function public.pts_api(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_api(text, jsonb) to service_role;
revoke all on all functions in schema pts_hml from public, anon, authenticated;

-- PTS 1.2 · registro de homologação — v2.1 (OD 007): acesso das funções pelo pool do PostgREST.
-- Motivo (E-M2 confirmado de novo em 12/12/2026, run 49021154720): sob rajada, cada instância nova da função abria
-- conexão direta ao Postgres e ficava presa até ~85 s (DNS/conexão), o gateway devolvia 504/500.
-- Agora as funções falam com o banco por HTTP (PostgREST, conexões em pool) por UMA função despachante,
-- executável só pelo service_role. Nada muda nas regras do registro.
create or replace function public.pts_api(op text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, extensions, pg_catalog as $$
declare r jsonb; e record; t pts_hml.tarefas; c record;
begin
  if op = 'inicio' then
    -- emissor do token + limites + contagem atômica, numa ida só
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
      'tentativas', t.tentativas, 'custo_usd', t.custo_usd, 'bloqueio', t.bloqueio, 'envelope', t.envelope,
      'eventos', (select coalesce(jsonb_agg(jsonb_build_object('seq',v.seq,'tipo',v.tipo,'dados',v.dados,'por',v.por,'emissor',v.emissor,
                   'em_cliente',v.em_cliente,'gravado_em',v.gravado_em,'sha256',v.sha256) order by v.seq), '[]') from pts_hml.eventos v where v.tarefa = t.id),
      'cadeia', pts_hml.conferir_cadeia(t.id));
  elsif op = 'listar' then
    return jsonb_build_object('tarefas', coalesce((select jsonb_agg(to_jsonb(x) order by x.atualizado_em desc) from (
      select id, projeto, estado, seq, executor, revisor, camada, processamento, peso, tentativas, custo_usd, bloqueio, atualizado_em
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
    return jsonb_build_object('agentes', coalesce((select jsonb_agg(jsonb_build_object('id',id,'modo',modo,'ativo',ativo,'situacao',situacao,'ultimo_batimento',ultimo_batimento) order by id)
      from pts_hml.agentes where emissor = p->>'emissor'), '[]'));
  elsif op = 'arquivo_pre' then
    if not exists (select 1 from pts_hml.tarefas where id = p->>'tarefa' and projeto in (select jsonb_array_elements_text(p->'projetos'))) then return null; end if;
    return jsonb_build_object('max', pts_hml.cfg('arquivo_max_bytes'),
      'caminho', (select caminho from pts_hml.arquivos where tarefa = p->>'tarefa' and sha256 = p->>'sha256'));
  elsif op = 'arquivo' then
    insert into pts_hml.arquivos (sha256, tarefa, nome, caminho, bytes, emissor)
      values (p->>'sha256', p->>'tarefa', p->>'nome', p->>'caminho', (p->>'bytes')::int, p->>'emissor') on conflict do nothing;
    return jsonb_build_object('ok', true);
  elsif op = 'log' then
    insert into pts_hml.api_log (emissor, metodo, rota, status, ms, erro)
      values (p->>'emissor', p->>'metodo', left(p->>'rota', 200), (p->>'status')::int, (p->>'ms')::int, left(p->>'erro', 300));
    return null;
  elsif op = 'segredo_agente_teste' then
    -- só o agente de teste do Estúdio usa: devolve as próprias credenciais dos emissores de teste e a chave de selo do Estúdio
    if p->>'nome' not in ('pts_hml_token:teste-executor','pts_hml_hmac:teste-executor:k1','pts_hml_token:teste-revisor',
                          'pts_hml_hmac:teste-revisor:k1','pts_hml_hmac:solutions-estudio:k1') then return null; end if;
    return to_jsonb((select decrypted_secret from vault.decrypted_secrets where name = p->>'nome'));
  end if;
  raise exception 'pts_api: operação desconhecida' using errcode = '22023';
end $$;
revoke all on function public.pts_api(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_api(text, jsonb) to service_role;

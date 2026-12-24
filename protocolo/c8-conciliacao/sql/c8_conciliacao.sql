-- C-8 · conciliação Central × PTS por fatos, também fora da coordenação (ORD-20261224-GRR9V4D9 · TSK-20261223-PJCHZD)
-- PROPOSTA, NÃO APLICADA. Só depois da auditoria do D3 e de autorização específica do Renato. Gerado por montar.sh: não editar à mão.
-- INERTE ao instalar: cria quatro funções e mais nada. Nenhuma função, tabela, gatilho, cron, permissão ou configuração existente muda;
-- nada as chama; e, sem a chave c8_estados_central = true, o conciliador responde "desligado". Volta: c8_conciliacao_volta.sql
-- (com o C-8 completo instalado: antes, c8_conciliador_volta.sql). Se a base não for a conferida, recusa inteira.
begin;
do $c8$ declare q text; begin
  if to_regprocedure('pts_hml.diagnostico_central_pts(timestamptz,text)') is not null or to_regprocedure('pts_hml.d1_fato_estado(text,text)') is not null
     or to_regprocedure('pts_hml.c8_conciliar(text,boolean,boolean)') is not null or to_regprocedure('pts_hml.c8_ler(text,text)') is not null then
    raise exception 'C-8: uma das quatro funções já existe neste banco. Nada foi aplicado: confira a origem antes'; end if;
  if exists (select 1 from pts_hml.config where chave in ('c8_estados_central', 'c8_repos_autorizados')) then
    raise exception 'C-8: a chave c8_estados_central ou c8_repos_autorizados já existe. Nada foi aplicado: a instalação tem de nascer desligada'; end if;
  select string_agg(b.item || ' (lido: ' || left(b.lido, 160) || ')', '; ') into q from (
-- A base conferida: funções e gatilhos por onde a gravação passa. Os valores são os do laboratório (testes/rodar.sh --pinos).
-- Gatilho a mais, a menos, trocado ou desligado nas quatro tabelas que a gravação altera também aparece.
-- hml: duas funções têm no HML o mesmo corpo do contrato sem os comentários. Vale esse md5 exato, só para a função da linha e com os mesmos
-- atributos. Nada é normalizado aqui: qualquer outro corpo, mesmo que só mude um comentário, continua recusado (testes/variante_hml.py).
  with f(nome, md5_lab, atrib_lab) as (values
    ('pts_hml._evento_desta_transacao(text,integer)', 'bba17eb84a63c02a72fedf0417b8412e', 'sql s invoker search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml._fase_hash()', 'a18888a319d1c96f3c650b725e440308', 'plpgsql v definer search_path=pts_hml, pg_temp'),
    ('pts_hml._gravar(text,text,jsonb,text,text,timestamptz,text)', 'd2740a0b3a419c9ed0997adc67a35ef7', 'plpgsql v invoker search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml._ordem_canonica(pts_hml.ordens)', '52eefaca6a98531b26ef178074c378b6', 'sql i invoker'),
    ('pts_hml._selo_ordem(pts_hml.ordens)', 'afd1e7cd677362a556dd4481f9e68c69', 'sql v definer search_path=pts_hml, pg_temp'),
    ('pts_hml.batimento_no_evento()', '423e36f57eeb24ca352fb7cd7378492d', 'plpgsql v invoker search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml.caixa_fecha_por_estado()', '3b4119b059eca2f7e1be3f08a53e8e60', 'plpgsql v invoker search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml.caixa_protegida()', 'd71f8c33a72e1201f655a9cefe524495', 'plpgsql v invoker search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml.caixa_substitui()', '92698570639b272ebbc6c839de963d0e', 'plpgsql v invoker search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml.cfg(text)', '09a6949e7b2db4e5a1c17dd265981804', 'sql s invoker search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml.conferir_cadeia(text)', '61cd5ef5ae1603c10bf3ee983e291f2f', 'sql s invoker search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml.e_auditor(text)', '7e73986fe43dcf2515826aeebb74f831', 'sql s invoker search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml.e_humano(text)', '0939f9bfd024fe20e92c003085779979', 'sql s invoker search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml.evento_coerente()', '883bc588cb72993b8377fea0c8218412', 'plpgsql v invoker search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml.hash_evento(text,text,integer,text,jsonb,text,text)', 'c6b2f5ef9569af55345b9509995f9275', 'sql i invoker search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml.imutavel()', '18794fa96191ad991adeca9d0812d394', 'plpgsql v invoker search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml.mesmo_emissor(text,text)', '5cced267bf4f3ebcd1469150572e9e20', 'sql s invoker search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml.motor_ciclo()', '3a960ad7eb472a352aa37f1c018f349a', 'plpgsql v definer search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml.num_ou_nulo(text)', '2892f33c4a3bf923951ce52e5ebc16e0', 'plpgsql i invoker search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml.registrar_evento(text,text,integer,text,timestamptz,jsonb,text)', '5b21bb54d9187d46e85faf6c257616b5', 'plpgsql v invoker search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml.tarefa_independente()', 'a5b5d0c83c50a62bfe79464a270365c9', 'plpgsql v invoker search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml.tarefa_protegida()', '8613b90c0be36743fbac4e014e2dd5a6', 'plpgsql v invoker search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml.tarefa_so_por_evento()', 'a49b0be02216b1e2b7b47eea96512f47', 'plpgsql v invoker search_path=pts_hml, extensions, pg_catalog'),
    ('pts_hml.transicao_ok(text,text)', '09d7ff67130723323118d91bbfc06519', 'sql i invoker search_path=pts_hml, extensions, pg_catalog')
  ), hml(nome, md5_hml) as (values
    ('pts_hml.motor_ciclo()', '2178306662b498e8b29cf3cd003dbb7a'),
    ('pts_hml.transicao_ok(text,text)', '06e4401a10b87fb078254624f3253e04')
  ), g(tabela, gatilho, md5_lab) as (values
    ('caixa', 'caixa_protegida', 'd9539f355a15ed0422e21dc45f51283e'),
    ('caixa', 'caixa_substitui', 'e9d31e266a15dcfc24c36bcf751d4ca1'),
    ('eventos', 'batimento_no_evento', 'effcd77d612786d057c6c3f670b62187'),
    ('eventos', 'evento_coerente', 'e7557d6f3e8c741c2669e691bd3eec91'),
    ('eventos', 'eventos_imutavel', '972dde9aacb74d2ed5ca4e97cab371aa'),
    ('tarefas', 'caixa_fecha_por_estado', '3e3b49b41108e2a6a81233dabc66e3a8'),
    ('tarefas', 'tarefa_independente', 'fd660e9d7e9ba1be201aecb26a8a4660'),
    ('tarefas', 'tarefa_protegida', '4afc3e3e4fcea9a07ed8c099cf3e38df'),
    ('tarefas', 'tarefa_so_por_evento', 'cfe6797e6ff7b70b9b410a8f8499167b'),
    ('tarefas', 'tarefas_trunc', 'f459017e6aa431299dbb54f03d424a47')
  ), tab(t) as (values ('agentes'), ('caixa'), ('eventos'), ('tarefas')
  ), lf as (select f.*, hml.md5_hml, md5(p.prosrc) as m, concat_ws(' ', l.lanname, p.provolatile::text, case when p.prosecdef then 'definer' else 'invoker' end, array_to_string(p.proconfig, ';')) as a
      from f left join hml on hml.nome = f.nome left join pg_proc p on p.oid = to_regprocedure(f.nome) left join pg_language l on l.oid = p.prolang
  ), lg as (select tab.t, x.tgname::text as n, md5(pg_get_triggerdef(x.oid) || ' ' || x.tgenabled::text) as m, pg_get_triggerdef(x.oid) || ' [' || x.tgenabled::text || ']' as d
      from tab join pg_trigger x on x.tgrelid = to_regclass('pts_hml.' || tab.t) and not x.tgisinternal)
  select 'base: função ' || nome as item, coalesce((m = md5_lab or m = md5_hml) and a = atrib_lab, false) as ok, case when m is null then 'ausente' else m || ' ' || a || case when m = md5_hml then ' [corpo do HML, sem comentários]' else '' end end as lido from lf
  union all select 'base: gatilho ' || coalesce(g.tabela || '.' || g.gatilho, lg.t || '.' || lg.n || ', que o laboratório não tem'), coalesce(g.md5_lab = lg.m, false), coalesce(lg.d, 'ausente')
    from g full join lg on lg.t = g.tabela and lg.n = g.gatilho
  union all select 'base: sem outra versão de função conferida (sobrecarga)', count(*) = 0, coalesce(string_agg(p.oid::regprocedure::text, ', '), 'nenhuma')
    from pg_proc p where p.pronamespace = to_regnamespace('pts_hml') and p.proname in (select split_part(split_part(nome, '.', 2), '(', 1) from f) and p.oid not in (select to_regprocedure(nome) from f where to_regprocedure(nome) is not null)
  union all select 'base: sem regra de reescrita (RULE) nas tabelas', count(*) = 0, coalesce(string_agg(r.rulename::text, ', '), 'nenhuma') from pg_rewrite r join tab on r.ev_class = to_regclass('pts_hml.' || tab.t)
  union all select 'base: PostgreSQL 14 ou mais novo', current_setting('server_version_num')::int >= 140000, current_setting('server_version')
  ) b where not b.ok;
  if q is not null then raise exception 'C-8: a base não é a conferida: %. Nada foi aplicado', left(q, 1800); end if;
end $c8$;

-- ---------- parte 1 de 3 · PIL-02 @0b8578a952fc985893a989cc2329cfbb066135c9, sem mudança ----------
-- PIL-02 (TSK-20261223-PJCHZD · ORD-20261223-Y24Z30CX) — pts_hml.diagnostico_central_pts: divergências entre a Central e o PTS.
-- PROPOSTA: não aplicada em banco nenhum. Aplicar no HML só depois da auditoria do D3 e da decisão do Renato.
--
-- ESTRITAMENTE LEITURA: STABLE (o Postgres recusa INSERT/UPDATE/DELETE dentro dela), SECURITY INVOKER, sem SQL dinâmico e sem chamar
-- outra função do pts_hml. Não cria tabela, gatilho, cron nem permissão. Não devolve texto de ordem, detalhe de fase, nota nem envelope.
--
-- Compara o que a CENTRAL diz (ordens + ordem_atividade) com o que o PTS diz (tarefas + eventos), ordem por ordem.
-- Não refaz o que já existe: ordem × fases é o resumo_noite (PIL-01); a leitura de UM evento é o despertar v0.3; mover estado é o C-8.
--
-- natureza (o que falta fazer):
--   trabalho_real            = o trabalho não terminou ou voltou: alguém tem de executar ou destravar
--   pendencia_administrativa = o trabalho terminou na Central; falta só o registro
--   a_verificar              = os registros não bastam para dizer qual dos dois; alguém tem de olhar
-- Uma ordem gera no máximo um item por código. Fase repetida não repete item (aparece em "registros").

create or replace function pts_hml.diagnostico_central_pts(p_desde timestamptz default null, p_tarefa text default null)
returns jsonb language plpgsql stable security invoker
set search_path = pg_catalog, pg_temp
set timezone = 'America/Bahia'
as $$
declare desde timestamptz := coalesce(p_desde, now() - interval '30 days'); r jsonb;
begin
  if not isfinite(desde) or desde > now() then
    raise exception 'diagnostico_central_pts: o início tem de ser uma data finita e passada' using errcode = '22023'; end if;

  with alvo as (       -- ordens de trabalho (controle fica fora) com alguma fase, ou criadas, desde o início pedido
    select o.id, coalesce(o.ordem_id, o.codigo) as codigo, o.para, o.tarefa, o.tipo, o.estado,
           o.estado in ('pendente','acionada','recebida','em_execucao') as aberta, coalesce(o.expira_em <= now(), false) as vencida, o.criada_em,
           t.estado as pts_estado, t.seq as pts_seq, t.bloqueio
      from pts_hml.ordens o left join pts_hml.tarefas t on t.id = o.tarefa
     where o.tipo <> 'controle' and (p_tarefa is null or o.tarefa = p_tarefa)
       and (o.criada_em >= desde or exists (select 1 from pts_hml.ordem_atividade a where a.ordem = o.id and a.em >= desde))
  ), fato as (         -- a última conclusão (ordem concluída) ou o último impedimento (ordem impedida)
    select x.*, f.id as fase_id, f.hash as fase_hash, f.em as fase_em, f.registros, e.n_linhas, e.ramo, e.sha, e.n_commits
      from alvo x
      left join lateral (select a.id, a.hash, a.em, a.detalhe, count(*) over () as registros from pts_hml.ordem_atividade a
          where a.ordem = x.id and a.fase = case x.estado when 'concluida' then 'conclusao' when 'impedida' then 'impedimento' end
          order by a.id desc limit 1) f on true
      -- linha ENTREGA: mesma forma exigida pelo Maestro e pela regra C-8; vale só com UMA linha na última conclusão
      left join lateral (select count(*) filter (where a.id = f.id) as n_linhas, count(distinct m[3]) as n_commits,
            max(m[2]) filter (where a.id = f.id) as ramo, max(m[3]) filter (where a.id = f.id) as sha
          from pts_hml.ordem_atividade a,
            regexp_matches(a.detalhe, '^[ \t]*ENTREGA:[ \t]*repo=([\w.-]+/[\w.-]+)[ \t]+ramo=(\S+)[ \t]+commit=([0-9a-f]{40})[ \t\r]*$', 'gn') m
          where a.ordem = x.id and a.fase = 'conclusao') e on true
  ), visto as (        -- o que o PTS registrou a respeito
    select f.*, coalesce(f.n_linhas, 0) = 1 as entrega_ok, c.seq_cita, c.cita_depois, s.seq_estado, s.devolvida, s.avancou_em,
           -- ordem de execução mais nova na mesma tarefa, ainda valendo: é ela que explica o estado da tarefa
           exists (select 1 from pts_hml.ordens n where n.tarefa = f.tarefa and n.tipo = 'executar' and n.id > f.id
                     and n.estado not in ('cancelada','recusada')
                     and not (n.estado in ('pendente','acionada','recebida','em_execucao') and coalesce(n.expira_em <= now(), false))) as superada
      from fato f
      left join lateral (select max(v.seq) as seq_cita, coalesce(bool_or(v.gravado_em >= f.fase_em), false) as cita_depois
          from pts_hml.eventos v where v.tarefa = f.tarefa and strpos(v.dados::text, f.codigo) > 0) c on true
      left join lateral (select max(v.seq) as seq_estado,
            coalesce(bool_or(v.dados->>'estado' in ('erro','atribuida') and v.gravado_em > f.fase_em), false) as devolvida,
            max(v.gravado_em) filter (where v.dados->>'estado' = 'executada') as avancou_em
          from pts_hml.eventos v where v.tarefa = f.tarefa and v.tipo = 'estado') s on true
  ), item as (
    select v.*, d.codigo_div, d.natureza, d.falta from visto v cross join lateral (values
      -- conclusão na Central, PTS parado
      ('conclusao_sem_transicao', 'pendencia_administrativa', 'registrar no PTS os estados que a entrega já cumpriu',
        v.tipo = 'executar' and v.estado = 'concluida' and v.entrega_ok and not v.superada and not v.devolvida and v.pts_estado in ('criada','atribuida','em_execucao')),
      ('conclusao_sem_evidencia', 'a_verificar', 'conferir se houve entrega: a última conclusão não tem uma única linha ENTREGA válida',
        v.tipo = 'executar' and v.estado = 'concluida' and not v.entrega_ok),
      ('entregas_diferentes', 'a_verificar', 'dizer qual commit vale: a ordem foi concluída com commits diferentes',
        v.estado = 'concluida' and v.n_commits > 1),
      ('devolvida_sem_ordem_nova', 'trabalho_real', 'corrigir: a tarefa voltou depois da conclusão e não há ordem nova valendo',
        v.tipo = 'executar' and v.estado = 'concluida' and v.devolvida and not v.superada and v.pts_estado in ('erro','atribuida','em_execucao')),
      ('conclusao_sem_nota', 'pendencia_administrativa', 'registrar no PTS a nota da conclusão',
        v.estado = 'concluida' and v.pts_estado is not null and v.fase_id is not null and not v.cita_depois),
      -- impedimento na Central
      ('impedimento_sem_nota', 'trabalho_real', 'destravar a ordem; o PTS nem sabe do impedimento',
        v.estado = 'impedida' and v.pts_estado is not null and not v.superada and not v.cita_depois),
      ('impedida_com_pts_adiante', 'a_verificar', 'conferir se o trabalho foi feito por outro caminho: a ordem está impedida e a tarefa foi entregue depois dela',
        v.tipo = 'executar' and v.estado = 'impedida' and v.pts_estado in ('executada','em_teste','aguardando_aprovacao','aprovada','publicada') and v.avancou_em >= v.criada_em),
      -- PTS adiante de ordem aberta
      ('pts_adiante_da_central', 'a_verificar', 'conferir a entrega: o PTS diz executada e a Central não tem a conclusão',
        v.tipo = 'executar' and v.aberta and v.pts_estado in ('executada','em_teste','aguardando_aprovacao','aprovada') and v.avancou_em >= v.criada_em),
      ('tarefa_encerrada_com_ordem_aberta', 'pendencia_administrativa', 'encerrar a ordem: a tarefa já acabou no PTS',
        v.aberta and v.pts_estado in ('publicada','rejeitada','cancelada')),
      ('ordem_sem_tarefa', 'a_verificar', 'dizer a que tarefa a ordem pertence', v.pts_estado is null and v.estado in ('concluida','impedida'))
    ) d(codigo_div, natureza, falta, vale) where d.vale
  )
  select jsonb_build_object('v', 'PTS-DIAG-CENTRAL/1', 'desde', desde, 'lido_em', now(), 'tarefa', p_tarefa,
    'ordens_lidas', (select count(*) from visto),
    'ordens_coerentes', (select count(*) from visto v where not exists (select 1 from item i where i.id = v.id)),
    'ordens_divergentes', (select count(distinct i.id) from item i),
    -- concluídas cujo estado no PTS é explicado por ordem mais nova: contadas, para não sumirem caladas
    'cobertas_por_ordem_mais_nova', (select count(*) from visto v where v.tipo = 'executar' and v.estado = 'concluida' and v.superada),
    'por_natureza', (select jsonb_object_agg(n, (select count(*) from item i where i.natureza = n)) from unnest(array['trabalho_real','pendencia_administrativa','a_verificar']) n),
    'por_codigo', (select coalesce(jsonb_object_agg(k.codigo_div, k.n), '{}'::jsonb) from (select codigo_div, count(*) n from item group by 1) k),
    'itens', (select coalesce(jsonb_agg(jsonb_build_object('codigo', i.codigo_div, 'natureza', i.natureza, 'falta', i.falta,
        'ordem', i.codigo, 'tarefa', i.tarefa, 'para', i.para, 'tipo', i.tipo,
        'central', jsonb_build_object('estado', i.estado, 'vencida', i.aberta and i.vencida, 'fase_id', i.fase_id, 'fase_hash', i.fase_hash, 'em', i.fase_em, 'registros', coalesce(i.registros, 0)),
        'pts', jsonb_build_object('estado', i.pts_estado, 'seq', i.pts_seq, 'seq_ultimo_estado', i.seq_estado, 'seq_ultima_citacao', i.seq_cita, 'bloqueio', i.bloqueio),
        'entrega', case when i.entrega_ok then jsonb_build_object('ramo', i.ramo, 'commit', i.sha) end)
        order by array_position(array['trabalho_real','a_verificar','pendencia_administrativa'], i.natureza), i.id, i.codigo_div), '[]'::jsonb) from item i))
  into r;
  return r;
end $$;

-- Permissões: nenhuma concessão. Abrir para a pts-hml ou para o MCP é outra decisão do Renato.
revoke all on function pts_hml.diagnostico_central_pts(timestamptz, text) from public, anon, authenticated, service_role;

-- ---------- parte 2 de 3 · regra única do D1 @b299beb9568e099219589e60bd6d9720b45c3433 (só d1_fato_estado), sem mudança ----------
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

-- ---------- parte 3 de 3 · NOVO: a ligação e o conciliador ----------
-- c8_ler (A-5 do D3): a única porta do conciliador para o diagnóstico e a regra única. Corpo em SQL padrão (BEGIN ATOMIC): o Postgres
-- registra a dependência, e um DROP dessas duas funções (a volta do C-8 completo, por exemplo) é RECUSADO enquanto o conciliador existir.
create function pts_hml.c8_ler(p_tarefa text, p_para text default null) returns jsonb language sql stable security invoker
begin atomic
  select case when p_para is null then pts_hml.diagnostico_central_pts('2000-01-01 00:00:00+00'::timestamptz, p_tarefa) else pts_hml.d1_fato_estado(p_tarefa, p_para) end;
end;
revoke all on function pts_hml.c8_ler(text, text) from public, anon, authenticated, service_role;

-- Quem decide cada coisa (nada disso é refeito aqui):
--   SE há o que registrar   → diagnostico_central_pts (PIL-02): só o item 'conclusao_sem_transicao'
--   QUAL fato prova o estado → d1_fato_estado (regra única do D1)
--   QUEM pode registrar      → registrar_evento, sem mudança (papel, projeto, permissão, trava, sequência, cadeia de hash)
-- Só leva a tarefa de 'atribuida' ou 'em_execucao' até 'executada'. Teste, parecer e aprovação NUNCA saem daqui.
-- Tudo ou nada: falta de prova devolve 422 antes de gravar; recusa no meio da gravação é erro e desfaz a transação inteira.
--   Os dois parâmetros falham fechados (A-1 do D3): só o valor true abre; false e NULL ficam na trava.
--   p_gravar          = false (padrão): só lê e devolve o que gravaria. Não trava linha nenhuma e roda em transação só leitura (A-6).
--   p_acorda_revisor  = false (padrão): recusa quando 'executada' faria o motor acionar sozinho um agente automático ligado (revisor ou auditoria);
--                       e RETÉM os itens de caixa que a gravação abre (A-2): fecham na mesma transação, e o motor nunca os aciona, mesmo que
--                       o agente seja ligado depois. true = aceite explícito: os itens ficam abertos, como no caminho normal.
-- Repositório (A-4): o da linha ENTREGA tem de ser o autorizado para a ordem em c8_repos_autorizados {"ORD-…": "dono/repo"}. Sem registro, recusa.
create function pts_hml.c8_conciliar(p_tarefa text, p_gravar boolean default false, p_acorda_revisor boolean default false) returns jsonb
language plpgsql volatile security invoker set search_path = pts_hml, extensions, pg_temp as $$
declare t pts_hml.tarefas; o pts_hml.ordens; acorda text; d jsonb; it jsonb; f jsonb; r jsonb; k jsonb; v_em text; para text; falta text; duvida text; quebras int; proprias int; ent text[]; aut text; retidos jsonb := '[]'::jsonb;
  coord boolean := false; feitos jsonb := '[]'::jsonb; plano jsonb := '[]'::jsonb; ordens jsonb; base jsonb;
begin
  if (pts_hml.cfg('c8_estados_central')) is distinct from 'true'::jsonb then
    return jsonb_build_object('status', 409, 'gravados', '[]'::jsonb, 'falta', 'C-8 desligado: c8_estados_central não é true (decisão do Renato)'); end if;
  if p_gravar is true then
    select * into t from pts_hml.tarefas where id = p_tarefa for update;   -- uma conciliação por vez; a segunda já lê o que a primeira gravou
  else
    select * into t from pts_hml.tarefas where id = p_tarefa;   -- simulação: não trava
  end if;
  if t.id is null then return jsonb_build_object('status', 404, 'gravados', '[]'::jsonb, 'falta', 'tarefa inexistente'); end if;
  if to_regclass('pts_hml.d4_co_itens') is not null then execute 'select exists (select 1 from pts_hml.d4_co_itens where tarefa = $1)' into coord using p_tarefa; end if;
  if coord then return jsonb_build_object('status', 409, 'tarefa', p_tarefa, 'gravados', '[]'::jsonb, 'falta', 'tarefa da coordenação: quem registra é d4_c8_registrar'); end if;

  -- o que cada ordem da tarefa pode provar: só a de execução move estado
  select coalesce(jsonb_agg(jsonb_build_object('ordem', x.ordem_id, 'tipo', x.tipo, 'para', x.para, 'estado', x.estado, 'natureza',
      case x.tipo when 'executar' then 'execucao' when 'revisar' then 'revisao' when 'auditar' then 'auditoria' when 'informar' then 'informacao' else 'outra' end,
      'move_estado', x.tipo = 'executar') order by x.id), '[]'::jsonb) into ordens from pts_hml.ordens x where x.tarefa = p_tarefa and x.tipo <> 'controle';
  base := jsonb_build_object('tarefa', p_tarefa, 'estado_antes', t.estado, 'ordens', ordens);
  d := pts_hml.c8_ler(p_tarefa);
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
  -- o repositório: lido da linha ENTREGA da própria conclusão e comparado com o autorizado para ESTA ordem. Nada é deduzido do projeto
  select m into ent from pts_hml.ordem_atividade a,
      regexp_matches(a.detalhe, '^[ \t]*ENTREGA:[ \t]*repo=([\w.-]+/[\w.-]+)[ \t]+ramo=(\S+)[ \t]+commit=([0-9a-f]{40})[ \t\r]*$', 'gn') m
   where a.id = (it#>>'{central,fase_id}')::bigint;
  aut := case when jsonb_typeof(pts_hml.cfg('c8_repos_autorizados') -> o.ordem_id) = 'string' then pts_hml.cfg('c8_repos_autorizados') ->> o.ordem_id end;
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
    when (ent[2], ent[3]) is distinct from (it#>>'{entrega,ramo}', it#>>'{entrega,commit}') then 'a linha ENTREGA da conclusão não é a que o diagnóstico leu'
    when aut is null then 'a ordem ' || o.ordem_id || ' não tem repositório autorizado registrado em c8_repos_autorizados'
    when ent[1] <> aut then 'a entrega é do repositório ' || ent[1] || ', e o autorizado para a ordem ' || o.ordem_id || ' é ' || aut
    -- se a permissão assinada da tarefa lista repositórios, o da entrega tem de estar entre eles
    when exists (select 1 from jsonb_path_query(t.envelope, '$.permissoes.recursos[*]') x where x #>> '{}' like 'repo:%')
     and not exists (select 1 from jsonb_path_query(t.envelope, '$.permissoes.recursos[*]') x where split_part(x #>> '{}', '#', 1) = 'repo:' || ent[1]) then
      'o repositório ' || ent[1] || ' não está na permissão assinada da tarefa'
    when t.bloqueio is not null then 'tarefa travada: ' || t.bloqueio
    when t.permissao_expira < now() then 'R-PTS-08: permissão da tarefa venceu'
    when acorda is not null and p_acorda_revisor is not true then 'registrar executada faria o motor acionar o agente automático ' || acorda || ': só com p_acorda_revisor' end;
  -- os fatos, pela regra única: um para cada estado que falta
  foreach para in array case t.estado when 'atribuida' then array['em_execucao', 'executada'] else array['executada'] end loop
    exit when falta is not null;
    f := pts_hml.c8_ler(p_tarefa, para);
    if f ? 'erro' or f->'fato' is null then falta := coalesce(f->>'erro', 'a regra única não devolveu fato para ' || para);
    elsif f#>>'{fato,ordem}' <> o.ordem_id or coalesce(f#>>'{fato,commit}', it#>>'{entrega,commit}') <> it#>>'{entrega,commit}' then falta := 'a regra única e o diagnóstico apontam fatos diferentes para ' || para;
    else plano := plano || jsonb_build_object('estado', para, 'por', t.executor, 'emissor', v_em, 'obs', 'C-8, registro pela Central: ordem ' || o.ordem_id || case when para = 'executada'
      then ', repositório ' || ent[1] || ' (autorizado para a ordem), ramo ' || (it#>>'{entrega,ramo}') || ', commit ' || (f#>>'{fato,commit}') || ', fase ' || (it#>>'{central,fase_id}') || ' sha256 ' || (it#>>'{central,fase_hash}') else ' recebida' end); end if;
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
  -- A-2: sem aceite explícito, o que ESTA transação abriu na caixa da tarefa fecha aqui. O motor só aciona item sem recebimento
  if p_acorda_revisor is not true then
    with r as (update pts_hml.caixa c set recebido_em = now(), encerrado = 'C-8: retido, conciliado sem aceite para acionar ' || c.agente
        where c.tarefa = p_tarefa and c.recebido_em is null and c.xmin::text = (pg_current_xact_id()::text::numeric % 4294967296)::bigint::text returning c.id, c.agente, c.motivo)
    select coalesce(jsonb_agg(jsonb_build_object('item', r.id, 'agente', r.agente, 'motivo', r.motivo) order by r.id), '[]'::jsonb) into retidos from r;
  end if;
  select * into t from pts_hml.tarefas where id = p_tarefa;
  k := pts_hml.conferir_cadeia(p_tarefa);
  if not coalesce((k->>'cadeia_ok')::boolean and (k->>'seq_continua')::boolean and (k->>'materializado_ok')::boolean and (k->>'transicoes_ok')::boolean, false) then
    raise exception 'C-8: a cadeia da tarefa não confere: %. Nada foi gravado', k using errcode = 'C8F01'; end if;
  -- o passo seguinte é só informado, com as palavras da regra única. Quem registra é o revisor; quem aprova é o Renato
  return base || jsonb_build_object('status', 201, 'gravados', feitos, 'retidos', retidos, 'estado', t.estado, 'falta', null, 'proximo', jsonb_build_object('estado', 'em_teste', 'quem', t.revisor, 'regra', pts_hml.c8_ler(p_tarefa, 'em_teste')));
end $$;
-- ninguém recebe permissão, nem a service_role: nesta entrega só quem administra o banco chama
revoke all on function pts_hml.c8_conciliar(text, boolean, boolean) from public, anon, authenticated, service_role;
commit;

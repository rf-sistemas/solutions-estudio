-- Conferência ANTES de instalar. SÓ LEITURA: um SELECT, sem função nova; roda em transação só leitura. Gerado por montar.sh: não editar à mão.
-- Toda linha "base:" e "instalação:" tem de vir com ok = true; se alguma vier false, não instalar: trazer a coluna "lido". A instalação repete
-- a parte "base:" e recusa sozinha. Antes de GRAVAR, rodar de novo: as linhas "base:" continuam tendo de vir true; as "instalação:" já não valem.
-- A linha "agente:" não impede instalar: diz quem o motor acionaria hoje (LEIA-ME, "Efeito").
select * from (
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
) b
union all select 'instalação: ainda não existe ' || n, to_regprocedure(n) is null, coalesce(to_regprocedure(n)::text, 'ausente')
  from unnest(array['pts_hml.c8_conciliar(text,boolean,boolean)', 'pts_hml.c8_ler(text,text)', 'pts_hml.d1_fato_estado(text,text)', 'pts_hml.diagnostico_central_pts(timestamptz,text)']) n
union all select 'instalação: chave ausente ' || k, not exists (select 1 from pts_hml.config where chave = k), coalesce((select valor::text from pts_hml.config where chave = k), 'ausente')
  from unnest(array['c8_estados_central', 'c8_repos_autorizados']) k
union all select 'agente: que o motor acionaria sozinho (se houver, a conciliação recusa sem p_acorda_revisor) ' || a.id, not (a.ativo and a.modo <> 'manual'), a.modo || case when a.ativo then ', ativo' else ', inativo' end
  from pts_hml.agentes a where a.id in ('revisor-auto', pts_hml.cfg('agente_auditoria') #>> '{}')
order by 1;

-- Pré-instalação da Joana nativa v1.8.3-r9 (ORD-20261226-YCPC4C0Y). SÓ LEITURA: uma consulta, nada é gravado, nenhum valor de chave ou identidade aparece.
-- Rodar como postgres (SQL Editor ou psql). FALTA = não instalar. DIFERE = existe, mas não é o texto do laboratório: comparar antes. INFO = só informa.
-- Serve antes e depois da instalação: a primeira linha (ESTADO) diz em que ponto o banco está.
with
funcs as (select p.oid, n.nspname || '.' || p.proname nome, p.proname, p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where (n.nspname, p.proname) in (('public', 'joana_encaminhar')) or (n.nspname = 'joana_memoria' and (p.proname like '\_enc\_%' or p.proname = '_intencao_protegida'))),
marca as (select count(*) filter (where proname <> '_intencao_protegida') n, md5(coalesce(string_agg(proname || ':' || md5(replace(prosrc, E'\r', '')), ',' order by proname collate "C"), '')) h from funcs),
cfg as (select chave, valor #>> '{}' v from joana_memoria.config),
estado as (select case
    when m.n = 0 and to_regclass('joana_memoria.intencoes') is null then 'ausente'
    when m.n = 0 then 'trilha_sem_porta'
    when m.h <> '3e404806c8755c2d58c13c4a1f2636e1' then 'divergente'
    when (select v from cfg where chave = 'encaminhar') = 'true' then 'instalada_LIGADA'
    else 'instalada_desligada' end e from marca m),
objetos(nome, tem) as (values
  ('public.joana_integral_estado(jsonb) [v1.8.2-r2]', to_regprocedure('public.joana_integral_estado(jsonb)') is not null),
  ('public.joana_operacional(jsonb)', to_regprocedure('public.joana_operacional(jsonb)') is not null),
  ('pts_hml._joana_limpar(text,int)', to_regprocedure('pts_hml._joana_limpar(text,int)') is not null),
  ('estudio_joana.reservas_encaminhamento', to_regclass('estudio_joana.reservas_encaminhamento') is not null),
  ('estudio_joana._login_joana(text)', to_regprocedure('estudio_joana._login_joana(text)') is not null),
  ('estudio_joana._membro(text,uuid,text)', to_regprocedure('estudio_joana._membro(text,uuid,text)') is not null),
  ('public.estudio_joana(text,jsonb)', to_regprocedure('public.estudio_joana(text,jsonb)') is not null),
  ('public.pts_central_d4(text,jsonb)', to_regprocedure('public.pts_central_d4(text,jsonb)') is not null),
  ('pts_hml.d4_fila_classificada(timestamptz)', to_regprocedure('pts_hml.d4_fila_classificada(timestamptz)') is not null),
  ('public.pts_hml_joana(text,jsonb)', to_regprocedure('public.pts_hml_joana(text,jsonb)') is not null),
  ('pts_hml._central_saldo(text)', to_regprocedure('pts_hml._central_saldo(text)') is not null),
  ('pts_hml.cfg(text)', to_regprocedure('pts_hml.cfg(text)') is not null),
  ('joana_memoria._servico()', to_regprocedure('joana_memoria._servico()') is not null),
  ('joana_memoria._so_insercao()', to_regprocedure('joana_memoria._so_insercao()') is not null),
  ('public.joana_integral_trava(text,jsonb)', to_regprocedure('public.joana_integral_trava(text,jsonb)') is not null),
  ('papéis anon, authenticated e service_role', (select count(*) = 3 from pg_roles where rolname in ('anon', 'authenticated', 'service_role')))),
colunas(tab, cols) as (values
  ('pts_hml.ordens', 'id para tarefa tipo texto estado criada_em ordem_id expira_em reacionamentos reacionar'),
  ('pts_hml.janelas', 'id ordem_id agentes fim encerrada_em escopo'), ('pts_hml.acionamentos_central', 'id ordem resultado em'),
  ('pts_hml.ordem_atividade', 'id ordem fase detalhe em'), ('estudio_joana.pedidos', 'protocolo demanda projeto solicitante texto_sha256 demanda_visual'),
  ('estudio_joana.eventos', 'seq protocolo tipo autor texto dados em'), ('joana_memoria.config', 'chave valor por em'), ('public.mcp_acessos', 'user_id papel ativo')),
faltam as (select tab, (select string_agg(c, ', ') from regexp_split_to_table(cols, ' ') c where not exists (select 1 from pg_attribute a where a.attrelid = to_regclass(tab) and a.attname = c and not a.attisdropped)) f from colunas),
textos(f, h) as (values ('public.joana_integral_estado(jsonb)', '4e5d4fdcf3520a4024b19873b29d2ff5'),
  ('public.joana_operacional(jsonb)', 'c7b9c65c9c58062cc699539ef29741cb'),
  ('pts_hml._joana_limpar(text,int)', 'd985a67e14f8e521a52b044e6112a12c'),
  ('estudio_joana._login_joana(text)', 'ecc84424243c997873f949859c80192e'),
  ('estudio_joana._membro(text,uuid,text)', '8f308c64ed6e90e7bbd2e7a7b1b8f23e'),
  ('public.estudio_joana(text,jsonb)', '08088038ec3607a8a6f24271be60aa8b'),
  ('public.pts_central_d4(text,jsonb)', 'd75f3b4ef7af42eed6a6b46ec2a3cd02'),
  ('pts_hml.d4_fila_classificada(timestamptz)', 'b64bc4c6d9a4210bcf45b026443aff99'),
  ('public.pts_hml_joana(text,jsonb)', '834ce2db1da57de5ea13bf2d4249a8ee'),
  ('pts_hml._central_saldo(text)', '55d748288a59c9fe4b5c1a1fdf3c9537'),
  ('joana_memoria._servico()', '37050a75c572e235d424dccf5738df83'),
  ('joana_memoria._so_insercao()', '56af8cc5e3116ebca3b1113be952bd2c'),
  ('public.joana_integral_trava(text,jsonb)', '330864e912e0f02ef3c41a4ceef3fd53'),
  ('public.joana_integral(text,jsonb)', '442b5442eb3ba8e396a4e58d0ba84347'))
select ordem, item, situacao, detalhe from (
  select 0 ordem, 'ESTADO' item, case e when 'ausente' then 'PASSA' when 'instalada_desligada' then 'PASSA' else 'FALTA' end situacao, e detalhe from estado
  union all select 1, 'guarda: ' || nome, case when tem then 'PASSA' else 'FALTA' end, null from objetos
  union all select 2, 'colunas: ' || tab, case when f is null then 'PASSA' else 'FALTA' end, 'faltam: ' || f from faltam
  union all select 3, 'texto: ' || f, case when to_regprocedure(f) is null then 'FALTA' when md5(replace((select prosrc from pg_proc where oid = to_regprocedure(f)), E'\r', '')) = h then 'PASSA' else 'DIFERE' end,
    'laboratório ' || left(h, 12) || ' · aqui ' || coalesce(left((select md5(replace(prosrc, E'\r', '')) from pg_proc where oid = to_regprocedure(f)), 12), '-') from textos
  union all select 4, 'PostgreSQL 13+ em UTF8', case when current_setting('server_version_num')::int >= 130000 and getdatabaseencoding() = 'UTF8' then 'PASSA' else 'FALTA' end, current_setting('server_version') || ' ' || getdatabaseencoding()
  union all select 5, 'titular (renato_uid) preenchido', case when coalesce((select v from cfg where chave = 'renato_uid'), '') <> '' then 'PASSA' else 'FALTA' end, null
  union all select 5, 'login_mcp é um acesso ativo de papel joana', case when exists (select 1 from public.mcp_acessos a join cfg on cfg.chave = 'login_mcp' and cfg.v = a.user_id::text where a.papel = 'joana' and a.ativo) then 'PASSA' else 'FALTA' end, null
  union all select 6, 'encaminhar desligado', case when coalesce((select v from cfg where chave = 'encaminhar'), 'false') = 'false' then 'PASSA' else 'FALTA' end, coalesce((select v from cfg where chave = 'encaminhar'), 'chave ainda não existe')
  union all select 6, 'piloto: só projeto teste, até 6 por dia', case when (select n from marca) = 0 then 'INFO' when (select v from cfg where chave = 'encaminhar_projetos') = '["teste"]' and (select v::int from cfg where chave = 'encaminhar_max_dia') <= 6 then 'PASSA' else 'FALTA' end,
    coalesce((select v from cfg where chave = 'encaminhar_projetos') || ' · ' || (select v from cfg where chave = 'encaminhar_max_dia'), 'ainda não instalada')
  union all select 7, 'porta fechada para anon e authenticated', case when exists (select 1 from funcs f, unnest(array['anon', 'authenticated']) r where has_function_privilege(r, f.oid, 'execute')) then 'FALTA' else 'PASSA' end,
    (select string_agg(r || ' executa ' || f.nome, '; ') from funcs f, unnest(array['anon', 'authenticated']) r where has_function_privilege(r, f.oid, 'execute'))
  union all select 8, 'nativa ligada; ferramentas; tetos em US$ (dia; total)', 'INFO', concat_ws('; ', (select v from cfg where chave = 'ligada'), (select v from cfg where chave = 'ferramentas'), (select v from cfg where chave = 'teto_dia_usd'), (select v from cfg where chave = 'teto_total_usd'))
) x order by ordem, item;

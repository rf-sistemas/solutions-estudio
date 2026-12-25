-- D7 · SÓ LEITURA. Confere que o C-8 (04cb4fb) está inteiro e desligado. Rodar antes de instalar, depois de instalar e depois de voltar.
-- As linhas 1 a 7 têm de vir "t" nos três momentos. A linha 8 diz qual volta usar no passo 15.
with alvo(nome, corpo) as (values
  ('pts_hml.c8_conciliar(text,boolean,boolean)', 'a2710fa2d435274041e0d32531b8dc86'), ('pts_hml.c8_ler(text,text)', null),
  ('pts_hml.d1_fato_estado(text,text)', 'fb08beeeb1e51eff5516a688c2c85be2'), ('pts_hml.diagnostico_central_pts(timestamptz,text)', '530974d75109cfee6652ea2ed30a8693')
), f as (select a.*, p.oid, p.prosrc, p.proowner, p.proacl from alvo a left join pg_proc p on p.oid = to_regprocedure(a.nome))
select row_number() over (order by nome) as n, nome as item, coalesce(corpo is null and oid is not null or md5(prosrc) = corpo, false) as ok, coalesce(md5(prosrc), 'ausente') as lido from f
union all select 5, 'c8_ler presa às duas funções que ela lê', count(*) = 2, count(*)::text from pg_depend d
  where d.objid = to_regprocedure('pts_hml.c8_ler(text,text)') and d.refobjid in (to_regprocedure('pts_hml.d1_fato_estado(text,text)'), to_regprocedure('pts_hml.diagnostico_central_pts(timestamptz,text)'))
union all select 6, 'só o dono executa as quatro', count(*) = 0, count(*)::text || ' permissão(ões) a mais'
  from f cross join lateral aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) x where x.grantee <> f.proowner
union all select 7, 'desligado: sem c8_estados_central e sem c8_repos_autorizados', count(*) = 0, coalesce(string_agg(chave, ', '), 'nenhuma') from pts_hml.config where chave in ('c8_estados_central', 'c8_repos_autorizados')
union all select 8, 'volta do passo 15 a usar', null, case when to_regprocedure('pts_hml.c8_ler(text,text)') is null then 'a original (95f4e26)' else 'd1_custodia_estados_volta_c8.sql: a original é recusada pelo banco' end
order by 1;

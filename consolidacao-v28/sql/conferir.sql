-- Só leitura. Preflight e conferência dos três pacotes juntos: MATERIAL/1 (D4), integridade da missão (D2) e orçamento (D1). psql -v ON_ERROR_STOP=1 -f consolidacao-v28/sql/conferir.sql
begin transaction read only;
with f(pacote, sig) as (values
  ('material', 'joana_memoria._ret_avaliar(bigint,boolean)'), ('material', 'pts_hml._jd_precisa(text)'),
  ('missao', 'joana_memoria._missao_etapa(bigint,integer)'), ('missao', 'public.joana_missao(text,jsonb)'), ('missao', 'public.joana_encaminhar(text,jsonb)'),
  ('missao', 'joana_memoria._missao_vetada(joana_memoria.missoes)'), ('missao', 'joana_memoria._ret_veto(joana_memoria.intencoes)'), ('missao', 'joana_memoria.missao_criar_etapa()'),
  ('orcamento', 'joana_memoria._integral_cuida(text,bigint)'), ('orcamento', 'public.joana_integral_trava(text,jsonb)'), ('orcamento', 'public.joana_integral_recuperar()'), ('orcamento', 'estudio_joana._situacao(text)'))
select 'funcao' as item, pacote || ' ' || sig as nome, coalesce(md5(pg_get_functiondef(to_regprocedure(sig))), 'FALTA: PARAR') as valor from f
union all select 'instalado', 'material', (to_regprocedure('pts_hml._material_cfg()') is not null)::text
union all select 'instalado', 'missao', (to_regprocedure('public.joana_missao_parar(jsonb)') is not null)::text
union all select 'instalado', 'orcamento', (to_regclass('joana_memoria.orc_base') is not null)::text
union all select 'instalado', 'orcamento com a correção C-1', (to_regprocedure('joana_memoria._orc_inofensiva(text)') is not null)::text
union all select 'chave', 'material modo', coalesce((select valor->>'modo' from pts_hml.config where chave = 'material'), 'não instalado')
union all select 'chave', c, coalesce((select valor::text from joana_memoria.config where chave = c), 'ausente') from unnest(array['missao_integridade', 'ligada', 'encaminhar', 'teto_dia_usd', 'teto_total_usd']) c
order by 1, 2;
rollback;

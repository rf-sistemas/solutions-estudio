-- D2 · CONFERIR, só leitura. "bloqueia" = não instalar/ligar enquanto não resolver
with f(sig, m) as (values
    ('joana_memoria._enc_elegivel(text)', 'dafe108e20c4cc42bc909a3b3632ef41'),
    ('joana_memoria._enc_redisparo(text)', '9367e18c83feff962a88b88fd36421e1'),
    ('joana_memoria._enc_conciliar(bigint,text)', '2aa6500f1d5faa87bb311f2ed657765c'),
    ('joana_memoria._enc_json(joana_memoria.intencoes)', 'c491cb6bd7abffda7f4ad0107230c0a9'),
    ('joana_memoria._ret_veto(joana_memoria.intencoes)', '6a925e73cc804e1cabae21e307e11e45'),
    ('joana_memoria._ret_avaliar(bigint,boolean)', '461cc227883adafece2d098fe12352f2'),
    ('joana_memoria._ret_elegivel(text,text,text)', 'f1f5af7bd4a5da657f4dd82810d1c8c9'),
    ('joana_memoria._ret_fila(jsonb,bigint)', '05d1bfe80410d992f9832fe0ee6dca86'),
    ('joana_memoria._ret_vez(bigint,text)', '02e85456fd191b165fdde0207999aecb'),
    ('joana_memoria._ret_ordem_unica()', '44fe66dcb9f48ae9cdaef90fca0b2080'),
    ('public.joana_encaminhar(text,jsonb)', 'e936066f79723c09d773cba320fdf89b'),
    ('pts_hml._jd_precisa(text)', 'dcbd4f064826e90be11b544f603887c8'),
    ('pts_hml.d1_vencida_ciclo()', 'f253032cf392df95465bdd990c499602'),
    ('joana_memoria._intencao_protegida()', '1652d8a14c3bb21a72db790538a2db7b')),
l as (select sig, md5(pg_get_functiondef(to_regprocedure(sig))) = m as igual from f)
select 'funções iguais às conferidas (antes de instalar: 14)' as item, count(*) filter (where igual)::text as valor from l
union all select 'coluna executor instalada', (exists (select 1 from information_schema.columns where table_schema = 'joana_memoria' and table_name = 'intencoes' and column_name = 'executor'))::text
union all select 'pedidos ao D2 ligados', coalesce((select valor::text from joana_memoria.config where chave = 'd2_executor'), 'não instalado')
union all select 'pacote do D8 instalado (se true, não instalar)', (to_regclass('joana_memoria.d8_original') is not null)::text
union all select 'isolamento do D4 instalado', (to_regclass('joana_memoria.isolamento_original') is not null)::text
union all select 'emissor d2-hml ativo', (select ativo::text from pts_hml.emissores where id = 'd2-hml')
union all select 'D2 bloqueado na política', (select valor #>> '{desenvolvedor-2,bloqueado}' from pts_hml.config where chave = 'central_politica')
union all select 'dono da caixa do D2', (select emissor from pts_hml.agentes where id = 'desenvolvedor-2')
union all select 'prontidão do D2: ' || item, case when ok then 'certo' else 'falta: ' || motivo end from pts_hml.jd_verificacoes where agente = 'desenvolvedor-2'
union all select 'delegação de janelas inclui o D2', coalesce(bool_or(corpo->'agentes' ? 'desenvolvedor-2'), false)::text from pts_hml.jd_delegacoes where encerrada_em is null and ate > now();

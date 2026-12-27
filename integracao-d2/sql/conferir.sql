-- D2 · CONFERIR, só leitura. "bloqueia" = não instalar/ligar enquanto não resolver
with f(sig, m, d) as (values
    ('joana_memoria._enc_elegivel(text)', 'dafe108e20c4cc42bc909a3b3632ef41', '28dbdf69b503c5cbd4ee536de2050f86'),
    ('joana_memoria._enc_redisparo(text)', '9367e18c83feff962a88b88fd36421e1', '39af91bd0c602179b5b9d586b86b849d'),
    ('joana_memoria._enc_conciliar(bigint,text)', '2aa6500f1d5faa87bb311f2ed657765c', 'ca2ec4a333d1218da52821f0dd733e3e'),
    ('joana_memoria._enc_json(joana_memoria.intencoes)', 'c491cb6bd7abffda7f4ad0107230c0a9', 'acca42b5bfe36e0a443469144812e334'),
    ('joana_memoria._ret_veto(joana_memoria.intencoes)', '6a925e73cc804e1cabae21e307e11e45', '4bd565992a6859df8222cfc0dae75893'),
    ('joana_memoria._ret_avaliar(bigint,boolean)', 'f887b1664ab78e96696e990010473fb0', '3c74231fafbd0a62bce40aeb1ffadf58'),
    ('joana_memoria._ret_elegivel(text,text,text)', 'f1f5af7bd4a5da657f4dd82810d1c8c9', '2e7c66660ed549e31dc7e7bedef1b3a6'),
    ('joana_memoria._ret_fila(jsonb,bigint)', '05d1bfe80410d992f9832fe0ee6dca86', 'd257a000cc0cc957a551e29df1c434b2'),
    ('joana_memoria._ret_vez(bigint,text)', '02e85456fd191b165fdde0207999aecb', '35eb78d6d489e9a1c96723b2c4fedc92'),
    ('joana_memoria._ret_ordem_unica()', '44fe66dcb9f48ae9cdaef90fca0b2080', '14777990f3fe93f6e9e822a9ef25e6c8'),
    ('public.joana_encaminhar(text,jsonb)', 'e936066f79723c09d773cba320fdf89b', 'b1e08171e303c27a80329639cf4f3d27'),
    ('pts_hml._jd_precisa(text)', 'dcbd4f064826e90be11b544f603887c8', 'abe8ea1c84382a42517e9716fb3cf71e'),
    ('joana_memoria._intencao_protegida()', '1652d8a14c3bb21a72db790538a2db7b', '50c4450127c8bb6083e90f8090713720'),
    ('pts_hml.gerar_credencial(text)', '2ad8faadc13add2304d4840ad6485df3', '1924635d31138786dc67b71f3c11e2cc'),
    ('pts_hml.d1_vencida_ciclo()', 'f253032cf392df95465bdd990c499602', '0e0757f56c620c298705f0b253038ad5')),
l as (select sig, md5(pg_get_functiondef(to_regprocedure(sig))) = m as igual, md5(pg_get_functiondef(to_regprocedure(sig))) = d as nova from f)
select 'funções iguais às conferidas (antes de instalar: 15)' as item, count(*) filter (where igual)::text as valor from l
union all select 'funções do D2 no lugar (depois de instalar: 15; menos = alguém regravou uma delas)', count(*) filter (where nova)::text from l
union all select 'coluna executor instalada', (exists (select 1 from information_schema.columns where table_schema = 'joana_memoria' and table_name = 'intencoes' and column_name = 'executor'))::text
union all select 'pedidos ao D2 ligados', coalesce((select valor::text from joana_memoria.config where chave = 'd2_executor'), 'não instalado')
union all select 'pacote do D8 instalado (se true, não instalar)', (to_regclass('joana_memoria.d8_original') is not null)::text
union all select 'isolamento do D4 instalado', (to_regclass('joana_memoria.isolamento_original') is not null)::text
union all select 'saldo do D2 na Central em 24 h', (select (x->>'saldo_24h') || ' de ' || (x->>'teto_24h') from pts_hml._central_saldo('desenvolvedor-2') x)
union all select 'emissor d2-hml ativo', (select ativo::text from pts_hml.emissores where id = 'd2-hml')
union all select 'D2 bloqueado na política', (select valor #>> '{desenvolvedor-2,bloqueado}' from pts_hml.config where chave = 'central_politica')
union all select 'dono da caixa do D2', (select emissor from pts_hml.agentes where id = 'desenvolvedor-2')
union all select 'prontidão do D2: ' || item, case when ok then 'certo' else 'falta: ' || motivo end from pts_hml.jd_verificacoes where agente = 'desenvolvedor-2'
union all select 'delegação de janelas inclui o D2', coalesce(bool_or(corpo->'agentes' ? 'desenvolvedor-2'), false)::text from pts_hml.jd_delegacoes where encerrada_em is null and ate > now();

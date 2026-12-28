-- MATERIAL/1 · CONFERIR sobre a base pós-D2, só leitura. psql -f material-d4/integracao/conferir.sql
-- Por que existe: o MATERIAL/1 acrescenta texto a 2 das 15 funções do D2, e o integracao-d2/sql/conferir.sql passa a dizer 13 em vez de 15.
-- Aqui o encaixe é retirado (só na leitura) antes da soma: 15 = as funções do D2 estão intactas por baixo dele.
with f(sig, d) as (values
    ('joana_memoria._enc_elegivel(text)', '28dbdf69b503c5cbd4ee536de2050f86'),
    ('joana_memoria._enc_redisparo(text)', '39af91bd0c602179b5b9d586b86b849d'),
    ('joana_memoria._enc_conciliar(bigint,text)', 'ca2ec4a333d1218da52821f0dd733e3e'),
    ('joana_memoria._enc_json(joana_memoria.intencoes)', 'acca42b5bfe36e0a443469144812e334'),
    ('joana_memoria._ret_veto(joana_memoria.intencoes)', '4bd565992a6859df8222cfc0dae75893'),
    ('joana_memoria._ret_avaliar(bigint,boolean)', '3c74231fafbd0a62bce40aeb1ffadf58'),
    ('joana_memoria._ret_elegivel(text,text,text)', '2e7c66660ed549e31dc7e7bedef1b3a6'),
    ('joana_memoria._ret_fila(jsonb,bigint)', 'd257a000cc0cc957a551e29df1c434b2'),
    ('joana_memoria._ret_vez(bigint,text)', '35eb78d6d489e9a1c96723b2c4fedc92'),
    ('joana_memoria._ret_ordem_unica()', '14777990f3fe93f6e9e822a9ef25e6c8'),
    ('public.joana_encaminhar(text,jsonb)', 'b1e08171e303c27a80329639cf4f3d27'),
    ('pts_hml._jd_precisa(text)', 'abe8ea1c84382a42517e9716fb3cf71e'),
    ('joana_memoria._intencao_protegida()', '50c4450127c8bb6083e90f8090713720'),
    ('pts_hml.gerar_credencial(text)', '1924635d31138786dc67b71f3c11e2cc'),
    ('pts_hml.d1_vencida_ciclo()', '0e0757f56c620c298705f0b253038ad5')),
t as (select sig, d, pg_get_functiondef(to_regprocedure(sig)) x from f),
-- as mesmas trocas de material_volta.sql
l as (select sig, x, md5(regexp_replace(replace(regexp_replace(x, '    /\*material\*/c := [^\n]*/\*fim\*/\n', ''), $a$/*material*/ || (c->>'linha')/*fim*/$a$, ''),
        '/\*material\*/\(x\.entrou_em > \$1 or [^\n]*?/\*fim\*/', 'x.entrou_em > $1')) = d as igual, x like '%/*material*/%' as encaixe from t)
select 'funções do D2 intactas, descontado o encaixe (15; menos = PARAR)' as item, count(*) filter (where igual)::text as valor from l
union all select 'funções com o encaixe (0 = não instalado; 2 = instalado)', count(*) filter (where encaixe)::text from l
union all select 'função diferente: ' || sig, 'PARAR' from l where igual is not true
union all select 'peças do MATERIAL/1 (0 ou 8)', count(*)::text from pg_proc p where p.pronamespace = 'pts_hml'::regnamespace and (p.proname like '\_material\_%' or p.proname = 'material_conferir')
union all select 'gatilho material_guarda ativo (0 ou 1)', count(*)::text from pg_trigger where tgname = 'material_guarda' and tgenabled = 'O'
union all select 'modo', coalesce((select valor->>'modo' from pts_hml.config where chave = 'material'), 'não instalado')
union all select 'alcance cadastrado de D1, D2 e D3 (3)', coalesce((select count(*)::text from pts_hml.config c, jsonb_object_keys(c.valor->'alcance') k where c.chave = 'material' and k in ('dev1-claude', 'desenvolvedor-2', 'desenvolvedor-3')), '0');

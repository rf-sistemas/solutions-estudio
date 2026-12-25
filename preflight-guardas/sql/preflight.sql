-- PREFLIGHT das guardas PN-05b, PN-10 e E-1 (D1, ORD-20261225-85V8U8X5). SÓ LEITURA: um único SELECT, roda dentro de "begin read only". Nada muda.
-- O MESMO arquivo serve antes da ida, entre os passos, depois, e antes e depois da volta. Quem roda: operador já habilitado no banco.
--   ok = f      PARAR. Nenhum passo de ida nem de volta.
--   ok = t      conferido.
--   ok vazio    este arquivo não consegue decidir: um humano lê "lido" e decide (LEIA-ME, critérios de parada).
-- Os hashes são os das peças montadas no laboratório (fontes.tsv). Ver "t" aqui não autoriza instalar.
with
fn(peca, f, m) as (values
  ('PN-05b','pts_hml.d1_acionamento_exclusivo()','048d1a2c64bce91812a761a7d09b5960'), ('PN-05b','pts_hml.d1_retomada_limpa_grava()','f1114ce363e48ac0fd6a3d34a7284006'),
  ('PN-05b','pts_hml.d1_retomada_mantem_marca()','289e165e15f13802fe82d3713398a7e5'), ('PN-05b','pts_hml.d1_vaga_ocupada(text,bigint,boolean)','f4c93323597a2c3d337cb37f79ac9df6'),
  ('PN-10','pts_hml.d1_sessao_efetiva()','6781c5cd623e8d63a5c83865d921efde'), ('PN-10','pts_hml.d1_sessao_chave(text,text)','1faf416a5f16e6b1b6f55d956735ed35'),
  ('E-1','pts_hml._d3_despertar_recusa(bigint)','c99c845339298ada4141542cfecdbbea'), ('E-1','pts_hml.d1_d3_mantem_marca()','8faa634c0e55c78fc5bed24f02966b71'),
  ('E-1','pts_hml.d1_d3_tira_marca()','e9e2056278f18cc5783d429816d103e7'), ('E-1','pts_hml.d1_d3_espera_ciclo()','d22eae9c7c607f1325981d8f17e64bd1'),
  ('E-1','pts_hml.d1_d3_recusa(bigint)','d41d8cd98f00b204e9800998ecf8427e')),   -- corpo SQL padrão: prosrc é vazio
tg(peca, t, g, m) as (values
  ('PN-05b','acionamentos_central','d1_acionamento_exclusivo','28f6fc943266f64a6dedb3a46dcf6c66'), ('PN-05b','ordens','d1_retomada_limpa','49623d7335b5fcae68bb7a125d4553e7'),
  ('PN-05b','ordens','d1_retomada_mantem_marca','c69dc4b9a4a61f1ca0021b7180d363f7'), ('PN-10','ordem_atividade','d1_sessao_efetiva','834339384be2ddd25dad87b1a24ee222'),
  ('E-1','ordens','d1_d3_mantem_marca','2a9c748ae96c4e05cf0dc687419d499c'), ('E-1','ordens','d1_d3_tira_marca','c2e50e023b35e58d2e51d578c1049d34'),
  ('Central','acionamentos_central','acionamento_guarda','b8814d30c8aacc97e5b976d85a6f5a7e'), ('Central','acionamentos_central','acionamento_imutavel','c3cd5596f374e66c1e06895f46491d0f'),
  ('Central','acionamentos_central','acionamento_sem_truncate','8cfaa4f35278644140b7b85f488dd6c0'), ('Central','ordem_atividade','ordem_atividade_hash','53ca7cddf0221ac11ac48c5fa733ac5e'),
  ('Central','ordem_atividade','ordem_atividade_imutavel','a5c4b7229ab9576ced1c6aa4640dd75c'), ('S20','ordens','d4_ordem_unica','99f98c74f6da3a072c5277bbe19f1356'),
  ('S20','ordens','d4_ordem_unica_volta_a_viver','9d9074f507c031a0448ebad7e2116408'), ('S20','ordens','d4_projeto_auditar','3b8ae37586271bad6a5dfe4a5c3823a0'),
  ('S20','ordem_atividade','d4_projeto_entrega','cd2e4777445166fdd8c65caec83d8057'), ('despertar','acionamentos_central','d3_despertar_guarda','4875fb2b576fbe2d6ee0ba5dcf7d84c7'),
  ('despertar','ordem_atividade','d3_fase_da_dona','84bcb5a337488f0754efb0989ce80eeb'), ('P-1','ordem_atividade','guarda_conclusao_p1','36b8b0df3717b7407c3cc1dfc00c7a55'),
  ('conjunto','ordem_atividade','guarda_recebimento_a3','8dcd74170920c16969c7fa4c8ea9118b'), ('v30.1','ordem_atividade','d1_fase_na_validade','346918754ef0f637e949c257f0a9e259')),
-- funções da Central por onde as guardas passam. Os corpos aceitos são os que rodaram com as três guardas no laboratório
bs(f, ms) as (values
  ('pts_hml._fase(bigint,text,text,text,text,text)', array['36ee2a61dab8915d009f82676f3a588f']), ('public.pts_central(text,jsonb)', array['e869b4313617896f874a6ecb51df061b','da910db46a065775625aff5aa9c076fd']),
  ('public.pts_central_d4(text,jsonb)', array['d75f3b4ef7af42eed6a6b46ec2a3cd02','af8ea9d37122a9d784425118a128f9bf']), ('public.pts_central_v57(text,jsonb)', array['b262253da6e735299bd7a29eca7cbc30']),
  ('pts_hml._acionamento_guarda()', array['5240600cf3865f70faa53627ad00f606'])),
rt as (select x.c::regclass rel, x.t from (select 'pts_hml.' || t c, t from (values ('ordens'), ('acionamentos_central'), ('ordem_atividade')) z(t)) x),
gat as (select rt.t, g.tgname::text g, md5(pg_get_triggerdef(g.oid)) m, g.tgenabled from rt join pg_trigger g on g.tgrelid = rt.rel and not g.tgisinternal),
h as (select f, (select md5(prosrc) from pg_proc where oid = to_regprocedure(f)) m from (select f from fn union select f from bs union select unnest(array['pts_hml.central_ciclo()','pts_hml.d3_parada_ciclo()','pts_hml.d3_executar_sessao(jsonb)','public.pts_d3(text,jsonb)','pts_hml._d3_despertar_guarda()',
  'pts_hml.d1_conclusao_guarda()','pts_hml.d1_sessao_encerrada(text)','pts_hml.d1_no_intervalo(text,timestamptz,integer)','pts_hml.d1_vencida_ciclo()','pts_hml.d1_recebimento_guarda()','pts_hml.d1_fase_na_validade()'])) z),
cr as (select jobname::text nome, schedule::text ag, btrim(command) cmd, coalesce((to_jsonb(j)->>'active')::boolean, true) ativo from cron.job j),
-- cada pedaço de cada guarda: existe? é o desta entrega?
ped as (
  select fn.peca, fn.f o_que, h.m is not null and (fn.f <> 'pts_hml._d3_despertar_recusa(bigint)' or h.m <> '618792a38c538e239b73dae1d386cca8') existe, h.m = fn.m certo from fn join h using (f)
  union all select tg.peca, 'gatilho ' || tg.g, gat.g is not null, gat.m = tg.m and gat.tgenabled = 'O' from tg left join gat on gat.t = tg.t and gat.g = tg.g where tg.peca in ('PN-05b','PN-10','E-1')
  union all select 'PN-05b', 'tabela d1_retomada_limpa', c.oid is not null, c.relrowsecurity and not coalesce(has_table_privilege('anon', c.oid, 'select') or has_table_privilege('authenticated', c.oid, 'select') or has_table_privilege('service_role', c.oid, 'select'), true)
    from (select 1) u left join pg_class c on c.oid = to_regclass('pts_hml.d1_retomada_limpa')
  union all select 'E-1', 'agenda pts-hml-d1-d3-espera', n > 0, n = 1 and bem from (select count(*) n, coalesce(bool_and(ativo and ag = '*/2 * * * *' and cmd = 'select pts_hml.d1_d3_espera_ciclo()'), false) bem from cr where nome = 'pts-hml-d1-d3-espera') c),
pec as (select peca, count(*) filter (where existe) n, count(*) t, bool_and(coalesce(existe and certo, false)) inteira, string_agg(o_que, ', ' order by o_que) filter (where not coalesce(existe and certo, false)) falta from ped group by peca),
ab as (select o.*, coalesce(o.ordem_id, o.codigo) cod, (select count(*) from pts_hml.acionamentos_central x where x.ordem = o.id and x.resultado is distinct from 'falhou') nac,
    (select count(*) from pts_hml.ordem_atividade a where a.ordem = o.id and a.fase = 'retomada') nre from pts_hml.ordens o where o.tipo <> 'controle' and o.estado in ('pendente','acionada','recebida','em_execucao','impedida')),
viva as (select * from ab where coalesce(least(expira_em, (ord->>'expira_em')::timestamptz) > now(), true)),
lote as (select exists (select 1 from gat where g = 'guarda_conclusao_p1' and tgenabled = 'O') and (select m from h where f = 'pts_hml.d1_conclusao_guarda()') = '5e40aee5e06e97b4a46db2c298d1acdc' p1,
    (select m from h where f = 'pts_hml.d1_conclusao_guarda()') is not null p1x, (select m from h where f = 'pts_hml.d1_sessao_encerrada(text)') se, (select m from h where f = 'pts_hml.d1_no_intervalo(text,timestamptz,integer)') ni,
    (select m from h where f = 'pts_hml.d1_vencida_ciclo()') ve, (select m from h where f = 'pts_hml.d3_parada_ciclo()') pa, (select m from h where f = 'public.pts_central(text,jsonb)') pc, (select m from h where f = 'public.pts_central_d4(text,jsonb)') pd,
    pts_hml.cfg('d1_intervalo_por_conclusao') li, (select count(*) from cr where nome = 'pts-hml-d1-vencida' and ativo) cv),
lt as (select *, case when not p1x and se is null and ni is null and ve is null and li is null and pc = 'e869b4313617896f874a6ecb51df061b' and pd = 'd75f3b4ef7af42eed6a6b46ec2a3cd02' and cv = 0 then 'nenhuma peça'
    when p1 and se is null and ni is null and ve is null and li is null and pc = 'e869b4313617896f874a6ecb51df061b' and pd = 'd75f3b4ef7af42eed6a6b46ec2a3cd02' and cv = 0 then 'P-1'
    when p1 and se = '179167edfba6801085ac47f2edfd1c73' and ni = 'f4a36b4eadb04136231ff2665a8066c5' and ve is null and li = 'false' and pc = 'da910db46a065775625aff5aa9c076fd' and pd = 'af8ea9d37122a9d784425118a128f9bf' and cv = 0 then 'P-1, ritmo desligado'
    when p1 and se = 'ad869bc37c0d51203d34b0dd38b6994c' and ni = 'f4a36b4eadb04136231ff2665a8066c5' and ve = '046a2d3ff411395db3359f65c23c8a03' and pa = 'b36ddc5d04d1749ffa31d0449cc994c4' and pc = 'da910db46a065775625aff5aa9c076fd' and pd = 'af8ea9d37122a9d784425118a128f9bf' and cv = 1
      then case li when 'true' then 'completo, ritmo ligado' when 'false' then 'P-1, ritmo e conjunto, desligado' end end etapa from lote)
select n, item, ok, lido from (
  select 1 n, 'ambiente: PostgreSQL 14 ou mais' item, current_setting('server_version_num')::int >= 140000 ok, current_setting('server_version') lido
  union all select 2, 'ambiente: quem roda é dono das 3 tabelas, da função do despertar e pode criar no pts_hml', coalesce((select bool_and(pg_has_role(current_user, c.relowner, 'usage')) from pg_class c join rt on rt.rel = c.oid)
      and coalesce((select pg_has_role(current_user, p.proowner, 'usage') from pg_proc p where p.oid = to_regprocedure('pts_hml._d3_despertar_recusa(bigint)')), true) and has_schema_privilege('pts_hml', 'create') and has_schema_privilege('cron', 'usage'), false), current_user::text
  union all select 3, 'parada: nenhuma janela aberta', count(*) = 0, coalesce(string_agg(ordem_id || ' até ' || to_char(fim at time zone 'UTC', 'DD/MM HH24:MI"Z"'), ', '), 'nenhuma') from pts_hml.janelas where encerrada_em is null
  union all select 4, 'parada: nenhuma ordem em curso (acionada, recebida, em execução)', count(*) = 0, coalesce(string_agg(cod || ' ' || para || ' ' || estado || case when nac > 1 then ', ' || nac || ' acionamentos' else '' end, '; ' order by id), 'nenhuma') from ab where estado in ('acionada','recebida','em_execucao')
  union all select 5, 'parada: nenhuma retomada automática marcada', count(*) = 0, coalesce(string_agg(cod || ' ' || para, '; ' order by id), 'nenhuma') from ab where estado = 'pendente' and reacionar
  union all select 6, 'parada: nenhum acionamento sem resultado', count(*) = 0, coalesce(string_agg('acionamento ' || id || ' ' || agente, '; ' order by id), 'nenhum') from pts_hml.acionamentos_central where resultado = 'pendente'
  union all select 7, 'parada: nenhuma ordem viva parada no meio da retomada (marca limpa, sem novo disparo)', count(*) = 0, coalesce(string_agg(cod || ' ' || para, '; ' order by id), 'nenhuma') from viva where estado = 'pendente' and not reacionar and nac > 0 and nre >= nac
  union all select 8, 'base: ' || bs.f, coalesce(h.m = any (bs.ms), false), coalesce(h.m, 'ausente') from bs join h using (f)
  union all select 9, 'base: pts_hml.central_ciclo()', case m when '40e3d973f7d6f5a973133a8ca38f24c3' then true when 'b847cf5afd2130c341496296dbf256da' then null else false end,
      coalesce(m, 'ausente') || case when m = 'b847cf5afd2130c341496296dbf256da' then ' = o lido no HML em 19/12; a fonte não está no repositório, testado só com a reconstrução dela' else '' end from h where f = 'pts_hml.central_ciclo()'
  union all select 10, 'base: gatilhos das 3 tabelas são todos conhecidos, no texto conferido e ligados', count(*) filter (where not bom) = 0, coalesce(string_agg(q, ', ' order by q) filter (where not bom), count(*) || ' gatilhos')
      from (select gat.t || '.' || gat.g || case when gat.tgenabled <> 'O' then ' (desligado)' when tg.g is null then ' (desconhecido)' when tg.m <> gat.m then ' (outro texto)' else '' end q, tg.g is not null and tg.m = gat.m and gat.tgenabled = 'O' bom from gat left join tg on tg.t = gat.t and tg.g = gat.g) z
  union all select 11, 'base: gatilhos fixos da Central e do S20 presentes', count(*) = 0, coalesce(string_agg('falta ' || tg.t || '.' || tg.g, ', '), 'todos') from tg left join gat on gat.t = tg.t and gat.g = tg.g where tg.peca in ('Central','S20') and gat.g is null
  union all select 12, 'base: despertar do D3 (76db4fc) inteiro — pré-requisito da E-1', coalesce((select m from h where f = 'pts_hml._d3_despertar_recusa(bigint)') in ('618792a38c538e239b73dae1d386cca8','c99c845339298ada4141542cfecdbbea') and (select m from h where f = 'pts_hml._d3_despertar_guarda()') = '9c7f74fd09bc76c34ba5f754d9b78dee'
      and (select m from h where f = 'pts_hml.d3_executar_sessao(jsonb)') = 'c2543aef2a2990f5c4da3ca6c4b9da16' and (select m from h where f = 'public.pts_d3(text,jsonb)') = '3d8213c6696e9a80b3680f0b0582222c' and (select m from h where f = 'pts_hml.d3_parada_ciclo()') in ('7d69c7f6c052ec35d181fcf327e9e61d','b36ddc5d04d1749ffa31d0449cc994c4')
      and (select count(*) = 2 from gat where g in ('d3_despertar_guarda','d3_fase_da_dona') and tgenabled = 'O') and (select count(*) = 1 from cr where nome = 'pts-hml-d3-parada' and ativo), false), 'interruptor d3_despertar: ' || coalesce(pts_hml.cfg('d3_despertar')->>'ativo', 'ausente')
  union all select 13, 'base: Lote 1 num ponto conhecido da sequência dele', etapa is not null and ((pa = 'b36ddc5d04d1749ffa31d0449cc994c4') = (ve is not null) or pa is null), coalesce(etapa, 'mistura fora da sequência P-1, ritmo, conjunto, ligar') from lt
  union all select 14, 'base: validade.sql da v30.1/v31 ausente, ou inteira e com a P-1', (v.m is null and not v.g) or (v.m = '0e5e440acbe7055f6c0c7c021ad54d48' and v.g and lt.p1), coalesce(v.m, 'ausente') from lt, (select m, exists (select 1 from gat where g = 'd1_fase_na_validade') g from h where f = 'pts_hml.d1_fase_na_validade()') v
  union all select 15, 'base: C-8 ausente ou inerte', pts_hml.cfg('c8_estados_central') is distinct from 'true'::jsonb, case when to_regprocedure('pts_hml.c8_conciliar(text,boolean,boolean)') is null then 'ausente' else 'instalado' end || ', chave ' || coalesce(pts_hml.cfg('c8_estados_central')::text, 'ausente')
  union all select 16, 'base: agendas que gravam na Central são só as conhecidas', case when count(*) filter (where not bom) = 0 then true end, coalesce(string_agg(nome || case when not ativo then ' (parada)' else '' end, ', ' order by nome) filter (where not bom), count(*) || ' agendas')
      from (select nome, ativo, ativo and nome in ('pts-hml-central','pts-hml-central-funcao','pts-hml-janela','pts-hml-motor','pts-hml-vigia','pts-hml-d3-parada','pts-hml-d1-vencida','pts-hml-d1-d3-espera') bom from cr where cmd ~* 'pts') z
  union all select 17, 'guarda ' || peca || ': ausente ou inteira', n = 0 or inteira, case when n = 0 then 'ausente' when inteira then 'instalada' else 'INCOMPLETA OU OUTRA VERSÃO: ' || falta end from pec
  union all select 18, 'PN-05b: nenhuma ordem viva pendente já gastou os acionamentos do ciclo (não sairia mais)', count(*) = 0, coalesce(string_agg(cod || ' ' || para || ' ' || nac || ' acionamentos, ' || nre || ' retomadas', '; ' order by id), 'nenhuma') from viva where estado = 'pendente' and nac > nre
  union all select 19, 'PN-10: a última recebida do D1 traz a sessão real no campo (ponte 812ae13 em uso)', case when s is null then null else s ~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' or s ~ '^(session|cse)_' end,
      coalesce(case when s ~ '/actions/runs/' or s ~ '^(gha-)?[0-9]+$' then 'execução do GitHub (ponte antiga)' when s = '-' then 'vazia' else 'sessão' end || ' em ' || to_char(em at time zone 'UTC', 'DD/MM HH24:MI"Z"'), 'nenhuma recebida do D1 no banco')
      from (select 1) u left join lateral (select coalesce(nullif(btrim(a.sessao), ''), '-') s, a.em from pts_hml.ordem_atividade a where a.agente = 'dev1-claude' and a.fase = 'recebida' and a.por <> 'central' order by a.id desc limit 1) r on true) z order by n, item;

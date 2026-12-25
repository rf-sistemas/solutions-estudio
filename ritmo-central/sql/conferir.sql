-- SÓ LEITURA. Uma linha por item; 'ok' = falso em qualquer item "antes" = não aplicar. Serve antes de ritmo.sql, depois dele e depois de ligar.sql.
with f as (select pg_get_functiondef(to_regprocedure('public.pts_central(text,jsonb)')) c, pg_get_functiondef(to_regprocedure('public.pts_central_d4(text,jsonb)')) d),
  t as (select 'ult > now() - make_interval(mins => c.intervalo_min)'::text a, 'pts_hml.d1_no_intervalo(c.agente, ult, c.intervalo_min)'::text b, $x$'intervalo_min',cc.intervalo_min$x$::text p),
  n as (select (length(c) - length(replace(c, a, ''))) / length(a) c0, (length(d) - length(replace(d, a, ''))) / length(a) d0, (length(c) - length(replace(c, p, ''))) / length(p) p0,
               (length(c) - length(replace(c, b, ''))) / length(b) c1, (length(d) - length(replace(d, b, ''))) / length(b) d1 from f, t),
  k as (select pts_hml._central_politica('desenvolvedor-3') d3, pts_hml._central_politica('dev1-claude') d1, pts_hml.cfg('d1_intervalo_por_conclusao') r)
select * from (
  select 1 ordem, 'antes: trechos do intervalo (1|4|1)' item, c0 || '|' || d0 || '|' || p0 valor, (c0, d0, p0) = (1, 4, 1) ok from n
  union all select 2, 'antes: nenhuma janela aberta', coalesce((select string_agg(ordem_id || ' até ' || fim, ', ') from pts_hml.janelas where encerrada_em is null), 'nenhuma'), not exists (select 1 from pts_hml.janelas where encerrada_em is null)
  union all select 3, 'antes: D3 desbloqueado, max_janela 2, teto 24 h >= 6', d3::text, coalesce(not (d3->>'bloqueado')::boolean and (d3->>'max_janela')::int = 2 and (d3->>'teto_24h')::int >= 6, false) from k
  union all select 4, 'antes: canal do D3 com limite 6', (select 'limite ' || limite_dia || ', intervalo ' || intervalo_min || ', tipo ' || tipo from pts_hml.canais where agente = 'desenvolvedor-3'), (select limite_dia = 6 from pts_hml.canais where agente = 'desenvolvedor-3')
  union all select 5, 'antes: guardas da JANELA/2 e do piloto ativas', (select string_agg(tgname, ', ' order by tgname) from pg_trigger where tgrelid = 'pts_hml.acionamentos_central'::regclass and not tgisinternal and tgenabled = 'O'),
    (select count(*) = 2 from pg_trigger where tgrelid = 'pts_hml.acionamentos_central'::regclass and tgname in ('acionamento_guarda', 'd3_despertar_guarda') and tgenabled = 'O')
  union all select 6, 'antes: ritmo ainda não instalado', coalesce(r::text, 'ausente'), r is null and to_regprocedure('pts_hml.d1_no_intervalo(text,timestamptz,integer)') is null from k
  union all select 7, 'informativo: interruptor d3_despertar', coalesce(pts_hml.cfg('d3_despertar')->>'ativo', 'ausente'), null
  union all select 8, 'informativo: D1', d1::text || ' ' || (select 'limite ' || limite_dia || ', intervalo ' || intervalo_min from pts_hml.canais where agente = 'dev1-claude'), null from k
  union all select 9, 'depois de ritmo.sql: trechos trocados (1|4)', c1 || '|' || d1, (c1, d1) = (1, 4) from n
  union all select 10, 'depois de ligar.sql: ritmo true e max_janela 6', coalesce(r::text, 'ausente') || '|' || (d3->>'max_janela'), coalesce(r = 'true'::jsonb and (d3->>'max_janela')::int = 6, false) from k) z order by ordem;

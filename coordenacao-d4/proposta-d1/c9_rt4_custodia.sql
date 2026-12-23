-- PROPOSTA AO D1 (dono de public.pts_custodia) — NÃO APLICADA. C-9 e RT-4 na mesma listagem da custódia; mesma porta, mesma permissão.
-- Cada decisão ganha evento_assinado: o que a cadeia de eventos guarda para ela (null = nenhum humano a assinou). E a resposta ganha
--   coordenacao          autorizações COORDENA/1 e as ordens que elas sustentam (pts_hml.d4_co_custodia);
--   eventos_sem_decisao  evento assinado por humano cuja decisão sumiu da tabela.
-- Nada sai da resposta de hoje: o conferidor atual continua funcionando. Aplicar depois de d4_coordenacao.sql. Volta: c9_rt4_custodia_volta.sql
do $$ declare d text := pg_get_functiondef('public.pts_custodia(text,jsonb)'::regprocedure); k int;
  a text[] := array[$a$cc.em, cc.impressao, cc.passkey
$a$, $a$order by dd.id limit 1000) x), '[]'::jsonb));$a$];
  b text[] := array[$b$cc.em, cc.impressao, cc.passkey,
          (select jsonb_build_object('seq', ev.seq, 'por', ev.por, 'resultado', coalesce(ev.dados->>'resultado', ev.dados->>'estado')) from pts_hml.eventos ev
            where ev.tarefa = dd.tarefa and ev.dados->>'decisao' = dd.id::text and pts_hml.e_humano(ev.por) order by ev.seq limit 1) evento_assinado
$b$, $b$order by dd.id limit 1000) x), '[]'::jsonb),
      'coordenacao', pts_hml.d4_co_custodia(coalesce((p->>'desde')::timestamptz, now() - interval '30 days')),
      'eventos_sem_decisao', coalesce((select jsonb_agg(jsonb_build_object('tarefa', ev.tarefa, 'seq', ev.seq, 'por', ev.por, 'decisao', ev.dados->>'decisao') order by ev.tarefa, ev.seq) from pts_hml.eventos ev
        where ev.dados ? 'decisao' and pts_hml.e_humano(ev.por) and ev.gravado_em >= coalesce((p->>'desde')::timestamptz, now() - interval '30 days') and not exists (select 1 from pts_hml.decisoes z where z.id::text = ev.dados->>'decisao')), '[]'::jsonb));$b$];
begin
  if position('d4_co_custodia' in d) > 0 then raise notice 'já aplicado'; return; end if;
  for k in 1..2 loop
    if (length(d) - length(replace(d, a[k], ''))) / length(a[k]) <> 1 then raise exception 'NÃO APLICADO: pts_custodia não é a versão esperada (trecho %)', k; end if;
    d := replace(d, a[k], b[k]);
  end loop;
  execute d;
end $$;

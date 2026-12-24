-- D1 · P-1: conferência ANTES de instalar. Só leitura. Uma linha por item; 'ok' = f pede atenção.
-- As linhas 'ordem aberta' são as que já receberam e hoje não poderiam concluir com a guarda: precisam de recebimento, de cancelamento ou de nova ordem.
with ab as (
  select o.*, least(o.expira_em, (o.ord->>'expira_em')::timestamptz) as vale, exists (select 1 from pts_hml.ordem_atividade a join pts_hml.canais c on c.agente = o.para and c.emissor = a.por
      where a.ordem = o.id and a.agente = o.para and a.fase in ('recebida','sessao_iniciada')
        and a.id > coalesce((select max(b.id) from pts_hml.ordem_atividade b where b.ordem = o.id and b.fase in ('retomada','impedimento')), 0)) as recebeu
  from pts_hml.ordens o where o.tipo <> 'controle' and o.estado in ('recebida','em_execucao'))
select 'função ' || f.nome as item, coalesce(md5(p.prosrc) = any(f.m), false) as ok, coalesce(md5(p.prosrc), 'ausente') as lido
  from (values ('public.pts_central(text,jsonb)', array['e869b4313617896f874a6ecb51df061b', 'b49b7a2f744d8df81dce109c7da1fa86']), ('pts_hml._fase(bigint,text,text,text,text,text)', array['36ee2a61dab8915d009f82676f3a588f'])) f(nome, m)
  left join pg_proc p on p.oid = to_regprocedure(f.nome)
union all select 'gatilho P-1 ainda não instalado', count(*) = 0, count(*)::text from pg_trigger where tgrelid = 'pts_hml.ordem_atividade'::regclass and tgname = 'guarda_conclusao_p1'
union all select 'gatilho de ordem_atividade: ' || tgname, tgenabled = 'O', pg_get_triggerdef(oid) from pg_trigger where tgrelid = 'pts_hml.ordem_atividade'::regclass and not tgisinternal and tgname <> 'guarda_conclusao_p1'
union all select 'ordem aberta ' || coalesce(ordem_id, codigo), false, concat_ws('; ', case when not recebeu then 'sem recebimento do emissor do canal nesta rodada' end,
    case when vale is null then 'sem validade' when vale <= now() then 'vencida às ' || to_char(vale at time zone 'UTC', 'YYYY-MM-DD HH24:MI"Z"') end) from ab where not recebeu or vale is null or vale <= now()
-- histórico: conclusões dos últimos 14 dias que a guarda teria recusado, por agente. Se algum agente ativo aparece, a rotina dele precisa passar a registrar 'recebida' antes de instalar.
union all select 'conclusões de ' || h.agente || ' em 14 dias', h.sem = 0 and h.tarde = 0, h.n || ' no total; ' || h.sem || ' sem recebimento; ' || h.tarde || ' fora da validade' from (
  select c.agente, count(*) n, count(*) filter (where not exists (select 1 from pts_hml.ordem_atividade a where a.ordem = c.ordem and a.id < c.id and a.por = c.por and a.fase in ('recebida','sessao_iniciada')
      and a.id > coalesce((select max(b.id) from pts_hml.ordem_atividade b where b.ordem = c.ordem and b.id < c.id and b.fase in ('retomada','impedimento')), 0))) sem,
    count(*) filter (where c.em >= least(o.expira_em, (o.ord->>'expira_em')::timestamptz)) tarde
  from pts_hml.ordem_atividade c join pts_hml.ordens o on o.id = c.ordem where c.fase = 'conclusao' and c.por <> 'central' and c.em > now() - interval '14 days' group by c.agente) h
order by 1;

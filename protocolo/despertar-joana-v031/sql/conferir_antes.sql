-- SÓ LEITURA. Rodar no HML antes de aplicar o v0.3.1. Não mostra segredo nem endereço completo.
-- 1) as funções são as do v0.3? (todas "igual"; se alguma for "DIFERENTE", não aplicar)
select f.n as funcao, case when md5(p.prosrc) = f.m then 'igual' else 'DIFERENTE' end as v03
  from (values ('public.prova_eventos_dev(text,jsonb)', '3d7feca4cb33b1713f6b28dd3baf591c'), ('public.prova_eventos_ciclo()', '263b61ffec5713ed65db37a61a4745f3')) f(n, m) left join pg_proc p on p.oid = to_regprocedure(f.n);
-- 2) o ChatGPT troca o endereço ao renovar? Mais de uma linha para a mesma pessoa e evento = trocou (ou há duas ligadas)
select dense_rank() over (order by user_id) as pessoa, nome, left(id, 12) as assinatura, criada_em, verificada_em, refresh_before, cancelada_em,
       cancelada_em is null and refresh_before > now() as ativa from prova_eventos.assinaturas where nome = 'solutions.estudio.desenvolvedor' order by criada_em;
-- 3) o que está sem tratar nas últimas 48 h: é o máximo de fatos que o primeiro ciclo depois da aplicação pode avisar
select q.atividade, q.ordem_codigo, q.fase, q.em, count(v.id) as envios, count(v.entregue_em) as aceitos, max(v.tentativas) as tentativas, max(v.status_http) as http,
       bool_or(s.cancelada_em is null and s.refresh_before > now()) as por_assinatura_ativa
  from prova_eventos.dev_fila q left join prova_eventos.dev_envios d on d.atividade = q.atividade left join prova_eventos.envios v on v.event_id = d.event_id
  left join prova_eventos.assinaturas s on s.id = d.assinatura where q.tratada_em is null and q.em > now() - interval '48 hours' group by 1, 2, 3, 4 order by 1;

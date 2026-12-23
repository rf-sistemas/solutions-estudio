-- Uma linha por teste: "OK|FALHA  id  descrição". O resumo é lido em transação READ ONLY.
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
begin transaction read only;
select pts_hml.resumo_noite('2026-12-10 18:00-03','2026-12-11 06:00-03','2026-12-12 12:00Z') as r \gset
select pts_hml.resumo_noite(null, null, '2026-12-11 15:00Z') as d1 \gset
select pts_hml.resumo_noite(null, null, '2026-12-11 01:00Z') as d2 \gset
select pts_hml.resumo_noite(null, null, '2026-12-11 21:00Z') as d3 \gset
select pts_hml.resumo_noite('2026-01-01 18:00-03','2026-01-02 06:00-03') as vazio \gset
commit;
create function lab.cods(j jsonb) returns text language sql as $$ select coalesce(string_agg(replace(x->>'ordem','ORD-X-',''), ',' order by n), '') from jsonb_array_elements(j->'itens') with ordinality t(x, n) $$;
create function lab.erro(q text) returns text language plpgsql as $$ begin execute q; return 'sem erro'; exception when others then return sqlstate; end $$;
select case when ok then 'OK    ' else 'FALHA ' end || id || '  ' || nome from (values
 ('P01','emitidas: início entra, 1 s antes não entra, depois não entra', lab.cods(:'r'::jsonb#>'{atividade_no_periodo,emitidas}') = 'CONCL,IMPED,PEND,CANC,DIVERG'),
 ('P02','recebidas (não confunde com acionada nem com sessão)', lab.cods(:'r'::jsonb#>'{atividade_no_periodo,recebidas}') = 'CONCL,IMPED,EXEC'),
 ('P03','concluídas: a das 06:00 em ponto fica fora', lab.cods(:'r'::jsonb#>'{atividade_no_periodo,concluidas}') = 'CONCL'),
 ('P04','impedidas: 1 ordem, 2 registros', :'r'::jsonb#>>'{atividade_no_periodo,impedidas,ordens}' = '1' and :'r'::jsonb#>>'{atividade_no_periodo,impedidas,registros}' = '2'),
 ('P05','impedimento diz quem gravou (agente x central)', :'r'::jsonb#>>'{atividade_no_periodo,impedidas,itens,0,por}' = 'dev1-claude' and :'r'::jsonb#>>'{atividade_no_periodo,impedidas,itens,1,por}' = 'central'),
 ('P06','pendentes: só o estado pendente', lab.cods(:'r'::jsonb#>'{situacao_no_corte,pendente}') = 'VENC,PEND,DIVERG'),
 ('P07','pendentes: vencida separada da válida', :'r'::jsonb#>>'{situacao_no_corte,pendente,vencidas}' = '1' and :'r'::jsonb#>>'{situacao_no_corte,pendente,validas}' = '2'),
 ('P08','em execução NO CORTE, embora concluída depois', lab.cods(:'r'::jsonb#>'{situacao_no_corte,em_execucao}') = 'EXEC'),
 ('P09','impedida no corte', lab.cods(:'r'::jsonb#>'{situacao_no_corte,impedida}') = 'IMPED'),
 ('P10','retomada e cancelada; fase tardia não ressuscita a cancelada', lab.cods(:'r'::jsonb#>'{atividade_no_periodo,retomadas}') = 'IMPED' and :'r'::jsonb#>>'{atividade_no_periodo,canceladas,itens,0,estado_no_corte}' = 'cancelada'),
 ('P11','controle contado à parte, nunca como concluída', :'r'::jsonb#>>'{ordens_de_controle,ordens}' = '1' and :'r'::jsonb#>>'{ordens_de_controle,itens,0,referencia}' = 'ORD-X-IMPED'),
 ('P12','divergência entre fases e registro é apontada, e só ela', :'r'::jsonb->'divergencias' = '[{"ordem":"ORD-X-DIVERG","pelas_fases":"pendente","no_registro":"concluida"}]'::jsonb),
 ('P13','horário de Bahia com fuso (02:30Z = 23:30 do dia 10)', :'r'::jsonb#>>'{atividade_no_periodo,concluidas,itens,0,em}' = '2026-12-10T23:30:00-03:00'),
 ('P14','toda referência confere com a linha gravada (id, hash, ordem)', (select count(*) = 13 and bool_and(a.id is not null and a.hash is not null) from jsonb_each(:'r'::jsonb->'atividade_no_periodo') g, jsonb_array_elements(g.value->'itens') i
    left join (pts_hml.ordem_atividade a join pts_hml.ordens o on o.id = a.ordem) on a.id = (i->>'fase_id')::bigint and a.hash = i->>'fase_hash' and o.ordem_id = i->>'ordem' and a.em = (i->>'em')::timestamptz)),
 ('P15','eventos do PTS: faixa de seq, tipos e sha do último', :'r'::jsonb#>'{eventos_pts,itens}' = '[{"tarefa":"TSK-20261213-DEV102","eventos":2,"seq_inicial":102,"seq_final":103,"por_tipo":{"nota":1,"estado":1},"sha256_final":"h103"}]'::jsonb),
 ('P16','padrão ao meio-dia: a noite que passou, fechada', :'d1'::jsonb->'periodo' = '{"inicio":"2026-12-10T18:00:00-03:00","fim":"2026-12-11T06:00:00-03:00","corte":"2026-12-11T06:00:00-03:00","em_andamento":false}'::jsonb and :'d1'::jsonb->'atividade_no_periodo' = :'r'::jsonb->'atividade_no_periodo'),
 ('P17','padrão às 22:00: noite em andamento, corte agora', :'d2'::jsonb->'periodo' = '{"inicio":"2026-12-10T18:00:00-03:00","fim":"2026-12-11T06:00:00-03:00","corte":"2026-12-10T22:00:00-03:00","em_andamento":true}'::jsonb and lab.cods(:'d2'::jsonb#>'{atividade_no_periodo,concluidas}') = ''),
 ('P18','padrão às 18:00 em ponto: noite nova, ainda vazia', :'d3'::jsonb#>>'{periodo,inicio}' = '2026-12-11T18:00:00-03:00' and :'d3'::jsonb#>>'{atividade_no_periodo,emitidas,registros}' = '0'),
 ('P19','período sem nada: zeros e listas vazias, não nulos', :'vazio'::jsonb#>'{atividade_no_periodo,emitidas}' = '{"ordens":0,"registros":0,"itens":[]}'::jsonb and :'vazio'::jsonb#>'{situacao_no_corte,pendente,itens}' = '[]'::jsonb and :'vazio'::jsonb->'eventos_pts' = '{"tarefas":0,"eventos":0,"itens":[]}'::jsonb and :'vazio'::jsonb->'divergencias' = '[]'::jsonb),
 ('P20','o texto da ordem não sai no resumo', :'r' !~ 'TEXTO-SIGILOSO'),
 ('N01','só início', lab.erro($q$select pts_hml.resumo_noite('2026-12-10 21:00Z')$q$) = '22023'),
 ('N02','só fim', lab.erro($q$select pts_hml.resumo_noite(p_fim => '2026-12-10 21:00Z')$q$) = '22023'),
 ('N03','fim igual ao início', lab.erro($q$select pts_hml.resumo_noite('2026-12-10 21:00Z','2026-12-10 21:00Z')$q$) = '22023'),
 ('N04','mais de 7 dias', lab.erro($q$select pts_hml.resumo_noite('2026-12-01','2026-12-09')$q$) = '22023'),
 ('N05','período futuro', lab.erro($q$select pts_hml.resumo_noite('2099-01-01','2099-01-02')$q$) = '22023'),
 ('N06','data infinita', lab.erro($q$select pts_hml.resumo_noite('-infinity','2026-12-09')$q$) = '22023')
) t(id, nome, ok);
-- permissões e natureza da função
select case when ok then 'OK    ' else 'FALHA ' end || id || '  ' || nome from (values
 ('S01','STABLE e SECURITY INVOKER', (select provolatile = 's' and not prosecdef from pg_proc where oid = 'pts_hml.resumo_noite(timestamptz,timestamptz,timestamptz)'::regprocedure)),
 ('S02','anon, authenticated, service_role e public não executam', not has_function_privilege('anon','pts_hml.resumo_noite(timestamptz,timestamptz,timestamptz)','execute') and not has_function_privilege('authenticated','pts_hml.resumo_noite(timestamptz,timestamptz,timestamptz)','execute') and not has_function_privilege('service_role','pts_hml.resumo_noite(timestamptz,timestamptz,timestamptz)','execute'))
) t(id, nome, ok);
-- fluxo REAL da Central (public.pts_central), sem linha semeada à mão: emitir → recebida → execucao → conclusao
do $$ declare q jsonb := jsonb_build_object('ordem_id','ORD-20261210-REALFLX1','classe','hml_baixo_risco','para','dev1-claude','tarefa','TSK-20261213-DEV102','tipo','informar',
    'texto','ordem fictícia','emissor','renato.couto','expira_em', now() + interval '5 hours'); r jsonb; f text; begin
  r := public.pts_central('emitir', jsonb_build_object('conferida', true, 'ord', q, 'assinatura', '{}'::jsonb, 'origem','painel','humano','renato.couto'));
  if r->>'status' <> '201' then raise exception 'emitir: %', r; end if;
  foreach f in array array['recebida','execucao','conclusao'] loop
    r := public.pts_central('fase', jsonb_build_object('emissor','dev1-claude','codigo','ORD-20261210-REALFLX1','fase',f,'detalhe','x'));
    if r->>'status' <> '201' then raise exception '%: %', f, r; end if;
  end loop; end $$;
select case when j#>>'{atividade_no_periodo,emitidas,ordens}' = '1' and j#>>'{atividade_no_periodo,recebidas,ordens}' = '1' and j#>>'{atividade_no_periodo,concluidas,itens,0,ordem}' = 'ORD-20261210-REALFLX1'
    and not j->'divergencias' @> '[{"ordem":"ORD-20261210-REALFLX1"}]' then 'OK    ' else 'FALHA ' end || 'R01  fluxo real pela pts_central, sem divergência'
  from pts_hml.resumo_noite(now() - interval '1 hour', now() + interval '1 hour', now() + interval '1 minute') j;

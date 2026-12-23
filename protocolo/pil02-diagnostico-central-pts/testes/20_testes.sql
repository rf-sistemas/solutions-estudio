-- Uma linha por teste: "OK|FALHA  id  descrição". O diagnóstico é lido em transação READ ONLY.
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
begin transaction read only;
select pts_hml.diagnostico_central_pts() as r \gset
select pts_hml.diagnostico_central_pts(now() - interval '90 days') as r90 \gset
select pts_hml.diagnostico_central_pts(null, 'TSK-20260101-SEMTRA') as r1 \gset
select pts_hml.diagnostico_central_pts(null, 'TSK-20260101-NADA00') as r0 \gset
commit;
create function lab.cods(j jsonb, c text) returns text language sql as $$ select coalesce(string_agg(replace(x->>'ordem','ORD-X-',''), ',' order by n), '') from jsonb_array_elements(j->'itens') with ordinality t(x, n) where x->>'codigo' = c $$;
create function lab.de(j jsonb, o text) returns text language sql as $$ select coalesce(string_agg(x->>'codigo', ',' order by x->>'codigo'), '') from jsonb_array_elements(j->'itens') x where x->>'ordem' = 'ORD-X-' || o $$;
create function lab.item(j jsonb, o text) returns jsonb language sql as $$ select x from jsonb_array_elements(j->'itens') x where x->>'ordem' = 'ORD-X-' || o limit 1 $$;
create function lab.erro(q text) returns text language plpgsql as $$ begin execute q; return 'sem erro'; exception when others then return sqlstate; end $$;
select case when ok then 'OK    ' else 'FALHA ' end || id || '  ' || nome from (values
 ('C01','coerência: entregue, informada, impedida com nota e em execução não geram item', lab.de(:'r','COER01') || lab.de(:'r','COER02') || lab.de(:'r','COER03') || lab.de(:'r','COER04') = ''),
 ('C02','conclusão sem transição: só as três esperadas mais a repetida', lab.cods(:'r','conclusao_sem_transicao') = 'SEMTRA,REPET1,MULTI2,MULTI3'),
 ('C03','é pendência administrativa e preserva ordem, tarefa, seq e commit', (select x->>'natureza' = 'pendencia_administrativa' and x->>'tarefa' = 'TSK-20260101-SEMTRA' and x#>>'{pts,estado}' = 'atribuida' and x#>>'{pts,seq}' = '2'
     and x#>>'{pts,seq_ultimo_estado}' = '1' and x#>>'{pts,seq_ultima_citacao}' = '2' and x#>>'{entrega,commit}' = repeat('b',40) from lab.item(:'r','SEMTRA') x)),
 ('C04','repetição: um item só, com o número de registros', lab.de(:'r','REPET1') = 'conclusao_sem_transicao' and lab.item(:'r','REPET1')#>>'{central,registros}' = '2'),
 ('C05','duas conclusões com commits diferentes: a verificar, e o commit mostrado é o da última', lab.item(:'r','REPDIF')#>>'{entrega,commit}' = repeat('e',40) and lab.de(:'r','REPDIF') = 'entregas_diferentes' and lab.item(:'r','REPDIF')->>'natureza' = 'a_verificar'),
 ('C06','sem evidência (nenhuma linha, duas linhas, commit de 39): a verificar, nunca administrativa', lab.cods(:'r','conclusao_sem_evidencia') = 'SEMEVI,DUASLN,CURTO1' and lab.de(:'r','SEMEVI') = 'conclusao_sem_evidencia'
     and lab.item(:'r','SEMEVI')->>'natureza' = 'a_verificar' and lab.item(:'r','SEMEVI')->'entrega' = 'null'::jsonb),
 ('C07','nota anterior à conclusão não vale como nota da conclusão', lab.cods(:'r','conclusao_sem_nota') = 'SEMNOT'),
 ('C08','impedimento que o PTS não conhece: trabalho real', lab.cods(:'r','impedimento_sem_nota') = 'IMPSEM' and lab.item(:'r','IMPSEM')->>'natureza' = 'trabalho_real'),
 ('C09','impedida com tarefa entregue depois: a verificar', lab.de(:'r','IMPADI') = 'impedida_com_pts_adiante'),
 ('C10','múltiplas: ordem mais nova valendo explica o estado, e é contada', lab.de(:'r','MULTI1') || lab.de(:'r','MULTI1-B') = '' and :'r'::jsonb->>'cobertas_por_ordem_mais_nova' = '1'),
 ('C11','múltiplas: mais nova vencida ou cancelada não esconde a pendência', lab.de(:'r','MULTI2') = 'conclusao_sem_transicao' and lab.de(:'r','MULTI3') = 'conclusao_sem_transicao'),
 ('C12','devolvida depois da conclusão: trabalho real, não falta de registro', lab.de(:'r','DEVOLV') = 'devolvida_sem_ordem_nova' and lab.item(:'r','DEVOLV')->>'natureza' = 'trabalho_real'),
 ('C13','PTS adiante da Central; ordem de correção posterior à entrega não conta', lab.cods(:'r','pts_adiante_da_central') = 'PTSADI' and lab.de(:'r','CORREC') = ''),
 ('C14','tarefa encerrada com ordem aberta', lab.cods(:'r','tarefa_encerrada_com_ordem_aberta') = 'ENCERR'),
 ('C15','ordem concluída sem tarefa', lab.de(:'r','SEMTAR') = 'ordem_sem_tarefa'),
 ('C16','controle nunca aparece', lab.de(:'r','CTRL01') = '' and pts_hml.diagnostico_central_pts(null, 'TSK-20260101-CTRL01')->>'ordens_lidas' = '0'),
 ('C17','período: 60 dias fica fora do padrão e entra com início pedido', lab.de(:'r','ANTIGA') = '' and lab.de(:'r90','ANTIGA') = 'conclusao_sem_nota,conclusao_sem_transicao'),
 ('C18','filtro por tarefa', :'r1'::jsonb->>'ordens_lidas' = '1' and jsonb_array_length(:'r1'::jsonb->'itens') = 1),
 ('C19','vazio: zeros e lista vazia, não nulos', :'r0'::jsonb->>'ordens_lidas' = '0' and :'r0'::jsonb->'itens' = '[]' and :'r0'::jsonb->'por_codigo' = '{}' and :'r0'::jsonb#>>'{por_natureza,trabalho_real}' = '0'),
 ('C20','contas fecham: coerentes + divergentes = lidas; naturezas = itens', (:'r'::jsonb->>'ordens_coerentes')::int + (:'r'::jsonb->>'ordens_divergentes')::int = (:'r'::jsonb->>'ordens_lidas')::int
     and (select sum(value::int) from jsonb_each_text(:'r'::jsonb->'por_natureza')) = jsonb_array_length(:'r'::jsonb->'itens') and jsonb_array_length(:'r'::jsonb->'itens') = 15),
 ('C21','trabalho real vem primeiro', :'r'::jsonb#>>'{itens,0,natureza}' = 'trabalho_real' and :'r'::jsonb#>>'{itens,14,natureza}' = 'pendencia_administrativa'),
 ('C22','nenhum texto livre sai (ordem, detalhe, nota, envelope)', :'r90' !~ 'SIGILOS'),
 ('C23','fase_id e fase_hash conferem com a linha gravada', (select count(*) = 13 and bool_and(a.hash = x#>>'{central,fase_hash}' and a.hash is not null and o.ordem_id = x->>'ordem') from jsonb_array_elements(:'r'::jsonb->'itens') x
     join pts_hml.ordem_atividade a on a.id = (x#>>'{central,fase_id}')::bigint join pts_hml.ordens o on o.id = a.ordem)),
 ('N01','início no futuro', lab.erro($q$select pts_hml.diagnostico_central_pts(now() + interval '1 day')$q$) = '22023'),
 ('N02','início infinito', lab.erro($q$select pts_hml.diagnostico_central_pts('-infinity')$q$) = '22023'),
 ('S01','STABLE e SECURITY INVOKER', (select provolatile = 's' and not prosecdef from pg_proc where oid = 'pts_hml.diagnostico_central_pts(timestamptz,text)'::regprocedure)),
 ('S02','anon, authenticated e service_role não executam', not exists (select 1 from unnest(array['anon','authenticated','service_role']) u where has_function_privilege(u, 'pts_hml.diagnostico_central_pts(timestamptz,text)', 'execute')))
) t(id, nome, ok);
-- fluxo REAL (pts_central e registrar_evento, nada semeado à mão): a divergência nasce, some quando o PTS registra os estados
create function lab.passo(e text, por text, d jsonb) returns void language plpgsql as $$ declare r jsonb; begin
  r := pts_hml.registrar_evento(e, 'TSK-20260101-REAL01', (select seq + 1 from pts_hml.tarefas where id = 'TSK-20260101-REAL01'), por, now(), d, null);
  if r->>'status' <> '201' then raise exception 'evento %: %', d, r; end if; end $$;
create function lab.real() returns text language sql as $$ select coalesce(string_agg(x->>'codigo', ',' order by x->>'codigo'), '') from jsonb_array_elements(pts_hml.diagnostico_central_pts(null, 'TSK-20260101-REAL01')->'itens') x $$;
select lab.passo('solutions-estudio', 'orquestrador', '{"tipo":"estado","estado":"atribuida"}') \g /dev/null
do $$ declare r jsonb; f text; begin
  r := public.pts_central('emitir', jsonb_build_object('conferida', true, 'assinatura', '{}'::jsonb, 'origem','painel','humano','renato.couto', 'ord', jsonb_build_object('ordem_id','ORD-20261223-REALFLX1',
    'classe','hml_baixo_risco','para','dev1-claude','tarefa','TSK-20260101-REAL01','tipo','executar','texto','ordem fictícia','emissor','renato.couto','expira_em', now() + interval '5 hours')));
  if r->>'status' <> '201' then raise exception 'emitir: %', r; end if;
  foreach f in array array['recebida','execucao','conclusao'] loop
    r := public.pts_central('fase', jsonb_build_object('emissor','dev1-claude','codigo','ORD-20261223-REALFLX1','fase',f,'detalhe', case f when 'conclusao' then lab.entrega('f') else 'x' end));
    if r->>'status' <> '201' then raise exception '%: %', f, r; end if; end loop; end $$;
select case when lab.real() = 'conclusao_sem_nota,conclusao_sem_transicao' then 'OK    ' else 'FALHA ' end || 'R01  fluxo real: concluída na Central, PTS atribuída e sem nota → ' || lab.real();
select lab.passo('dev1-claude', 'dev1-claude', '{"tipo":"nota","texto":"[D1 rotina] ORD-20261223-REALFLX1: feito"}') \g /dev/null
select case when lab.real() = 'conclusao_sem_transicao' then 'OK    ' else 'FALHA ' end || 'R02  nota gravada (é o que a rotina faz hoje): resta → ' || lab.real();
select lab.passo('dev1-claude', 'dev1-claude', '{"tipo":"estado","estado":"em_execucao"}'), lab.passo('dev1-claude', 'dev1-claude', '{"tipo":"estado","estado":"executada"}') \g /dev/null
select case when lab.real() = '' then 'OK    ' else 'FALHA ' end || 'R03  estados registrados: divergência fechada ' || lab.real();

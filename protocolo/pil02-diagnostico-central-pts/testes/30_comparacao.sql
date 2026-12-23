-- Comparação com o que já existe, nos MESMOS dados: resumo_noite (PIL-01, 41b6d6c) e o campo "divergencia" do despertar v0.3 (e085645).
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
select coalesce(string_agg(replace(x->>'ordem','ORD-X-',''), ',' order by x->>'ordem'), '') as resumo from jsonb_array_elements(pts_hml.resumo_noite(now() - interval '1 day', now())->'divergencias') x \gset
select prova_eventos_dev('recuperar', '{}') \g /dev/null
select coalesce(string_agg(distinct replace(e#>>'{ordem,codigo}','ORD-X-',''), ','), '') as v03 from (select prova_eventos_dev('evento', jsonb_build_object('atividade', f.atividade)) e from prova_eventos.dev_fila f) z where e->>'divergencia' is not null \gset
select string_agg(distinct replace(x->>'ordem','ORD-X-',''), ',') as diag from jsonb_array_elements(pts_hml.diagnostico_central_pts()->'itens') x \gset
select '      resumo_noite.divergencias: ' || :'resumo';
select '      v0.3 evento.divergencia:   ' || :'v03';
select '      diagnostico_central_pts:   ' || :'diag';
select case when ok then 'OK    ' else 'FALHA ' end || id || '  ' || nome from (values
 ('K01','resumo_noite só vê registro × fases (DIVREG), que este módulo não repete', :'resumo' = 'DIVREG' and not 'DIVREG' = any (string_to_array(:'diag', ','))),
 ('K02','toda conclusão sem transição daqui também é divergência na v0.3', string_to_array('MULTI2,MULTI3,REPET1,SEMTRA', ',') <@ string_to_array(:'v03', ',')),
 ('K03','a v0.3 não vê impedimento, PTS adiante, tarefa encerrada nem falta de nota em tarefa que andou', not string_to_array(:'v03', ',') && array['IMPSEM','IMPADI','PTSADI','ENCERR','REPDIF']),
 ('K04','a v0.3 acusa ordem "informar" concluída (COER02), que não move estado: aqui é coerente', 'COER02' = any (string_to_array(:'v03', ',')) and not 'COER02' = any (string_to_array(:'diag', ',')))
) t(id, nome, ok);

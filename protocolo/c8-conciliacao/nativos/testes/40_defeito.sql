-- Os três achados do parecer 0JJB9LPR, o mesmo roteiro no corpo de cb90884 e no novo. Cada linha sai "achado=resultado".
\set ON_ERROR_STOP 0
\pset format unaligned
\pset tuples_only on
select lab.vivo(), lab.focar('NATIVO', 'a') \g /dev/null
select lab.gr('NATIVO') \g /dev/null
delete from pts_hml.config where chave = 'c8_focal';
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b'), lab.so('NATIVO'), lab.nativos(r => 'rf-sistemas/outro') \g /dev/null
select 'repos=' || (pts_hml.c8_nativos_passo()->>'status') || ':' || lab.est('NATIVO'); rollback;
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b'), lab.so('NATIVO'), lab.nativos(d => '2099-01-01T00:00:00Z') \g /dev/null
select 'desde=' || (pts_hml.c8_nativos_passo()->>'status') || ':' || lab.est('NATIVO'); rollback;
begin; select lab.so('SIMULT', 'GERALX'), lab.nativos(), lab.quebra('foco', 'GERALX') \g /dev/null
\set passo ERRO
select pts_hml.c8_nativos_passo()->>'status' as passo \gset
rollback;
select 'erro=' || :'passo';
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b'), lab.msg('NATIVO', 2, 'pare tudo', 'veto', now() - interval '1 minute', now() + interval '1 minute') \g /dev/null
select 'veto=' || lab.sit('NATIVO'); rollback;

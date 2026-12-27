-- Os dois achados do D3, o mesmo roteiro no corpo instalado e no novo. Erro de gravação não para o roteiro.
\pset format unaligned
\pset tuples_only on
\set ON_ERROR_STOP 0
select lab.vivo(), lab.focar2('DUPLAA', 'a'), lab.focar('NATIVO', 'a'), lab.focar('SIMULT', 'a') \g /dev/null
select lab.gr('DUPLAA') \g /dev/null
select 'achado1=' || :'SQLSTATE' || '/' || lab.est('DUPLAA');
select lab.gr('NATIVO'), lab.gr('SIMULT') \g /dev/null
select lab.concluiu('NATIVO', 'CX', 'auditar', lab.parecer('NATIVO', 'CX', 'APROVADO', 'a')), lab.ordem('SIMULT', 'DX') \g /dev/null
begin; set local session_replication_role = replica; update pts_hml.ordens set expira_em = now() - interval '1 minute' where ordem_id = lab.cod('SIMULT', 'DX'); commit;
select lab.voltas(4) \g /dev/null
select 'reaprovada=' || lab.sofreu('NATIVO') || ' vencida=' || lab.sofreu('SIMULT');

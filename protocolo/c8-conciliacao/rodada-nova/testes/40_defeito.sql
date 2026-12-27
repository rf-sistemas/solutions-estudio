-- O impedimento residual do parecer LD50NJTT, o mesmo roteiro no corpo instalado e no novo. O PTS não é tocado por ninguém no caminho.
\pset format unaligned
\pset tuples_only on
select lab.vivo(), lab.focar('NATIVO', 'a'), lab.focar('SIMULT', 'a') \g /dev/null
select lab.gr('NATIVO'), lab.gr('SIMULT') \g /dev/null
delete from pts_hml.config where chave = 'c8_focal';
select lab.nova('NATIVO', 'CX', 'b') \g /dev/null
select lab.voltas(2) \g /dev/null
select lab.aprova('NATIVO', 'DX', 'b') \g /dev/null
select lab.voltas(2) \g /dev/null
select lab.concluiu('SIMULT', 'CX', 'auditar', lab.parecer('SIMULT', 'CX', 'CORRIGIR', 'a')) \g /dev/null
select lab.voltas(2) \g /dev/null
select lab.nova('SIMULT', 'DX', 'b') \g /dev/null
select lab.voltas(2) \g /dev/null
select lab.aprova('SIMULT', 'EX', 'b') \g /dev/null
select lab.voltas(2) \g /dev/null
select 'nova=' || lab.disp('NATIVO') || ':' || lab.sofreu('NATIVO') || ' corrigida=' || lab.disp('SIMULT') || ':' || lab.sofreu('SIMULT') || ' ' || lab.est('NATIVO') || ' ' || lab.est('SIMULT');

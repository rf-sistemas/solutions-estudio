-- Tarefas NÃO nativas, com motor e vigia reais: o mesmo roteiro roda sem e com o delta, e o retrato tem de sair igual.
\pset format unaligned
\pset tuples_only on
select lab.ligar(), lab.gr('GERALX')->>'status', lab.gr('PIL02X')->>'status' \g /dev/null
select lab.vivo(), lab.tarefa('COMUM1'), lab.tarefa('COMUM2'), lab.tarefa('COMUM3') \g /dev/null
select lab.entregou('COMUM1'), lab.entregou('COMUM2') \g /dev/null
select lab.voltas(1) \g /dev/null
select lab.ev('COMUM2', 'revisor-auto', 'revisor-auto', '{"tipo":"teste","testes":{"resultado":"reprovado"}}') \g /dev/null
select lab.voltas(4) \g /dev/null
select lab.sofreu('COMUM1'), lab.sofreu('COMUM2'), lab.sofreu('GERALX'), lab.sofreu('PIL02X');
select lab.retrato();

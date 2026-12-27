-- O defeito da ordem: revisor desligado na gravação e ligado depois; e revisor já ligado na gravação.
\pset format unaligned
\pset tuples_only on
select lab.focar('NATIVO', 'a'), lab.focar('REVISO', 'a') \g /dev/null
select 'desligado=' || (lab.gr('NATIVO')->>'status');
select lab.vivo() \g /dev/null
select 'ligado=' || (lab.gr('REVISO')->>'status');
select lab.voltas(4) \g /dev/null
select 'nativo=' || lab.sofreu('NATIVO') || ' reviso=' || lab.sofreu('REVISO');

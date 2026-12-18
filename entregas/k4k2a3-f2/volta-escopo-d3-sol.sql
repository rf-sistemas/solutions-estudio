-- K4K2A3 · I7: volta de proposta-escopo-d3-sol.sql. Tira só o 'sol' do d3-hml; nada mais muda. Idempotente.
begin;
update pts_hml.emissores set projetos = array_remove(projetos, 'sol') where id = 'd3-hml' and 'sol' = any(projetos);
commit;

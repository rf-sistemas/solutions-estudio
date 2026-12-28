-- PORTAS/1 · fecha a PORTA 4 na hora: nenhuma tarefa nova no mr. Os emissores só perdem o mr se não houver tarefa viva aberta pela missão (senão a entrega em curso ficaria sem registro);
-- nesse caso o aviso diz quais, e este arquivo é rodado de novo quando elas terminarem.
update pts_hml.config set valor = valor - 'mr' where chave = 'projetos_hml';
update pts_hml.config set valor = valor - 'projetos' where chave = 'd4_portas';
do $p$ declare v text; begin
  select string_agg(id, ', ' order by id) into v from pts_hml.tarefas where projeto = 'mr' and executor in ('dev1-claude', 'desenvolvedor-3') and estado not in ('publicada', 'rejeitada', 'cancelada');
  if v is null then update pts_hml.emissores set projetos = array_remove(projetos, 'mr') where id in ('solutions-estudio', 'dev1-claude', 'd3-hml');
  else raise warning 'emissores mantêm o mr até terminar: %', v; end if;
end $p$;

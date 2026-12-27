-- D2 · DESLIGAR na hora. Pode ser repetido. Não apaga trilha nem ordem; pedido do D2 já feito fica parado e visível. Nada muda para o D1.
begin;
do $d$ begin
  if to_regprocedure('joana_memoria._d2_ligado()') is not null then update joana_memoria.config set valor = 'false', em = now() where chave = 'd2_executor'; end if;
  update pts_hml.config set valor = jsonb_set(valor, '{desenvolvedor-2}', (valor->'desenvolvedor-2') - 'obs' || '{"bloqueado": true, "motivo": "D2/Maestro bloqueado até decisão do Renato"}') where chave = 'central_politica';
  update pts_hml.emissores set ativo = false where id = 'd2-hml';
  update pts_hml.agentes set emissor = 'ia-propria' where id = 'desenvolvedor-2';
  update pts_hml.emissores set agentes = agentes || 'desenvolvedor-2'::text where id = 'ia-propria' and not 'desenvolvedor-2' = any (agentes);
end $d$;
commit;
select id, ativo from pts_hml.emissores where id = 'd2-hml';

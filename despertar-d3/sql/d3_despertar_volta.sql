-- VOLTA: rebloqueia o D3 com a política de antes e só então retira a guarda, na mesma transação. Recusa com janela aberta que liste o D3.
-- Histórico (ordens, fases, acionamentos, pareceres) não é tocado. Depois dela vale o Modo M (Run now).
begin;
do $$ declare c jsonb := pts_hml.cfg('d3_despertar'); begin
  if c is null then raise exception 'PARAR: não está instalado'; end if;
  if exists (select 1 from pts_hml.janelas where encerrada_em is null and agentes ? 'desenvolvedor-3') then raise exception 'PARAR: há janela aberta com o D3; encerre antes'; end if;
  if c ? 'politica_anterior' then
    update pts_hml.config set valor = jsonb_set(valor, '{desenvolvedor-3}', c->'politica_anterior') where chave = 'central_politica'; end if;
  if (pts_hml._central_politica('desenvolvedor-3')->>'bloqueado')::boolean is distinct from true then raise exception 'PARAR: o D3 tem de ficar bloqueado antes de retirar a guarda'; end if;
end $$;
drop trigger d3_despertar_guarda on pts_hml.acionamentos_central;
drop function pts_hml._d3_despertar_guarda();
drop function pts_hml._d3_despertar_recusa(bigint);
delete from pts_hml.config where chave = 'd3_despertar';
commit;

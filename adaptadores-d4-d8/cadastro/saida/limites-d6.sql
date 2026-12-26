-- GERADO por adaptadores-d4-d8/cadastro/gerar.mjs a partir do Registro b53edd6. PROPOSTA, NÃO APLICADA. Não editar à mão.
-- Muda SÓ os limites e o horário do D6, depois de cadastrado. Não liga nem desliga nada. Para voltar: gerar de novo com os números anteriores.
begin;
do $$ begin
  if not exists (select 1 from pts_hml.d4_ac_perfis where agente = 'desenvolvedor-6') then raise exception 'PARAR: falta cadastro.sql'; end if;
  if exists (select 1 from pts_hml.janelas where encerrada_em is null and agentes ? 'desenvolvedor-6') then raise exception 'PARAR: há janela aberta com o D6; o teto assinado seria outro. Encerre antes'; end if;
end $$;
update pts_hml.config set valor = jsonb_set(valor, '{desenvolvedor-6}', (valor->'desenvolvedor-6') || '{"teto_24h": 6, "max_janela": 4}'::jsonb) where chave = 'central_politica' and valor ? 'desenvolvedor-6';
update pts_hml.canais set limite_dia = 6 where agente = 'desenvolvedor-6';
update pts_hml.d4_ac_perfis set dias = '{1,2,3,4,5,6,7}', hora_ini = '00:00', hora_fim = '24:00', atualizado_em = now() where agente = 'desenvolvedor-6';
commit;

-- GERADO por adaptadores-d4-d8/cadastro/gerar.mjs a partir do Registro b53edd6. PROPOSTA, NÃO APLICADA. Não editar à mão.
-- Liga SÓ o D6. O canal continua desligado: quem o liga é a JANELA/2 assinada pelo Renato.
begin;
do $$ begin
  if not exists (select 1 from pts_hml.emissores where id = 'desenvolvedor-6' and token_sha256 is not null) then raise exception 'PARAR: D6 ainda não tem credencial cadastrada'; end if;
  if not exists (select 1 from pts_hml.d4_ac_perfis where agente = 'desenvolvedor-6') then raise exception 'PARAR: falta cadastro.sql'; end if;
end $$;
update pts_hml.emissores set ativo = true where id = 'desenvolvedor-6';
update pts_hml.config set valor = valor || $d7${"desenvolvedor-6":{"teto_24h":6,"max_janela":4,"custo_brl_acionamento":0,"orcamento_brl_24h":0,"bloqueado":false}}$d7$::jsonb where chave = 'central_politica';
update pts_hml.d4_ac_perfis set ativo = true, atualizado_em = now() where agente = 'desenvolvedor-6';
commit;

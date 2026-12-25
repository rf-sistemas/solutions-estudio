-- GERADO por adaptadores-d4-d8/cadastro/gerar.mjs a partir do Registro b53edd6. PROPOSTA, NÃO APLICADA. Não editar à mão.
-- Desliga SÓ o D7, na hora: nada novo é acionado nem recebido, e a sessão em curso perde o acesso (o emissor é desligado).
-- Ordem em curso volta à fila depois de 30 min sem sinal e espera; se vencer, vira impedimento. Para deixar a sessão terminar, use a op "pausar".
begin;
update pts_hml.d4_ac_perfis set ativo = false, atualizado_em = now() where agente = 'desenvolvedor-7';
update pts_hml.config set valor = valor || $d7${"desenvolvedor-7":{"teto_24h":6,"max_janela":4,"custo_brl_acionamento":0,"orcamento_brl_24h":0,"bloqueado":true,"motivo":"cadastrado e desligado: espera a ativação do Renato"}}$d7$::jsonb where chave = 'central_politica';
update pts_hml.canais set ativo = false where agente = 'desenvolvedor-7';
update pts_hml.emissores set ativo = false where id = 'desenvolvedor-7';
commit;

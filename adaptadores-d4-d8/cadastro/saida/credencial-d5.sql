-- GERADO por adaptadores-d4-d8/cadastro/gerar.mjs a partir do Registro b53edd6. PROPOSTA, NÃO APLICADA. Não editar à mão.
-- Só o RESUMO do token entra no banco; o token e a chave de selo ficam nos segredos do GitHub e da função (PTS_HMAC_DEV5).
-- Trocar TOKEN_SHA256 pelo valor da parte pública que o Renato mandar (credencial.html). O emissor continua desligado.
begin;
do $$ begin if 'TOKEN_SHA256' !~ '^[0-9a-f]{64}$' then raise exception 'PARAR: falta o resumo do token do D5'; end if; end $$;
update pts_hml.emissores set token_sha256 = 'TOKEN_SHA256' where id = 'desenvolvedor-5' and not ativo;
insert into pts_hml.chaves (emissor, chave_id, vault_nome, origem, env_nome) values ('desenvolvedor-5', 'k1', 'sem-cofre-d5', 'env', 'PTS_HMAC_DEV5')
  on conflict (emissor, chave_id) do update set origem = excluded.origem, env_nome = excluded.env_nome;
commit;

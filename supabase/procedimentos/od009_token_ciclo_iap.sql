-- HISTÓRICO · NÃO FAZ PARTE DA ORDEM.txt · executado UMA vez no banco da IAP (ia-propria-hml, yxjpddcuctznrvhzufld), OD 009.
-- Objetivo: cadastrar 'iap_token_ciclo' no Vault da IAP (seção C de scripts/gerar-credenciais.mjs) sem expor valor algum.
-- O token do ciclo é um JWT HS256 assinado com IA_JWT_SEGREDO. Esse segredo foi gerado dentro do banco do Estúdio e enviado
-- direto à API de segredos (ninguém o conhece), então o procedimento GERA UM NOVO (rotação) dentro do banco da IAP:
--   1. lê do Vault da IAP o token pessoal temporário 'sb_pat_ciclo' (escopo: só ia-propria-hml, só "Edge function secrets", 24 h),
--      cadastrado pelo Renato no painel;
--   2. gera J (48 bytes aleatórios, base64url) e o JWT do ciclo com as MESMAS claims do script do D2
--      (iss/aud ia-propria, sub cron-iap, tipo agente, nível registrar, escopo orquestrador:ciclo, validade 1 ano);
--   3. grava IA_JWT_SEGREDO=J nos segredos das funções da IAP (API do Supabase, HTTPS);
--   4. grava o JWT no Vault da IAP como 'iap_token_ciclo'.
-- J e o JWT só existem em variáveis desta transação, no pedido HTTP à API e no Vault. Depois: revogar o token pessoal
-- (comprovar 401) e apagar 'sb_pat_ciclo' do Vault. Não cria função nem tabela.
do $$
declare
  pat text; j text; h text; p text; t text; agora bigint := extract(epoch from now())::bigint;
begin
  select decrypted_secret into pat from vault.decrypted_secrets where name = 'sb_pat_ciclo';
  if pat is null then raise exception 'sb_pat_ciclo ausente no Vault'; end if;
  if exists (select 1 from vault.secrets where name = 'iap_token_ciclo') then raise exception 'iap_token_ciclo já existe'; end if;
  j := translate(encode(extensions.gen_random_bytes(48), 'base64'), E'+/=\n', '-_');
  h := translate(encode(convert_to('{"alg":"HS256","typ":"JWT"}', 'UTF8'), 'base64'), E'+/=\n', '-_');
  p := translate(encode(convert_to(json_build_object('iss','ia-propria','aud','ia-propria','sub','cron-iap','tipo','agente','nivel','registrar',
         'escopo', json_build_array('orquestrador:ciclo'), 'iat', agora, 'exp', agora + 365*24*3600)::text, 'UTF8'), 'base64'), E'+/=\n', '-_');
  t := h || '.' || p || '.' || translate(encode(extensions.hmac(convert_to(h || '.' || p, 'UTF8'), convert_to(j, 'UTF8'), 'sha256'), 'base64'), E'+/=\n', '-_');
  perform net.http_post(
    url := 'https://api.supabase.com/v1/projects/yxjpddcuctznrvhzufld/secrets',
    headers := jsonb_build_object('Authorization', 'Bearer ' || pat, 'Content-Type', 'application/json'),
    body := jsonb_build_array(jsonb_build_object('name', 'IA_JWT_SEGREDO', 'value', j)),
    timeout_milliseconds := 30000);
  perform vault.create_secret(t, 'iap_token_ciclo', 'Token do ciclo da IAP (escopo orquestrador:ciclo, 1 ano), gerado no banco na OD 009');
end $$;

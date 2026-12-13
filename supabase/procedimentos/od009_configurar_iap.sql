-- HISTÓRICO · NÃO FAZ PARTE DA ORDEM.txt · aplicado em 12/12/2026 (migrações od009_configurar_iap_procedimento e
-- od009_configurar_iap_menor_privilegio), executado uma vez às 00:12 UTC e REMOVIDO (od009_remover_procedimento_temporario.sql).
-- OD 009 · configuração das credenciais da IAP SEM passar valores por pessoa, chat, log ou repositório (Desenvolvedor 1).
-- Uso único, executado no banco do Estúdio (solutions-estudio). Pré-requisito: o Renato cadastra no Vault deste projeto,
-- pelo painel, um token de acesso pessoal do Supabase COM ESCOPO (só os projetos ia-propria-hml e solutions-estudio, só a
-- permissão 'Edge function secrets: Read and write', validade mínima), com o nome 'sb_pat_od009'.
-- O que faz (tudo dentro do banco; os valores ficam em variáveis e só saem para a API do Supabase, por HTTPS):
--   1. gera o token da IAP (T), a chave HMAC k1 da IAP (K) e o segredo JWT interno (J);
--   2. grava nos segredos das funções do projeto da IAP (ia-propria-hml): ESTUDIO_PTS_URL, ESTUDIO_TOKEN_SERVICO=T, IA_SELO_CHAVE_ID,
--      IA_SELO_SEGREDO=K, IA_JWT_SEGREDO=J, IA_CHAVES_SELO (chave de selo do Estúdio, lida do Vault), IA_ORQ_PROJETOS=teste,
--      IA_TETO_USD_DIA=0.50 — SEM IA_PRECOS e SEM chave de provedor (nada pago é ligado);
--   3. grava no segredo da função pts-hml do Estúdio: PTS_HMAC_IA_PROPRIA=K (custódia fora do banco, chaves.origem = env);
--   5. no registro: só o SHA-256 de T no emissor ia-propria (reativado) e a chave k1 com origem env.
-- Não ativa o agente ia-propria (passo separado, depois da conferência). Ao final o token pessoal deve ser apagado do Vault
-- (pts_hml.od009_apagar_pat) e revogado pelo Renato no painel.
create or replace function pts_hml.od009_configurar_iap() returns jsonb language plpgsql security definer
set search_path = pts_hml, extensions, pg_catalog as $$
declare
  iap constant text := 'yxjpddcuctznrvhzufld';
  est constant text := 'lxotkjkthjviuectamtl';
  pat text; e_key text; t_tok text; k text; j text; r1 bigint; r2 bigint; cab jsonb;
begin
  select decrypted_secret into pat from vault.decrypted_secrets where name = 'sb_pat_od009';
  if pat is null then return jsonb_build_object('ok', false, 'erro', 'token temporário sb_pat_od009 não está no Vault'); end if;
  select s.decrypted_secret into e_key from pts_hml.chaves c join vault.decrypted_secrets s on s.name = c.vault_nome
   where c.emissor = 'solutions-estudio' and c.chave_id = 'k1' and c.ativa;
  if e_key is null then return jsonb_build_object('ok', false, 'erro', 'chave de selo do Estúdio ausente'); end if;
  t_tok := 'iap_' || rtrim(translate(encode(gen_random_bytes(32),'base64'), E'+/\n', '-_'), '=');
  k := encode(gen_random_bytes(32), 'hex');
  j := rtrim(translate(encode(gen_random_bytes(48),'base64'), E'+/\n', '-_'), '=');
  cab := jsonb_build_object('Authorization', 'Bearer ' || pat, 'Content-Type', 'application/json');
  -- 2) segredos das funções da IAP
  r1 := net.http_post(url := 'https://api.supabase.com/v1/projects/' || iap || '/secrets', headers := cab, timeout_milliseconds := 20000,
    body := jsonb_build_array(
      jsonb_build_object('name','ESTUDIO_PTS_URL','value','https://' || est || '.supabase.co/functions/v1/pts-hml'),
      jsonb_build_object('name','ESTUDIO_TOKEN_SERVICO','value', t_tok),
      jsonb_build_object('name','IA_SELO_CHAVE_ID','value','k1'),
      jsonb_build_object('name','IA_SELO_SEGREDO','value', k),
      jsonb_build_object('name','IA_JWT_SEGREDO','value', j),
      jsonb_build_object('name','IA_CHAVES_SELO','value', jsonb_build_object('solutions-estudio', jsonb_build_object('k1', e_key))::text),
      jsonb_build_object('name','IA_ORQ_PROJETOS','value','teste'),
      jsonb_build_object('name','IA_TETO_USD_DIA','value','0.50')));
  -- 3) segredo da função pts-hml do Estúdio (a chave da IAP fica fora do banco do Estúdio)
  r2 := net.http_post(url := 'https://api.supabase.com/v1/projects/' || est || '/secrets', headers := cab, timeout_milliseconds := 20000,
    body := jsonb_build_array(jsonb_build_object('name','PTS_HMAC_IA_PROPRIA','value', k)));
  -- 4) (retirado a pedido do Renato: o token temporário só tem a permissão de segredos das funções; o ciclo agendado da IAP,
  --    que é a rede de segurança do webhook, fica para o D2/Renato no computador — supabase/agendamento/ciclo-orquestrador.sql)
  -- 5) registro: só a impressão do token e a chave com origem env
  update pts_hml.emissores set token_sha256 = encode(digest(t_tok,'sha256'),'hex'), ativo = true,
         nome = 'IA própria Solutions (Desenvolvedor 2) · credencial nova da OD 009 (gerada no banco, sem passar por pessoa)'
   where id = 'ia-propria';
  insert into pts_hml.chaves (emissor, chave_id, origem, env_nome, vault_nome, ativa) values ('ia-propria','k1','env','PTS_HMAC_IA_PROPRIA', null, true)
    on conflict (emissor, chave_id) do update set origem = 'env', env_nome = 'PTS_HMAC_IA_PROPRIA', vault_nome = null, ativa = true;
  t_tok := null; k := null; j := null; pat := null; e_key := null;
  return jsonb_build_object('ok', true, 'pedidos', jsonb_build_array(r1, r2));
end $$;
-- apaga o token temporário do Vault (o Renato também o revoga no painel)
create or replace function pts_hml.od009_apagar_pat() returns jsonb language sql security definer set search_path = pts_hml, pg_catalog as $$
  with d as (delete from vault.secrets where name = 'sb_pat_od009' returning 1) select jsonb_build_object('apagados', count(*)) from d $$;
revoke all on function pts_hml.od009_configurar_iap() from public, anon, authenticated, service_role;
revoke all on function pts_hml.od009_apagar_pat() from public, anon, authenticated, service_role;
-- conferência do escopo do token (sem expor valores): GET dos NOMES de segredos de um projeto. Esperado: projeto de
-- homologação → 200; produção ou qualquer outro projeto → 401/403; depois de revogado → 401.
create or replace function pts_hml.od009_conferir_pat(p_ref text) returns bigint language plpgsql security definer
set search_path = pts_hml, extensions, pg_catalog as $$
declare pat text;
begin
  select decrypted_secret into pat from vault.decrypted_secrets where name = 'sb_pat_od009';
  if pat is null then return null; end if;
  return net.http_get(url := 'https://api.supabase.com/v1/projects/' || p_ref || '/secrets',
    headers := jsonb_build_object('Authorization', 'Bearer ' || pat), timeout_milliseconds := 20000);
end $$;
revoke all on function pts_hml.od009_conferir_pat(text) from public, anon, authenticated, service_role;

-- OAUTH-1 · conferência SÓ DE LEITURA (sem token, sem segredo): estado das conexões do ChatGPT por conta. Rodar antes e depois da correção.
select u.email,
  (select count(*) from auth.oauth_consents k where k.user_id = u.id and k.revoked_at is null) consentimentos_ativos,
  (select count(*) from auth.sessions s where s.user_id = u.id and s.oauth_client_id is not null) sessoes_chatgpt,
  (select max(s.refreshed_at)::timestamp(0) from auth.sessions s where s.user_id = u.id and s.oauth_client_id is not null) ultima_renovacao,
  (select count(*) from auth.sessions s where s.user_id = u.id and s.oauth_client_id is null) sessoes_navegador,
  (select min(s.created_at)::timestamp(0) from auth.sessions s where s.user_id = u.id) sessao_mais_antiga,
  case when (select count(*) from auth.oauth_consents k where k.user_id = u.id and k.revoked_at is null) > 0
        and (select count(*) from auth.sessions s where s.user_id = u.id and s.oauth_client_id is not null) = 0
       then 'QUEBRADA: consentimento sem sessão (o ChatGPT recebe refresh_token_not_found) — reconectar esta conta no ChatGPT' else 'ok' end situacao
from auth.users u where exists (select 1 from auth.oauth_consents k where k.user_id = u.id) order by 1;
-- ferramentas novas já usadas pelo conector (prova de que a lista foi atualizada)
select ferramenta, count(*) chamadas, max(quando)::timestamp(0) ultima from public.mcp_log
 where ferramenta in ('central_janela','central_fila','central_retomaveis','ordem_retomar_pendente','central_avisos','estudio_caixa','estudio_pedido','estudio_responder','estudio_encaminhar','estudio_anexo')
 group by 1 order by 1;

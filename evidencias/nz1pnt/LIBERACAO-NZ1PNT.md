# NZ1PNT — diagnóstico do acesso do Renato e liberação da recuperação (17/12/2026, 19:2x Bahia)

Só leitura: logs do Auth e campos de situação de `auth.users` (sem hash de senha nem token). Nada foi alterado.

## 1. Diagnóstico
| Item | Resultado |
|---|---|
| Conta `renato.couto@rflogistica.com.br` | ativa, e-mail confirmado, sem bloqueio (`banned_until` vazio), sem MFA, não é SSO, `primeiro_acesso=false` |
| Último login | **13:21 (Bahia), com sucesso**, senha, pelo site `rf-sistemas.github.io` |
| Tentativas de login depois disso | **nenhuma chegou ao Auth** (nenhum `/token` aceito ou recusado após 13:21) |
| Recuperação 13:02 | `/recover` 200 → `mail.send` de `noreply@mail.app.supabase.io` para o Renato (envio padrão do Supabase) |
| Recuperação 13:03 | 400 `email_address_invalid`. É a validação do próprio Supabase (formato, MX ou lista de bloqueio), não a caixa. O MX do domínio agora responde (`smtp.google.com`, prioridade 1) |
| SMTP | **não há SMTP próprio**: é o envio padrão do Supabase, best-effort, com poucos e-mails por hora e só para membros da organização. Pode cair em Spam ou na quarentena do Workspace |
| Site no ar (main 1567e41) | **não tem "Esqueci minha senha" nem página de redefinição**. Um link de recuperação aberto hoje não teria onde trocar a senha |

**Conclusão:**
- O Auth não está recusando o Renato. A senha que funcionou às 13:21 não mudou.
- A recuperação por e-mail não fecha hoje por dois motivos: o envio padrão não é confiável e o site no ar não tem a página de redefinição.

## 2. Para entrar agora (sem despesa, sem nova credencial, sem ampliar permissão)
1. Entrar no Solutions com o usuário `renato.couto` e a senha usada às 13:21. Abrir uma aba anônima para descartar sessão vencida em cache.
2. Se não lembrar, há duas saídas no painel do Supabase, que só o Renato executa:
   - **2a.** Authentication → Users → renato.couto → **Send password recovery**.
     - Procurar o e-mail de `noreply@mail.app.supabase.io` em Spam, em "Todos os e-mails" e na quarentena do admin do Workspace.
     - **Atenção:** esse link vai no formato antigo (token na URL). O site no ar não o trata, e a red 2 recusa de propósito. Só serve depois da publicação, e pedindo pelo "Esqueci minha senha" da própria tela (PKCE).
   - **2b. Imediata, sem e-mail:** no SQL Editor do painel, o próprio Renato define uma **senha temporária** e liga a troca obrigatória no próximo login:
     ```sql
     update auth.users
        set encrypted_password = crypt('<SENHA TEMPORÁRIA>', gen_salt('bf')),
            raw_user_meta_data = coalesce(raw_user_meta_data,'{}'::jsonb) || '{"primeiro_acesso": true}'
      where email = 'renato.couto@rflogistica.com.br';
     ```
     - É mudança da credencial dele, por ele mesmo. O D1 não executa.
     - O histórico do SQL Editor guarda o texto da consulta: usar senha temporária e trocar logo no primeiro login, pela tela de primeiro acesso que já existe.
     - Não colar a senha no chat.

## 3. Liberação definitiva (condicionada ao parecer final do D3)
O pacote está pronto no ramo `entrega/nz1pnt-senha`:
- 2175ea5 (código), mais 6467939 (registro da aprovação);
- contém o main atual (1567e41), sem conflito;
- imagens aprovadas pelo Renato às 19:03.

Ajustes, todos sem despesa e sem credencial nova:
1. **Publicar** `conta.js`, `redefinir.html`, `index.html` (SOL v7) e `homologacao.html` (hml 7). Merge ou publicação só com o parecer do D3 e o "pode publicar" do Renato.
2. **Painel → Authentication → URL Configuration → Redirect URLs:** adicionar `https://rf-sistemas.github.io/solutions-estudio/redefinir.html`. É configuração, não credencial.
3. **Painel → Authentication → Emails → Reset password:** confirmar que o modelo usa `{{ .ConfirmationURL }}` (o padrão já usa).
4. **Workspace (Vitor):** liberar o remetente `noreply@mail.app.supabase.io` na lista de permitidos do Gmail. Evita Spam e quarentena e não amplia permissão de ninguém.
5. **Proteção contra senha vazada e mínimo de 12** (S-7): só ajustes do painel, sem custo no plano Pro.

**Fica de fora, porque exige credencial nova:** SMTP próprio pelo Google Workspace (senha de app). Enquanto isso, vale o envio padrão, best-effort, com a redefinição 2b como contingência.

## 4. Conferência após publicar
- "Esqueci minha senha" com `renato.couto` → nos logs, `/recover` 200 e `mail.send`.
- Abrir o link no **mesmo navegador** → red 2 mostra a conta → nova senha → "Senha alterada".
- Login com a senha nova.
- Volta: republicar os quatro arquivos do main 1567e41. Não há banco a desfazer.

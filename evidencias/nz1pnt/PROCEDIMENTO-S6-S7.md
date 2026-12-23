# NZ1PNT — S-6 (e-mail de recuperação) e S-7 (regras do servidor): solução preparada, sem despesa

**Nada aqui foi aplicado.** O Auth real não foi tocado. Cada passo é uma configuração no painel do Supabase, que o Renato faz ou autoriza por escrito.

## Leituras feitas agora (somente leitura, 17/12/2026)
- Projeto `lxotkjkthjviuectamtl` (solutions-estudio): ACTIVE_HEALTHY. A organização "RF Logistica" está no **plano Pro**.
- Assessor de segurança: **`auth_leaked_password_protection` — Leaked Password Protection Disabled** (WARN). Detalhes: https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection
- Logs do Auth (diagnóstico anterior):
  - 16:02 — `/recover` 200, e-mail saiu de `noreply@mail.app.supabase.io` para `renato.couto@rflogistica.com.br`;
  - 16:03 — 400 `email_address_invalid`;
  - 16:21 — login 200.

## S-7 — regras do servidor (o navegador não é trava; o servidor é)
No painel: Authentication → Providers → Email → Password security.
1. **Minimum password length = 12**, igual à tela. A tela já exige 12; o servidor passa a recusar menos que isso mesmo por fora da tela.
2. **Password requirements = "Lowercase, uppercase letters and digits"** (ou "letters and digits"). Ficar com a regra que a tela pede, para a mensagem não divergir; a tela traduz `weak_password` com os motivos.
3. **Leaked password protection = ligado.** Recusa senha que aparece no HaveIBeenPwned. No plano Pro já contratado, não há cobrança adicional. A tela já mostra "O servidor recusou a senha por ser fraca (…)".
4. **Secure password change = ligado.** Exige reautenticação recente para trocar a senha. A tela já reautentica antes do `PUT /user`; a mensagem `reauthentication_needed` está tratada.

Conferência depois: o assessor sem o aviso `auth_leaked_password_protection`, e uma troca com 11 caracteres por fora da tela recusada com 422 `weak_password`.
Volta: desligar os mesmos campos no painel. Não há dado a migrar.

## S-6 — o e-mail precisa chegar (sem despesa)
**Causa provável:** o envio padrão do Supabase (`noreply@mail.app.supabase.io`) é só para testes. Tem limite de poucos e-mails por hora e pode ser barrado ou ir para spam no Google Workspace da RF.

Opções, da mais simples para a mais completa:

**A. Conferir a caixa (sem mudança, hoje).**
- O Vitor confere no admin do Workspace se `renato.couto@rflogistica.com.br` é caixa ou alias que entrega. No Gmail da caixa comercial@ não havia e-mail do Supabase.
- Procurar por `from:noreply@mail.app.supabase.io` também em Spam e na quarentena do admin.
- Se o endereço não existe, criar um **alias gratuito** (Workspace → Usuários → Renato → Endereços alternativos).

**B. SMTP próprio pelo Google Workspace já contratado (recomendado).**
- No painel: Authentication → Emails → SMTP Settings → Enable custom SMTP.
  - Host: `smtp.gmail.com`, porta 465.
  - Usuário: uma conta do Workspace, por exemplo `nao-responda@rflogistica.com.br` como alias. Senha: senha de app dessa conta.
  - Remetente: "Solutions Estúdio" `<nao-responda@rflogistica.com.br>`.
- Sem custo novo, mas cria **uma credencial nova** (senha de app). Por isso depende da autorização expressa do Renato e de o Vitor gerar a senha.
- A senha fica só no painel do Supabase: não vai para código, repositório nem chat.
- Depois, subir em Rate Limits o "emails sent per hour" para um valor baixo (por exemplo 10/h).

**C. Redefinição assistida (já existe, sem mudança no Auth).**
- O administrador, no painel do Supabase (Authentication → Users → usuário → Send password recovery), dispara o link. Ou define uma senha temporária e marca `primeiro_acesso`, e a tela obriga a troca no primeiro login.
- Vale como plano de contingência enquanto A/B não ficam prontos.

**Também (configuração, sem custo):**
- Authentication → URL Configuration → Redirect URLs: incluir `https://rf-sistemas.github.io/solutions-estudio/redefinir.html`. Sem isso, o Auth devolve para a Site URL e a página inicial encaminha (PS-15).
- E-mail "Reset password": no corpo, usar `{{ .ConfirmationURL }}` (PKCE). Texto sugerido: "Você pediu para redefinir a senha do Solutions Estúdio. O link vale uma vez, por até 1 hora, e só no aparelho e navegador em que pediu. Se não foi você, ignore."

## Decisão pendente do Renato (S-2)
Na recuperação, **"Encerrar a minha conta em todos os outros aparelhos e navegadores" vem marcado por padrão**.
- Pode desmarcar, e não é obrigatório.
- Se o Renato preferir obrigatório (sem caixa) ou desmarcado, a mudança é de uma linha em `redefinir.html`.

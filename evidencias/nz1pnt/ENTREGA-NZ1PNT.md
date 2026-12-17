# TSK-20261217-NZ1PNT — Perfil e recuperação segura de senha do Solutions Estúdio

**D1 · 17/12/2026 · ramo `entrega/nz1pnt-senha` (a partir do `main` 1567e41)**
**Situação:** preparado. **Sem merge, sem publicação no Pages, sem escrita no banco ou no Auth reais, sem credencial nova, sem mudança de permissão, sem alterar SMTP, sem despesa. Nenhuma sessão real foi revogada.**

## 1. Evidência e diagnóstico do `/recover`
Leitura dos registros do Auth do projeto `solutions-estudio`, só leitura, em 17/12/2026:

| Hora (UTC) | O que houve |
|---|---|
| 16:02:05 | Pedido de recuperação pelo **painel do Supabase** (`mgmt-api`) para `renato.couto@rflogistica.com.br` → **200**. |
| 16:02:07 | `mail.send` de `noreply@mail.app.supabase.io` (o **SMTP padrão** do Supabase), tipo `recovery`. |
| 16:03:06 | Segundo pedido → **400 `email_address_invalid`** ("Email address … is invalid"). |
| 16:21:35 | Login com senha do mesmo usuário → **200**. O acesso foi recuperado por outro caminho. |

**Leitura técnica:** o SMTP padrão do Supabase entrega com limite baixo e passa a recusar como `email_address_invalid` um endereço cuja entrega falhou. O segundo pedido, um minuto depois, foi recusado assim, o que indica que o primeiro e-mail **não foi entregue** (voltou).

**Causa provável:** `renato.couto@rflogistica.com.br` é o "e-mail interno" do login, criado no SOL v1. Ele **pode não ser uma caixa de verdade** no Google Workspace. A caixa conectada ao Gmail é `comercial@`, e nela não há nenhum e-mail do Supabase. **A confirmar com quem administra o Workspace (Vitor).**

**Opções sem despesa** (nenhuma aplicada; o SMTP real não foi alterado):

| # | Opção | Custo | O que exige |
|---|---|---|---|
| A | Criar o **alias** `renato.couto@` apontando para a caixa real do Renato, no Workspace | zero | Admin do Workspace. Depois, o bloqueio do Supabase sobre o endereço pode precisar de um tempo ou de suporte. |
| B | Trocar o **e-mail do usuário** no Auth para uma caixa real (ex.: `comercial@`) | zero | Mudança de conta (decisão do Renato). O login por usuário `renato.couto` continua só se a tela passar a mapear o usuário. **Não recomendado** sem ajustar o `emailDo`. |
| C | **SMTP próprio** pelo Google Workspace (`smtp.gmail.com` com senha de app) | zero | É credencial nova (senha de app), então só com autorização. Tira o limite e o bloqueio do SMTP padrão. |
| D | **Redefinição assistida** pelo painel do Supabase (Authentication › Users › Reset password), feita pelo administrador | zero | É o caminho de emergência e já existe. |

**Recomendação:** A agora; C quando houver mais usuários; D como emergência.

## 2. O que muda
| Item | Antes (SOL v5 / hml 5) | Agora (SOL v6 / hml 6 / redefinir red 1) |
|---|---|---|
| Avatar | só mostrava as letras; não respondia | Botão com menu **Perfil** (usuário, e-mail, papel) → Alterar minha senha · Configurações · Sair. Fecha com Esc e com clique fora; aceita teclado. |
| Configurações | sem senha | Cartão **Conta e segurança**: usuário, e-mail de recuperação, aviso de que a passkey não muda, botão Alterar minha senha. |
| Troca de senha | inexistente (só a do primeiro acesso) | Senha atual + nova + repetir. Regras: ≥ 12 caracteres, letras e números, sem o usuário, diferente da atual, não pode ser senha comum; medidor de força. **Reautentica com a senha atual** antes de trocar (sessão nova) e só então faz `PUT /auth/v1/user` com **só** `password`. Mensagens claras para cada erro do Auth (`invalid_credentials`, `same_password`, `weak_password`, `reauthentication_needed`, 429, rede). |
| Outras sessões | — | Opção **desmarcada por padrão**: "Encerrar minhas outras sessões" (`logout?scope=others` com a sessão nova). |
| Esqueci minha senha | inexistente | No login do Estúdio **e** no do Painel de Homologação. **Resposta neutra**, igual exista ou não a conta. Só erro de rede e excesso de tentativas aparecem. **PKCE (S256)** pelo SDK oficial `supabase-js@2.120.0`, travado com **SRI**. Retorno em `redefinir.html`. |
| Redefinição | — | `redefinir.html` aceita **só** `?code=<uuid>` ou o erro do Auth. Apaga o código da barra de endereço na hora. Recusa o formato antigo com token na URL. Troca o código por uma sessão curta, grava a senha (`updateUser`), encerra essa sessão e **apaga o verificador em toda saída**. Mensagens para link vencido, já usado ou aberto em outro navegador. |
| Link que cai na página inicial | — | `index.html` e `homologacao.html` encaminham `?code=` para `redefinir.html`. Isso cobre o caso de a URL de retorno ainda não estar cadastrada. |

**Não usa:**
- service_role, rota `/auth/v1/admin`, SQL em `auth.users` ou `/rest/v1`;
- custódia/passkey;
- OAuth da Joana.

A passkey (custódia das decisões), os papéis e a conta da Joana (OAuth pelo `oauth-consent.html`, sem alteração) não são tocados.

## 3. Arquivos
- `conta.js` (novo, módulo único)
- `redefinir.html` (novo)
- `index.html` (SOL v6)
- `homologacao.html` (hml 6)
- `testes/conta/conta.test.mjs`, `testes/conta/mutacoes.sh`
- `evidencias/nz1pnt/`

## 4. Testes (sintéticos, isolados)
- `SDK_JS=<supabase.js 2.120.0 do npm> node --test testes/conta/conta.test.mjs` → **17/17**.
- As páginas reais rodam em 127.0.0.1, com o Supabase Auth **simulado** (contas de teste), e o SDK passa pela conferência de integridade.

| # | Caso | Resultado |
|---|---|---|
| PS-01 | menu do perfil, Esc, Configurações | ok |
| PS-02 | senha atual errada → mensagem; nada muda | ok |
| PS-03 | regras de força travam o botão | ok |
| PS-04 | **senha antiga rejeitada em novo login**, a nova entra; PUT só da própria conta e só `password`; conta da Joana intacta; nada de senha ou token no console nem no armazenamento | ok |
| PS-05 | encerrar outras sessões só quando marcado | ok |
| PS-06 | **conta alheia**: sem a senha dela, nada muda | ok |
| PS-07 | **erro de rede** na troca | ok |
| PS-08 | resposta **neutra** (existe × não existe); PKCE S256; URL de retorno | ok |
| PS-09 | rede e excesso de tentativas no "esqueci" | ok |
| PS-10 | redefinição completa: URL limpa, verificador apagado, nada vaza | ok |
| PS-11 | **uso repetido** do link → recusado | ok |
| PS-12 | **link vencido** → recusado (e o verificador é apagado) | ok |
| PS-13 | link em **outro navegador** → recusado | ok |
| PS-14 | token na URL e código malformado → recusados sem chamar o Auth | ok |
| PS-15 | código na página inicial → redefinir | ok |
| PS-16 | sem service_role, admin, SQL, rotas de passkey ou OAuth; SRI presente | ok |
| PS-17 | identificação nos 4 lugares | ok |

**Contraprova** (`testes/conta/mutacoes.sh`): **9/9 mutações pegas**.
- MP1: o código fica na barra de endereço.
- MP2: o verificador não é apagado quando o link falha.
- MP3: sem PKCE.
- MP4: encerra outras sessões sempre.
- MP5: URL de retorno errada.
- MP6: aceita token na URL.
- MP7: **SDK com hash errado** (o SRI bloqueia; 6 testes caem).
- MP8: resposta não neutra.
- MP9: troca sem reautenticação.

**Limite honesto dos testes:**
- As regras do lado do servidor (senha antiga recusada, uso único, validade, verificador) foram testadas contra a **simulação**, escrita conforme a API do Supabase Auth.
- Rodar o próprio Supabase Auth localmente (compilar o código-fonte) foi **bloqueado pelo modo automático desta sessão**.
- A prova contra o servidor real fica no roteiro HML (item 7), com conta de teste, quando autorizado.

## 5. Política de sessões (análise e proposta; nada revogado)
- A troca de senha no Supabase **não encerra** sozinha as sessões abertas: o `refresh_token` de outro aparelho continua valendo.
- Por isso a opção "Encerrar minhas outras sessões" existe, mas vem **desmarcada**: encerrar é escolha consciente do Renato e não derruba nada sem querer.
- **Proposta:**
  1. Em caso de suspeita, usar a opção ao trocar a senha.
  2. No painel do Auth, ativar **"Secure password change"**; a reautenticação daqui já é compatível.
  3. Ativar a **proteção contra senha vazada** (E-N12, pendente).
  4. Ajustar o **tamanho mínimo da senha no servidor** para 12, igual à tela.
  5. Tempo de sessão: manter o atual, porque o Estúdio já guarda a sessão só na aba (`sessionStorage`).

## 6. Configuração necessária para a recuperação funcionar (decisão do Renato; sem custo)
1. Supabase › Authentication › URL Configuration › **Redirect URLs**: incluir `https://rf-sistemas.github.io/solutions-estudio/redefinir.html`. Sem isso, o Auth volta para a Site URL, e a tela encaminha sozinha para `redefinir.html` (PS-15).
2. Entrega de e-mail: uma das opções A–D do item 1.

## 7. Roteiro HML (quando autorizado, uma etapa de cada vez)
1. Aprovar as imagens (`evidencias/nz1pnt/01..08`).
2. Cadastrar a Redirect URL (item 6.1) e resolver a entrega (item 1).
3. Criar **uma conta de teste** no Auth.
   - Credencial nova: só com autorização.
   - Sem papel de operador, sem acesso à central.
4. Publicar `conta.js`, `redefinir.html`, `index.html` v6 e `homologacao.html` hml 6.
5. Com a conta de teste:
   - entrar;
   - trocar a senha;
   - confirmar que a antiga não entra;
   - pedir recuperação;
   - abrir o link no mesmo navegador;
   - redefinir;
   - abrir o mesmo link de novo (tem de recusar);
   - pedir outro e abrir em outro navegador (tem de recusar).
6. Conferir nos registros do Auth: só rotas da própria conta, sem `admin`.
7. Apagar a conta de teste.

## 8. Riscos
- **Link aberto em outro aparelho não funciona.** É o preço do PKCE: a recuperação tem de ser concluída no mesmo navegador em que foi pedida, e a mensagem diz isso.
- **SDK pelo jsDelivr.** Se a CDN cair, o "esqueci" mostra erro explícito; a troca de senha não depende do SDK. O SRI impede código adulterado.
- **Entrega de e-mail** continua dependente do item 1. Enquanto isso, vale a redefinição assistida (opção D).

## 9. Volta
`git revert` dos commits deste ramo, ou publicar de novo `index.html` v5 e `homologacao.html` hml 5. Os arquivos novos (`conta.js`, `redefinir.html`) ficam sem uso. Nada no banco nem no Auth muda com esta entrega.

## 10. Critérios para o parecer independente (D3, quando autorizado)
- **N1:** nenhuma chamada fora da própria conta (sem admin, sem service_role, sem SQL).
- **N2:** resposta neutra no "esqueci".
- **N3:** PKCE com verificador local e código de uso único; URL limpa.
- **N4:** reautenticação antes da troca.
- **N5:** sem senha ou token em log, URL ou armazenamento depois do fluxo.
- **N6:** passkey, papéis e conta da Joana intactos.
- **N7:** SRI efetivo.
- **N8:** mensagens explícitas para vencido, usado, outro navegador e rede.

---
## Delta do parecer D3 (17/12/2026, à noite) — SOL v7, hml 7, red 2
Revisar **só** o que está abaixo. Commit: ver `git log` deste ramo (mensagem "NZ1PNT delta D3").

| Achado | Correção | Prova |
|---|---|---|
| **S-1** o link queimava antes de a regra aparecer | Redefinição em dois passos: ao abrir, o código é trocado já (uso único). A conta aparece. Todas as regras ficam visíveis antes de salvar (inclusive "sem o seu usuário", agora com cada parte do nome: renato, couto). Senha recusada pela regra não vai ao servidor nem queima o link. A sessão curta fica **só na memória** da página; o localStorage só guarda o verificador | PS-10, PS-11..13, PS-18, MS1, MS1b, MS2; imagens 09–11 |
| **S-2** recuperação não encerrava as outras sessões | Caixa "Encerrar a minha conta em todos os outros aparelhos e navegadores" **marcada por padrão** (pode desmarcar). Marcada, faz `logout?scope=others` com a sessão da recuperação. **Sujeito ao aceite do Renato** | PS-19, MS3, MS3b |
| **S-3** sessão original órfã após a troca | Com "encerrar as outras", o `scope=others` já derruba a anterior. Sem marcar, a sessão anterior é encerrada com `logout?scope=local` e o token dela; a tela passa a usar a sessão nova | PS-04, PS-20, MS4 |
| **S-4** verificador PKCE esquecido | Vence em 1 h (hora do pedido gravada) e é apagado ao carregar qualquer tela. Login com senha também apaga. Ao abrir o link, todos os verificadores saem | PS-21, MS5, MS5b |
| **S-5** 72 caracteres × 72 bytes | Limite em bytes UTF-8 (acento conta 2), na tela e no `conta.js` | PS-22, MS6 |
| **S-6** entrega do e-mail | Procedimento sem despesa: conferir caixa/alias, SMTP do Google Workspace já contratado (precisa de senha de app, então autorização), Redirect URL e modelo do e-mail; redefinição assistida como contingência | `PROCEDIMENTO-S6-S7.md` |
| **S-7** regras do servidor | Leitura feita agora: plano Pro e o assessor acusa "Leaked Password Protection Disabled". Procedimento: tamanho mínimo 12, requisitos, proteção contra senha vazada e troca segura, tudo no painel. **Nada aplicado** | `PROCEDIMENTO-S6-S7.md` |

**Auth real não modificado.** Os testes usam o Auth simulado (Playwright) com o SDK oficial 2.120.0 (mesmo SRI).
**Resultado:** PS-01..PS-22 **22/22**; mutações MP1–MP9 e MS1–MS6b (`saida-mutacoes.txt`).
**Volta:** voltar `conta.js`, `redefinir.html`, `index.html` e `homologacao.html` ao commit f970dc1 (ou ao main 1567e41, sem perfil/senha). Não há banco nem configuração do Auth a desfazer.

**17/12/2026 19:03 — Renato aprovou as imagens da red 2** (09–11: regras antes de salvar; "Encerrar a minha conta em todos os outros aparelhos e navegadores" marcado por padrão; tela de concluído). Com isso, o **S-2 fica aceito como está** (marcado por padrão, pode desmarcar). Continua sem merge e sem implantação: falta o parecer do D3 sobre o 2175ea5 e a autorização de publicação.

# NZ1PNT — correção do erro de arquitetura da SOL v2 (commit 7789ef5): usuário ≠ e-mail

**D1 · 17/12/2026, noite · ramo `entrega/nz1pnt-usuario-email` (a partir do main ac4cc31, a SOL v7 no ar)**
**Situação:** preparado. Nada aplicado no banco ou no Auth real e nada publicado. Precisa de auditoria do D3 e autorização do Renato.

## 1. O erro
A SOL v1 tinha o operador `comercial@rflogistica.com.br`, a caixa real. A SOL v2 (7789ef5, 10/12) passou a montar o e-mail de login a partir do usuário (`renato.couto` → `renato.couto@rflogistica.com.br`) e trocou o operador por esse endereço fabricado. Desde então:
- a conta do Auth `a8900fbb-…` tem o e-mail fabricado;
- `public.operadores` e `pts_hml.config.humanos_email` também usam o fabricado;
- a recuperação de senha manda o link para um endereço que não é a caixa do Renato.

## 2. O que depende de quê (levantado agora, só leitura)
| Peça | Chave | Muda? |
|---|---|---|
| Conta do Auth | **ID** `a8900fbb-9838-45cd-9c27-897ccb7837fb` | ID **não** muda; só o e-mail |
| Permissão de operador: `sou_operador()`, `estudio-motor`, `estudio-painel` | e-mail do login × `public.operadores.email` | linha do operador passa ao e-mail real |
| Quem decide (`pts-hml` → `pts_api humano_por_email`) | e-mail do login × `config.humanos_email` | mapa passa a `renato.couto → comercial@` |
| Passkey (`custodia_cadastro`), janelas (19), delegação, ordens, PTS | **usuário** `renato.couto` | não muda |
| `mcp_acessos` (Renato e Joana) | **ID** da conta | não muda |
| Joana (`renato.couto+joana@…`, `53f72002-…`; MCP por ID) | própria conta | **não é tocada** |

## 3. A correção (reversível)
**Banco/Auth** — `supabase/procedimentos/nz1pnt_usuario_email.sql`, numa transação, idempotente:
- Guardas: a conta existe; o e-mail é o fabricado ou já o real; nenhuma OUTRA conta tem `comercial@`.
- Grava o estado anterior em `pts_hml.correcao_7789ef5`, para a volta. Não guarda senha, hash nem token.
- Auth: e-mail = `comercial@rflogistica.com.br`, confirmado, sem troca pendente; `user_metadata.usuario = "renato.couto"`; identidade com o mesmo e-mail. **Senha, ID e sessões não mudam.**
- Atualiza `public.operadores` e `config.humanos_email` para o e-mail real.
- Conferência final: se algo não bater, nada é gravado.

**Telas (SOL v8, hml 8; a red 2 não muda)** — `conta.js`, `index.html`, `homologacao.html`, `oauth-consent.html`:
- Mapa `USUARIOS = { "renato.couto": "comercial@rflogistica.com.br" }`. Quem não está no mapa continua `<usuario>@rflogistica.com.br`.
- Login por usuário vai ao e-mail real. **Transição:** se a correção do banco ainda não foi aplicada, tenta uma 2ª vez no e-mail fabricado, e só para usuários do mapa. A ordem das publicações fica indiferente.
- "Esqueci minha senha" manda para o e-mail real.
- Perfil, regras de senha e iniciais usam o **usuário**, nunca o e-mail (avatar "RC").
- `oauth-consent.html` (Joana) com o mesmo mapa; a Joana continua `renato.couto+joana`.

## 4. Testes e contraprovas
- **SQL** (`supabase/testes/usuario_email/rodar.sh`, PG16 descartável que imita o Auth, os operadores, o mapa e as tabelas ligadas): **U-01..U-11**.
  - Antes e depois; mesmo ID; permissões e decisões pelo e-mail real.
  - Joana intocada; passkey, janelas e mcp_acessos idênticos.
  - Idempotência; volta exata; reaplicação; guarda de conta duplicada.
  - Mutações **UM1–UM9**.
- **Telas** (`testes/conta/conta.test.mjs`): PS-01..PS-28.
  - PS-23 login pelo usuário vai ao e-mail real.
  - PS-24 transição com o e-mail fabricado; sem 2ª tentativa para quem não está no mapa.
  - PS-25 recuperação pelo e-mail real.
  - PS-26 troca de senha.
  - PS-27 mapa igual no oauth-consent.
  - PS-28 usuário nunca deduzido do e-mail.
  - Mutações MP/MS/MU.
- Saídas: `saida-sql-7789ef5.txt`, `saida-testes-v8.txt`, `saida-mutacoes-v8.txt`.
- Imagens: `12-v8-login-usuario.png` e `13-v8-perfil-usuario-e-email.png` (usuário renato.couto, e-mail comercial@, avatar RC).

## 5. Ordem para aplicar (só com autorização do Renato, depois do parecer do D3)
1. **SQL Editor** do solutions-estudio: rodar `nz1pnt_usuario_email.sql` inteiro. Esperado: `COMMIT` sem erro.
2. Conferir (leitura):
   ```sql
   select email, raw_user_meta_data->>'usuario' from auth.users where id = 'a8900fbb-9838-45cd-9c27-897ccb7837fb';
   select * from public.operadores;
   select valor from pts_hml.config where chave = 'humanos_email';
   ```
3. Publicar a SOL v8 (os 4 arquivos), depois de aprovadas as imagens. Até lá, a v7 no ar **para de entrar** com `renato.couto`, porque monta o e-mail fabricado. Entrar digitando o e-mail `comercial@rflogistica.com.br` no campo usuário funciona nas duas versões. Por isso, **o ideal é aplicar o SQL e publicar a v8 juntos.**
4. Sair e entrar de novo. Os tokens antigos levam o e-mail antigo até renovar.
5. Validar:
   - login `renato.couto`;
   - perfil mostrando usuário/e-mail;
   - "Alterar minha senha";
   - "Esqueci minha senha", **uma vez**: o e-mail tem de chegar em **comercial@**. Abrir no mesmo navegador.
   - Pré-requisitos: Redirect URL da `redefinir.html` e o remetente `noreply@mail.app.supabase.io` liberado no Workspace.
6. Conferir:
   - aprovar uma ordem com a passkey (decisão continua `renato.couto`);
   - a Joana conectada pelo MCP como antes.

## 6. Volta
- **Banco/Auth:** `nz1pnt_usuario_email_volta.sql`. Devolve e-mail, metadados, identidade, operador e mapa exatamente como estavam (U-09). O ID nunca mudou.
- **Telas:** republicar os 4 arquivos do ac4cc31 (SOL v7). Com a volta do banco, o login `renato.couto` volta a funcionar na v7.
- A v8 também funciona com o banco antigo, pela tentativa de transição: dá para voltar só o banco.

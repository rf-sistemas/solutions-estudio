# OAUTH-1 · `refresh_token_not_found` e "29 de 39 ferramentas" no ChatGPT (D1, 21/12/2026)

Diagnóstico **só de leitura** (logs do Auth e das Edge Functions, `auth.*` sem valores de token). Nada foi revogado, desativado ou apagado.

## O que os registros mostram (21/12 UTC)
| Fato | Evidência |
|---|---|
| O servidor está certo: `mcp-estudio` v16 importa o `916b55f` (v17) | o wrapper implantado lista **39** ferramentas |
| O ChatGPT mostra 29 = exatamente a lista da v14 | faltam as 10 novas: 4 da v16 (`central_janela`, `central_fila`, `central_retomaveis`, `ordem_retomar_pendente`), o `central_avisos` (B9) e as 5 `estudio_*`. `mcp_log`: 0 chamadas a elas |
| As falhas são da conta **Primary** (`comercial@`, papel `renato`) | consentimento ativo (12/12) no cliente `87a57a15`, mas **nenhuma sessão OAuth**. Os 6 `refresh_token_not_found` (02:01:48 … 02:09:13) saem do conector, e o MCP responde 401 nos mesmos segundos |
| A conta **Joana** está sã | 3 sessões OAuth ativas (`87a57a15` ×2, `4790adba`). Renovações de hora em hora com sucesso até 02:08:05 |
| Os dois clientes OAuth são o MESMO conector | `87a57a15` (12/12) e `4790adba` (15/12), registro dinâmico, mesmo `redirect_uri` `…/connector/oauth/FO1rB2-KbUst`. É normal e não é a causa |

## Causa raiz
A recuperação e a troca de senha do Estúdio (NZ1PNT, código do **D1**: `conta.js`) têm "encerrar as outras sessões". Na recuperação, essa opção vem **marcada** por padrão. Ela chamava o logout do Supabase com `scope=others`, que apaga **todas** as outras sessões da conta, **inclusive a sessão OAuth do ChatGPT**.

Todas as sessões da conta `comercial@` nascem a partir de **18/12 01:10**, sinal de que tudo o que era anterior foi apagado de uma vez. O ChatGPT ficou com um refresh token que não existe mais. A cada "atualizar", a renovação da Primary falha (400), e o conector mantém a lista antiga de 29.

## Correção definitiva (ramo `claude/d1-oauth-sessoes`)
- `supabase/conta/sol_encerrar_outras_sessoes.sql`: função que encerra só as outras sessões de **navegador** da própria conta.
  - Ficam a sessão atual e as conexões de aplicativos (ChatGPT).
  - Aplicativos só saem com pedido explícito.
  - Recusa sem sessão identificada.
  - Só o papel `authenticated` executa.
  - Volta: `sol_encerrar_outras_sessoes_volta.sql`.
- `conta.js`: troca e recuperação passam a usar essa função. Se ela falhar, nada é encerrado, e o código **nunca** recai no `scope=others`.

## Provas
- Banco (Postgres 16 descartável, réplica das tabelas e cascatas do Auth do HML): **7/7** + volta. O ChatGPT da conta continua com o refresh token vivo; navegadores e tokens caem em cascata; a atual fica; outra conta fica intocada; sem sessão identificada = 400; `anon` não executa; aplicativos só com `incluir_apps`.
- Telas (`testes/conta`, Playwright): **31/31**. Contraprova no `conta.js` antigo: **5 falham** (PS-05, PS-19, PS-20, PS-30, PS-31).
- HML (leitura): o dono da função (`postgres`) pode apagar em `auth.sessions`; a função ainda não existe.

## Para resolver agora (★ Renato; sem revogar nada no servidor)
1. ★ No ChatGPT, no conector "Solutions Estúdio": **entrar de novo na conta Primary** (login `renato.couto`). Isso cria uma sessão OAuth nova, e a antiga não precisa ser revogada.
2. ★ "Atualizar" as ferramentas: devem aparecer **39**.
3. Conferir com `conferir-oauth-chatgpt.sql` (só leitura): as duas contas `ok`, e as ferramentas novas começam a aparecer no `mcp_log`.

**Decisão do Renato:** no ChatGPT da Joana, qual conta responde? Com a Primary (papel `renato`), `ordem_emitir`, `estudio_responder` e `estudio_encaminhar` recusam por desenho (C-05/CV-2). Para a Joana agir, a conta em uso precisa ser a da **Joana**.

## Para não voltar a acontecer (★ autorização de implantação)
1. Aplicar `sol_encerrar_outras_sessoes.sql`.
2. Publicar o `conta.js` deste ramo junto com o site.

**Até lá:** não usar "encerrar as outras sessões" nem a recuperação de senha nas contas conectadas ao ChatGPT. Se for preciso, **desmarcar** a opção.

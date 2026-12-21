# Função estudio-joana no HML: validação real (só leitura) e o que depende da sessão do Renato

D8 · 21/12/2026. Nada foi alterado: nem a implantação, nem o banco, nem o Storage. Nenhuma credencial foi pedida.
As leituras foram feitas pelo conector Supabase do Renato (SELECT, logs e leitura do código da função).

## 1. A implantação
| Item | Encontrado | Esperado |
|---|---|---|
| Função | `estudio-joana` v1, ACTIVE, `verify_jwt=false` | igual |
| Código no ar | o wrapper do pacote, byte a byte (importa `360bc6a…/estudio-joana/index.ts`) | igual |
| Arranque | `booted (31 ms)` às 02:00:16Z. Uma chamada `GET /estudio/v1/pedidos` sem login → **401**, registrada pela própria função como `{pessoa:null, status:401}` | os imports do GitHub (D8 360bc6a, D4 9835cf8, supabase-js 2.49.4) resolveram |
| MCP da Joana | `mcp-estudio` v16 no painel = wrapper da v17 do D1 @916b55f (v16 + B9 + `estudio_*` do D4 9835cf8 + CV-2) | impedimento 8 do D3 resolvido |
| Uso do MCP novo | 0 chamadas `estudio_*` em `mcp_log` | a Joana ainda não usou; reconectar o conector, se a lista não mostrar `estudio_caixa` |

## 2. A função fala com o banco v4 (o mesmo caminho que ela usa: `public.estudio_joana(op, p)`)
| Conferência | Resultado |
|---|---|
| `versao` | `estudio_joana/4` |
| `conferir_cadeia` | ok, 0 eventos, 0 quebras |
| Esquema `estudio_joana` | 13 tabelas; a RPC só pode ser executada pelo `service_role` (a chave que a função usa) |
| Bucket `estudio-joana` | existe; privado (`public=false`); 0 objetos |
| Projeto `teste` | existe e está ativo |
| Operadores ativos | 1, com o e-mail já em minúsculas e sem espaços (a função compara exatamente assim) |
| `autorizacoes_motor` | 0 (o Motor continua sem autorização) |
| Pedidos | 0 |
| **Cadastro do Renato** | 1 ativo: projeto `teste`, papel `dono`, corpo `ESTUDIO-CADASTRO/1`, assinatura WebAuthn completa |
| **Conferência B-1 (a mesma da função)** | Rodei `criarConferenciaCadastro` do D4 com a `CHAVE_RENATO` fixada sobre a linha real que o banco devolve (`cadastro_para_conferir`): **ACEITA**. A contraprova, com 1 letra trocada no corpo, dá 403. Origem `https://rf-sistemas.github.io`; credencial = a da chave fixada |
| Ciência dos anexos | nenhuma, como decidido. Efeito: a Joana vê só os dados do anexo (nome, tipo, tamanho), nunca o conteúdo (412). Por isso o 1º teste é só texto |

Conclusão: do lado do banco, nada impede o Renato de conversar no projeto `teste`.

## 3. F1–F8: o que dá para fazer sem a sessão do Renato
A função confere nesta ordem: caminho → método → origem → login. Por isso estes testes não precisam de login:

| Teste | Precisa da sessão? | Como |
|---|---|---|
| F3 sem login → 401 | não | já observado no log real (02:00:16Z) |
| F4 preflight do Estúdio → 204 | não | `fumaca-sem-sessao.sh` |
| F5 preflight de outra origem → 403 | não | idem |
| F6 outra origem → 403 | não (a origem é conferida antes do login) | idem |
| F7 caminho do Motor → 404 | não (o caminho é conferido primeiro) | idem |
| F8 `no-store` + origem certa | não, na resposta 401 | idem |
| **F1 sessão do Renato → 200** | **sim** | o Renato abre o Estúdio no Galaxy Tab; o log da função registra `{pessoa:<uuid do Renato>, status:200}`, e o D8 ou o D3 confere só pelo log |
| **F2 outro login → 403** | **sim, outro login** | existe 1 login que não é operador. Opcional: quem tiver esse login abre o Estúdio uma vez; o log mostra 403 |

Esta sessão não alcança `*.supabase.co` (rede limitada). `fumaca-sem-sessao.sh` roda em qualquer máquina, sem credencial, ou aqui depois de liberado o endereço.

## 4. O que depende exatamente da sessão do Renato
1. O token de acesso do login dele. A função chama `auth.getUser(token)`; o id que volta precisa ser o uuid do cadastro.
2. O e-mail desse login em `operadores` ativo (conferido: igual).
3. O cadastro assinado para esse uuid no projeto escolhido (conferido: `teste`, aceito pela chave fixada).
4. A página do Estúdio aberta em `https://rf-sistemas.github.io` (é a origem aceita) com o canal ligado para `renato.couto`.

Os itens 1 e 4 só acontecem no aparelho dele. Os itens 2 e 3 já estão prontos.

## 5. O que ainda falta fora da função
- **Site:** o site publicado é a SOL v15 (`main` f36753f) **sem o canal**. `sol-canal-joana.js` dá 404 e não há `data-ligado`.
  - Falta o D7 juntar o ramo da Joana na v15 (um conflito aditivo; resolução proposta em `../v15/`), com o encaixe do D8 3589450 (CV-1).
  - Falta `data-ligado="1"` com `data-pessoas="renato.couto"`.
  - Decisão: Renato. Execução: D7.
- **Joana:** confirmar que `estudio_caixa` aparece na lista do conector.
- **Hora combinada** com a Joana (a conversa é assíncrona).

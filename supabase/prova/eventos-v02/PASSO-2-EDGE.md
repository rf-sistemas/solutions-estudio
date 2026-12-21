# Passo 2 · publicar a Edge `mcp-eventos-prova` v0.2 no HML (D1, 21/12/2026) — aguardando autorização do Renato

**Passo 1 concluído** (21/12, ~03:15 UTC): o SQL v0.2 foi aplicado e conferido. Função com md5 `ada73bd4…` (igual ao arquivo). Assinatura da P0 e 7 envios intactos; canal do D4 intacto; sem agenda.

**O que o passo 2 faz:** troca o conteúdo de `mcp-eventos-prova` (hoje v0.1 @`bc5639c`) pelo wrapper abaixo.
- **Passa a existir:** o evento `solutions.estudio.mensagem` e as ferramentas `estudio_mensagem` e `estudio_confirmar`.
- **Fica igual para a P0:** assinatura, evento sintético, `prova_confirmar`, `/despachar` e o login.
- **O que não acontece:** sem agenda ligada, nenhum evento do Estúdio é emitido.

## Conteúdo (único arquivo `index.ts` da função; mesmas configurações da v0.1: `verify_jwt` = false)
```ts
// mcp-eventos-prova v0.2 (D1, 21/12/2026): + evento real solutions.estudio.mensagem. Volta: wrapper da P0 @bc5639c1e01feb627dd0bbbac55eb51d9c57f7b8.
import "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/3ff030704c061522a7f42dabe5a6e99f4ad5964d/supabase/functions/mcp-eventos-prova/index.ts";
```

## Conferir antes (feito pelo D1 em 21/12)
- GitHub @`3ff0307` = os arquivos testados: `index.ts` `d72ad98b…`, `nucleo.ts` `43de6d8c…`.
- `deno check` do wrapper: sem erro.

## Conferir depois (sem login, sem efeito)
| Chamada | Esperado |
|---|---|
| `GET …/functions/v1/mcp-eventos-prova?saude=1` | `{"ok":true,"servidor":"mcp-eventos-prova v0.2"}` |
| `POST …/functions/v1/mcp-eventos-prova` sem token | 401 com `WWW-Authenticate … oauth-protected-resource` |
| `POST …/despachar` com `{"envio":0,"token":"x"}` | 403 (token de uso inválido; nada enviado) |
| `GET …/.well-known/oauth-protected-resource` | `resource_name` "Solutions Estúdio — eventos" |
| SQL: `prova_eventos('situacao')` | mesma assinatura `sub_ce21…` ativa e os mesmos 7 envios |

Às 10:48 UTC, a renovação automática da assinatura da P0 (`events/subscribe`) deve aparecer no `registro`, como todo dia. Isso mostra que a P0 seguiu funcionando na v0.2.

## Volta do passo 2
Publicar de novo o conteúdo da v0.1:
```ts
// mcp-eventos-prova v0.1 (OD 016 · prova P0 do MCP Events, servidor isolado, evento sintético) — rf-sistemas/solutions-estudio @ bc5639c (ramo prova-eventos-p0).
// Volta: apagar esta função e aplicar: drop schema prova_eventos cascade; drop function public.prova_eventos(text, jsonb);
import "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/bc5639c1e01feb627dd0bbbac55eb51d9c57f7b8/supabase/functions/mcp-eventos-prova/index.ts";
```

## Depois do passo 2
**3.** No ChatGPT da Joana, na conversa da P0, pedir:
> "Acompanhe as mensagens novas do Solutions Estúdio (solutions.estudio.mensagem). Ao chegar uma: leia com estudio_mensagem, responda ao solicitante com estudio_responder e confirme com estudio_confirmar."

Conferir: assinatura `solutions.estudio.mensagem` verificada.

**4.** Agenda de 1 minuto.

**5.** O Renato escreve na tela do Estúdio.

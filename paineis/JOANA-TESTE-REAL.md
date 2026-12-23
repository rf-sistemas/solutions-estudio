# Primeiro teste real da conversa com a Joana · só com o Renato (roteiro)

D7 · 20/12/2026 · preparado, **não executado**. Nada aqui foi implantado. Cada passo marcado **[R]** é decisão ou ação do Renato.

## Antes (pré-condições)
| # | O quê | Quem |
|---|---|---|
| A1 | Correção do INT-1 no D4 (aceitar o SHA-256 dos bytes) e conferência do D5 | D4, D5 |
| A2 | SQL do canal v4 aplicado no HML e rota `estudio-joana` publicada | D4, **[R]** autoriza |
| A3 | Ferramentas `estudio_caixa`, `estudio_pedido`, `estudio_responder` no conector da Joana (patch do D4 aplicado pelo D1) | D1, **[R]** autoriza |
| A4 | Cadastro **só do Renato** (projeto `teste`, papel `dono`) e ciência dos anexos, assinados com a passkey dele | **[R]** |
| A5 | Merge do ramo `claude/d7-joana-estudio` com `data-ligado="1"`; `data-pessoas="renato.couto"` já está no ramo | **[R]** |

Com A5, **só o login `renato.couto`** vê a opção Joana ligada. Para todos os outros a SOL é a v14 (teste J-11).

## Durante (no tablet ou no computador)
| # | Renato faz | Deve acontecer |
|---|---|---|
| T1 | Entra no Estúdio, abre o projeto `teste`, escolhe **Joana — coordenação** | nota "Conversa assíncrona com protocolo DEM…" |
| T2 | Escreve um pedido curto e envia | bolha "Registrado para a Joana com o protocolo DEM-…"; nada vai ao Motor |
| T3 | Pede à Joana (no ChatGPT) para ver a caixa do Estúdio | ela usa `estudio_caixa` e encontra o DEM |
| T4 | A Joana responde com `estudio_responder` | em até 20 s a bolha **JOANA · COORDENAÇÃO · DEM-…** aparece na conversa |
| T5 | Anexa uma imagem e envia outra mensagem | a Joana vê o anexo em `estudio_pedido` (mesmo SHA-256) |
| T6 | Recarrega a página e reabre o projeto | a resposta aparece uma vez, sem duplicar |
| T7 | Toca em Sair e entra de novo | nada da conversa fica no aparelho depois do Sair; a resposta volta do servidor |
| T8 | (outro login, se houver) entra e envia em Automático | vai ao Motor como na v14; nenhuma chamada ao canal |

## Depois
- Conferir no HML (só SELECT): 1 pedido do Renato, a resposta da Joana com o mesmo protocolo, nenhum uso do Motor ligado a ele.
- Anotar OK/Falhou por passo e devolver à coordenação.

## Desligar e reverter
- Desligar na hora: tirar `data-ligado="1"` (a SOL volta a ser a v14).
- Reverter: `git revert -m 1 <merge>`. O SQL do D4 tem a volta própria (`d4_joana_estudio_volta.sql`).

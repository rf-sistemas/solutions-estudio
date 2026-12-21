# Recebimento automático das mensagens do Estúdio pela Joana (MCP Events) · v0.2 (D1, 21/12/2026)

**Nada foi aplicado.** ★ = ato do Renato. Custo pago: **zero**. Usa `pg_cron` e `pg_net` do próprio projeto, e a Edge só faz HTTP quando há mensagem. Nenhum modelo é chamado pelo nosso lado.

## Por que este caminho (verificado)
- **O ChatGPT não "escuta" sozinho um conector comum.** O mecanismo oficial é o **MCP Events**: o servidor anuncia eventos, o ChatGPT assina e recebe cada um por webhook assinado (Standard Webhooks), e então age na conversa assinada. Polling e streaming não existem nessa integração.
- **Já provado no HML com o ChatGPT real** (P0, 15/12): 2 assinaturas verificadas e 7 eventos entregues (200) e confirmados pelo próprio ChatGPT. A assinatura `sub_ce21…` segue viva, renovada todo dia pelo ChatGPT (última renovação válida até 21/12 10:48 UTC). O cliente OAuth `4790adba` é dessa P0.
- A v0.2 só troca o evento sintético por um **evento real** no mesmo servidor isolado. Nenhum componente novo, e o canal do D4 só é **lido**.

## Como funciona
1. **Renato escreve na tela:** o canal do D4 grava `pedido` ou `mensagem_solicitante` em `estudio_joana.eventos`.
2. **A cada minuto, o `pg_cron` roda `prova_eventos_ciclo()`:** cria um envio por mensagem nova para cada assinatura ativa do evento `solutions.estudio.mensagem`. O `eventId` é determinístico (assinatura + protocolo + seq), então a mesma mensagem nunca gera dois eventos.
3. **O `pg_net` chama `/despachar`:** a Edge assina e entrega ao ChatGPT `{protocolo, seq, tipo, projeto, em}`, **sem o texto**.
4. **O ChatGPT acorda na conversa assinada:** a Joana lê com `estudio_mensagem` (só o papel `joana`) e responde com `estudio_responder` (conector Solutions Estúdio). Depois confirma com `estudio_confirmar`.
5. **Falha de entrega:** o mesmo `eventId` é reenviado depois de 2, 4, 8 e 16 min (no máximo 5 tentativas), com assinatura e hora novas. Um 410 encerra a assinatura. O ChatGPT deduplica por `webhook-id`.

## Ativação (em ordem; cada passo conferível)
| # | Quem | Passo | Conferir |
|---|---|---|---|
| 1 | ★ Renato | aplicar `supabase/prova/prova_eventos_v02.sql` | `to_regprocedure('public.prova_eventos_ciclo()')` existe; P0 intacta (`prova_eventos('situacao')`) |
| 2 | ★ Renato | publicar `mcp-eventos-prova` com `eventos-v02/wrapper-mcp-eventos-prova.ts` (@`3ff0307`) | `GET …/mcp-eventos-prova?saude=1` → `v0.2` |
| 3 | ★ Renato/Joana | no ChatGPT da Joana, na conversa da P0: "Acompanhe as mensagens novas do Solutions Estúdio (solutions.estudio.mensagem). Ao chegar uma: leia com estudio_mensagem, responda ao solicitante com estudio_responder e confirme com estudio_confirmar." | `prova_eventos.assinaturas` com `nome = solutions.estudio.mensagem`, verificada |
| 4 | ★ Renato | `supabase/prova/prova_eventos_v02_agenda.sql` (cron a cada minuto) | `cron.job` com `eventos-estudio` |
| 5 | Renato | escrever na tela do Estúdio | em até ~1 min: envio `evt_est_…` com `status_http` 2xx; a Joana responde sem aviso pelo ChatGPT; `estudio_confirmar` registrado |

**Desligar na hora:** `select cron.unschedule('eventos-estudio');`
**Volta completa:** `prova_eventos_v02_volta.sql`, depois `prova_eventos_p0.sql`, depois o wrapper da P0 (`bc5639c`).

## Prova funcional do D1 (laboratório, dados fictícios)
| Prova | Resultado |
|---|---|
| E-0…E-9 (núcleo e SQL reais; Postgres 16 descartável; ChatGPT simulado com conferência de assinatura independente; pg_net como fila) | **10/10** + volta |
| Duplicidade | o ciclo seguinte não reenvia; 1 evento por mensagem; resposta da Joana e mensagens antigas ficam fora |
| Falha e nova tentativa | mesmo `eventId`, assinatura nova, só depois da espera; o 410 encerra |
| Contraprova | `eventId` aleatório → **E-4 falha**; sem a espera → **E-5 falha** |
| Regressão da P0 (`nucleo_test.ts`) | 4/4 |

## Limites reais (da plataforma)
- **Onde o evento chega:** na **conversa em que a assinatura foi feita**. A plataforma pode juntar eventos próximos numa só execução.
- **Disponibilidade:** a documentação fala em web ou desktop com a tarefa rodando na nuvem, e em controles do workspace para eventos. A P0 já funcionou nesta conta.
- **Ponto a confirmar no passo 5 (não testável fora do ChatGPT):** se a execução disparada pelo evento consegue chamar o **outro** conector (`estudio_responder`, do Solutions Estúdio). Se não conseguir, a alternativa imediata é ligar o mesmo canal de resposta neste servidor de eventos, apontando para a **mesma** operação `responder` do D4 (sem lógica nova).
- **Alternativa se o MCP Events ficar indisponível:** uma tarefa agendada no próprio ChatGPT da Joana ("a cada hora, rode estudio_caixa e responda o que for novo"). A latência fica na escala do agendamento.

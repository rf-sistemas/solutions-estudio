# D4 · DEV102 (segunda missão) · Entrega 2 — Ciclo autônomo Joana → D1 → D3 → Joana → D1 (revista em 20/12 com o HML real)

Testado contra a Central do repositório (SQL oficial v5.10 do ORDEM.txt + JANELA/2, ligada pelo MCP v15 do D1, `41522391`) com o
**estado do HML que a Joana conferiu em 20/12/2026 às 11h57 (Bahia)**, reproduzido só no banco descartável
(`testes/apoio/20_estado_hml_20261220.sql`): `d3-hml` ativo e válido até 31/12 23h59; canal do D3 `claude_code_api`, ativo = false;
`d3_direto.ativo = true`; **política do D3 bloqueado = true (intencional, nota 385), mantida em todos os testes**.
Nenhum teste desbloqueia agente nem muda política ou credencial. Correção da 1ª versão desta entrega: a credencial do D3 não está
vencida e o canal já é rotina por API. O repositório (`pts_hml_v1_validade.sql`, `pts_hml_v2_faltantes.sql`) está atrasado em relação ao HML.

## Achado principal do complemento (C-1)
Com o D3 bloqueado de propósito, **toda ordem que a Joana emite ao D3 pelo MCP v15 vira impedimento na hora** (o `avaliar` da JANELA/2
vê "bloqueado" e registra o impedimento), e **o D3 nunca a vê**, porque `GET /pts/v1/ordens` (op `minhas`) não lista ordem impedida.
O bloqueio está certo; o que falta é a ordem ao D3 **não tentar acionar**: ela fica pendente para a rotina do próprio D3, disparada
fora da Central, como na T2-7. É isso que a `emitir_unico` faz (abaixo), sem desbloquear nada.

## Etapas
| # | Etapa | Hoje (MCP v15) | Com os componentes do D4 | Depende de |
|---|---|---|---|---|
| 1 | Joana emite ao D1 | funciona | igual | — |
| 1b | Central aciona o D1 | funciona com JANELA/2 aberta pelo Renato | igual | **Renato** assina cada janela (classe `janela` é só dele) |
| 2 | D1 recebe, executa e entrega | funciona | igual | — |
| 3 | Joana identifica a conclusão | incompleta: `pts_novidades` não mostra fase de ordem (C-1) | `central_proximo_passo` diz "encaminhar ao D3" | D1 ligar no MCP |
| 4 | Joana encaminha ao D3 | **vira impedimento na hora e some da lista do D3** (C-1) | ordem fica pendente, sem impedimento, visível ao D3; a Central nunca aciona o D3 (C-2) | D1 ligar; Renato aplicar o SQL |
| 5 | D3 audita e entrega parecer | funciona pela rotina do D3 (d3_direto → mesma op `fase`) | igual; parecer começa com `PARECER: APROVADO` ou `PARECER: CORRIGIR` | disparo da rotina do D3 fora da Central (Renato, como na T2-7) |
| 6 | Joana identifica o parecer e devolve ao D1 | manual | automático: `[finalidade: correcao-N]` (C-2) | — |
| 7 | D1 corrige e pede nova revisão | correção funciona; D1 não tem delegação para ordenar o D3 | D1 conclui e a Joana reencaminha (rodada 2) | nada (delegação do D1 é opcional) |

## As seis prioridades do complemento
| # | Pedido | Resultado | Teste |
|---|---|---|---|
| 1 | Retomada segura das ordens emitidas antes da janela | `acionar_retomada`: só pendente válida e principal, do próprio emissor, com janela/escopo, validade oficial ≥ 25 min, fora do intervalo e sem sessão em curso; trava da linha; recusa não escreve nada | C-4, X-3 |
| 2 | Ordens simultâneas com finalidades diferentes | hoje a 2ª ao mesmo agente vira impedimento "intervalo"; com `emitir_unico` ela entra **adiada** (pendente, sem impedimento) e é retomada depois | C-6 |
| 3 | Duplicidade em emissões concorrentes | hoje duas emissões simultâneas da mesma chave entram as duas; com `emitir_unico` (trava por chave no banco) entra uma e a outra recebe 409 | X-1, X-2, C-6 |
| 4 | Histórico preservado; superada × ainda necessária | superada só quando a MESMA finalidade foi concluída depois; outra finalidade segue necessária; nenhum byte de ordens/fases muda | C-7, F-2c |
| 5 | Ciclo completo Joana → D1 → D3 → Joana → D1 | demonstrado até a aprovação na rodada 2, D3 bloqueado o tempo todo, zero acionamentos do D3 pela Central, política intacta | C-2 |
| 6 | Validade de 48 h separada da oficial | vencida = só pela validade oficial; ordem antiga sem validade vira `sem_validade_legado`, com `vencimento_proposto` marcado como PROPOSTA | C-5, F-2 |

## Observações
- O-1 `supabase/ORDEM.txt` não lista `pts_hml_joana_v2.sql` (caixa `novidades`). Sugestão ao D1: acrescentar a linha.
- O-2 `_fase` não protege `recusada` contra mudança de estado. Sem rota que a use hoje; registrar para o D3.
- O-3 O D1 já registrou (ROTEIRO-V15, "Limites") que bloquear duplicata no `ordem_emitir` travaria as ordens antigas do D3 na DEV102.
  A trava do D4 só conta ordens **vivas**: vencidas, superadas e encerradas não bloqueiam.
